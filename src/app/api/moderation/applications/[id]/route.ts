import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateDonationStoreFromDb,
  persistDonationStateToDb,
  recordVerificationCheck,
  transitionApplicationStatus,
} from '@/lib/donation-store';

const ModerationAppPatchSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('VERIFY_CHECK'),
    verificationCategory: z.enum([
      'APPLICANT_IDENTITY',
      'ORGANIZATION_LEGITIMACY',
      'APPLICANT_AUTHORIZATION',
      'BENEFICIARY_RELATIONSHIP',
      'BENEFICIARY_CONSENT',
      'CAMPAIGN_PURPOSE',
      'NEED_EVIDENCE',
      'GEO_DISASTER_RELEVANCE',
      'LEGAL_ELIGIBILITY',
      'EXTERNAL_PLATFORM',
      'DESTINATION_URL_SAFETY',
      'STATUS_AND_EXPIRY',
      'FRAUD_IMPERSONATION',
      'PRIVACY_EXPLOITATION',
    ]),
    decision: z.enum(['PENDING', 'PASSED', 'NEEDS_INFO', 'FAILED']),
    evidenceReferences: z.string().max(400).optional(),
    internalNotes: z.string().max(1000).optional(),
  }),
  z.object({
    action: z.literal('TRANSITION_STATUS'),
    nextStatus: z.enum([
      'IDENTITY_REVIEW',
      'BENEFICIARY_REVIEW',
      'LEGAL_REVIEW',
      'PLATFORM_REVIEW',
      'NEEDS_MORE_INFORMATION',
      'APPROVED',
      'REJECTED',
      'SUSPENDED',
    ]),
    reason: z.string().min(5).max(800),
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
      { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = ModerationAppPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Parameter moderasi tidak valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();
  const data = parsed.data;
  if (data.action === 'VERIFY_CHECK') {
    const res = recordVerificationCheck({
      applicationId: id,
      reviewerId: auth.session.userId,
      reviewerRole: auth.session.role,
      verificationCategory: data.verificationCategory,
      decision: data.decision,
      evidenceReferences: data.evidenceReferences,
      internalNotes: data.internalNotes,
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: { code: res.code, message: res.message } },
        { status: res.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    await persistDonationStateToDb();
    return NextResponse.json(
      { verification: res.record },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const res = transitionApplicationStatus({
    applicationId: id,
    reviewerId: auth.session.userId,
    reviewerRole: auth.session.role,
    nextStatus: data.nextStatus,
    reason: data.reason,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistDonationStateToDb();

  return NextResponse.json(
    { application: res.application, campaign: res.campaign ?? null },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
