import { NextResponse } from 'next/server';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import { getModerationOverview, hydrateDonationStoreFromDb } from '@/lib/donation-store';

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();
  const overview = getModerationOverview();
  return NextResponse.json(overview, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
