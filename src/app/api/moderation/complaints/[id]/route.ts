import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateDonationStoreFromDb,
  persistDonationStateToDb,
  resolveCampaignComplaint,
} from '@/lib/donation-store';

const ComplaintPatchSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'RESOLVED_VALID', 'DISMISSED']),
  resolutionNotes: z.string().min(5).max(800),
  suspendCampaign: z.boolean().optional(),
});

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

  const parsed = ComplaintPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Parameter penyelesaian laporan tidak valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();

  const res = resolveCampaignComplaint({
    complaintId: id,
    actorId: auth.session.userId,
    actorRole: auth.session.role,
    status: parsed.data.status,
    resolutionNotes: parsed.data.resolutionNotes,
    suspendCampaign: parsed.data.suspendCampaign,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistDonationStateToDb();

  return NextResponse.json(
    { complaint: res.complaint },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
