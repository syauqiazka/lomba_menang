import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateCommunityStoreFromDb,
  moderateCommunityReport,
  persistCommunityStateToDb,
  verifyReportClaim,
} from '@/lib/community-store';

const ModerationActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('VERIFY_CLAIM'),
    claimId: z.string().optional(),
    claimText: z.string().min(3).max(300).optional(),
    status: z.enum(['UNVERIFIED', 'CONFIRMED', 'DISPUTED', 'FALSE']),
    evidenceReference: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal('DECIDE_STATUS'),
    nextStatus: z.enum([
      'UNDER_REVIEW',
      'NEEDS_MORE_INFORMATION',
      'APPROVED',
      'REJECTED',
      'FLAGGED',
      'ARCHIVED',
    ]),
    verificationLabel: z
      .enum([
        'AWAITING_REVIEW',
        'UNDER_VERIFICATION',
        'CONFIRMED',
        'PARTIALLY_CONFIRMED',
        'UNCONFIRMED',
        'REJECTED',
      ])
      .optional(),
    reason: z.string().min(5).max(800),
    internalNotes: z.string().max(1200).optional(),
    externalSourceReferences: z.string().max(500).optional(),
    verificationSummary: z.string().max(600).optional(),
    correctionNotice: z.string().max(600).optional(),
    approveEvidenceIds: z.array(z.string()).max(10).optional(),
  }),
]);

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = ModerationActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Parameter moderasi komunitas tidak valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateCommunityStoreFromDb();
  const data = parsed.data;
  if (data.action === 'VERIFY_CLAIM') {
    const res = verifyReportClaim({
      reportId: id,
      claimId: data.claimId,
      claimText: data.claimText,
      status: data.status,
      evidenceReference: data.evidenceReference,
      moderatorId: auth.session.userId,
      moderatorRole: auth.session.role,
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: { code: res.code, message: res.message } },
        { status: res.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    await persistCommunityStateToDb();
    return NextResponse.json(
      { claim: res.claim },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const res = moderateCommunityReport({
    reportId: id,
    moderatorId: auth.session.userId,
    moderatorRole: auth.session.role,
    nextStatus: data.nextStatus,
    verificationLabel: data.verificationLabel,
    reason: data.reason,
    internalNotes: data.internalNotes,
    externalSourceReferences: data.externalSourceReferences,
    verificationSummary: data.verificationSummary,
    correctionNotice: data.correctionNotice,
    approveEvidenceIds: data.approveEvidenceIds,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistCommunityStateToDb();

  return NextResponse.json(
    { report: res.report },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
