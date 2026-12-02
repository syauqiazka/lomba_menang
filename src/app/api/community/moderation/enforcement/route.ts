import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  applyAccountEnforcement,
  getUserViolationHistory,
  hydrateCommunityStoreFromDb,
  persistCommunityStateToDb,
} from '@/lib/community-store';

const EnforcementSchema = z.object({
  targetUserId: z.string().min(3).max(80),
  action: z.enum(['WARNING', 'TEMPORARY_SUSPENSION', 'PERMANENT_SUSPENSION', 'REINSTATED']),
  violationCategory: z.enum([
    'PERSONAL_FUNDRAISING',
    'FRAUDULENT_CLAIM',
    'DELIBERATE_MISINFORMATION',
    'HARASSMENT',
    'VICTIM_IDENTITY_EXPOSURE',
    'REPEATED_SPAM',
    'MALICIOUS_LINK',
  ]),
  reason: z.string().min(5).max(800),
  durationHours: z.number().int().min(1).max(720).optional(),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const { searchParams } = new URL(request.url);
  const targetUserId = searchParams.get('userId')?.trim();
  if (!targetUserId) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Parameter userId wajib diisi.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  await hydrateCommunityStoreFromDb();
  const res = getUserViolationHistory(session, targetUserId);
  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(res, { status: 200, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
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

  const parsed = EnforcementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Parameter penindakan akun tidak valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateCommunityStoreFromDb();

  const res = applyAccountEnforcement({
    ...parsed.data,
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
    { enforcement: res.enforcement },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
