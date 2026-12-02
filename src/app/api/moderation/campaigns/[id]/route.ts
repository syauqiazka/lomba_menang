import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateDonationStoreFromDb,
  persistDonationStateToDb,
  updateCampaignStateFromModeration,
} from '@/lib/donation-store';

const CampaignPatchSchema = z.object({
  publicStatus: z.enum(['ACTIVE', 'PAUSED', 'SUSPENDED', 'EXPIRED', 'ARCHIVED']).optional(),
  externalCampaignUrl: z.string().url().max(600).optional(),
  reason: z.string().min(5).max(800),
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

  const parsed = CampaignPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Parameter pembaruan kampanye tidak valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();

  const res = updateCampaignStateFromModeration({
    campaignId: id,
    actorId: auth.session.userId,
    actorRole: auth.session.role,
    publicStatus: parsed.data.publicStatus,
    externalCampaignUrl: parsed.data.externalCampaignUrl,
    reason: parsed.data.reason,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistDonationStateToDb();

  return NextResponse.json(
    { campaign: res.campaign },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
