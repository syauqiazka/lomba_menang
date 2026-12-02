import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import { hydrateDonationStoreFromDb, persistDonationStateToDb } from '@/lib/donation-store';
import { syncCampaignWithProvider } from '@/lib/fundraising-providers/sync-service';

const SyncSchema = z.object({
  campaignId: z.string().min(3).max(64),
});

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['ADMIN']);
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

  const parsed = SyncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'campaignId wajib valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();

  const res = await syncCampaignWithProvider({
    campaignId: parsed.data.campaignId,
    actorId: auth.session.userId,
    actorRole: auth.session.role,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistDonationStateToDb();

  return NextResponse.json(
    { result: res.result, log: res.log },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
