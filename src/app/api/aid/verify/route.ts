import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getAidVerificationQueue, verifyAidRecord } from '@/lib/aid-store';
import { safeRevalidateTag } from '@/lib/cache-invalidation';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/session-auth';

const VerifyAidSchema = z.object({
  targetType: z.enum(['AID_NEED', 'AID_DELIVERY']),
  targetId: z.string().trim().min(3).max(80),
  nextStatus: z.enum(['VERIFIED', 'NEEDS_REVISION', 'REJECTED']),
  notes: z.string().trim().min(5, 'Catatan verifikasi minimal 5 karakter.').max(1200),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const queue = await getAidVerificationQueue();
  return NextResponse.json(queue, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function handleVerify(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = VerifyAidSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Permintaan verifikasi tidak valid.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const res = await verifyAidRecord({
    ...parsed.data,
    verifierId: auth.session.userId,
    verifierRole: auth.session.role,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  safeRevalidateTag('aid-data');

  return NextResponse.json(
    {
      ok: true,
      currentStatus: res.currentStatus,
      verification: res.record,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  return handleVerify(request);
}

export async function PATCH(request: Request) {
  return handleVerify(request);
}
