import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/session-auth';
import {
  confirmEmailVerificationOtp,
  requestEmailVerificationOtp,
} from '@/lib/user-auth-store';

const VerifyEmailSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('request'),
  }),
  z.object({
    action: z.literal('confirm'),
    code: z.string().trim().regex(/^\d{6}$/, 'Kode OTP harus 6 digit angka.'),
  }),
]);

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['APPLICANT']);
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

  const parsed = VerifyEmailSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Permintaan verifikasi email tidak valid.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (parsed.data.action === 'request') {
    const result = await requestEmailVerificationOtp(auth.session.userId);
    if (!result.ok) {
      return NextResponse.json(
        { error: { code: result.code, message: result.message } },
        { status: result.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        emailMasked: result.emailMasked,
        deliveryProvider: result.deliveryProvider,
        message: 'Kode verifikasi 6 digit telah diproses untuk email terdaftar Anda.',
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const confirm = await confirmEmailVerificationOtp({
    userId: auth.session.userId,
    code: parsed.data.code,
  });
  if (!confirm.ok) {
    return NextResponse.json(
      { error: { code: confirm.code, message: confirm.message } },
      { status: confirm.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      emailVerified: true,
      emailVerifiedAt: confirm.emailVerifiedAt,
      message: 'Email akun Anda berhasil diverifikasi.',
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
