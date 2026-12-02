import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  confirmPasswordResetOtp,
  requestPasswordResetOtp,
} from '@/lib/user-auth-store';

const PasswordResetSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('request'),
    email: z.string().trim().email('Alamat email tidak valid.').max(120),
  }),
  z.object({
    action: z.literal('confirm'),
    email: z.string().trim().email('Alamat email tidak valid.').max(120),
    code: z.string().trim().regex(/^\d{6}$/, 'Kode OTP harus 6 digit angka.'),
    newPassword: z
      .string()
      .min(8, 'Kata sandi baru minimal 8 karakter.')
      .max(128, 'Kata sandi baru maksimal 128 karakter.'),
  }),
]);

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = PasswordResetSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Permintaan reset kata sandi tidak valid.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (parsed.data.action === 'request') {
    const result = await requestPasswordResetOtp({ email: parsed.data.email });
    if (!result.ok) {
      return NextResponse.json(
        { error: { code: result.code, message: result.message } },
        { status: result.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        message: result.message,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const confirm = await confirmPasswordResetOtp({
    email: parsed.data.email,
    code: parsed.data.code,
    newPassword: parsed.data.newPassword,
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
      message: confirm.message,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
