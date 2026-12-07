import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createSignedSessionToken,
  deriveServerSaltedUserId,
  getSessionFromRequest,
  SESSION_COOKIE_NAME,
  verifyPrivilegedAccessKey,
} from '@/lib/session-auth';
import {
  authenticateApplicantAccount,
  confirmRegistrationWithOtp,
  getApplicantEmailVerificationStatus,
  registerApplicantAccount,
  requestRegistrationEmailOtp,
} from '@/lib/user-auth-store';

const SessionCreateSchema = z.object({
  mode: z
    .enum(['login', 'register', 'register_request_otp', 'register_confirm_otp'])
    .default('login'),
  displayName: z.string().min(2).max(80).optional(),
  email: z.string().email().max(120).optional(),
  password: z.string().min(8).max(128).optional(),
  otpCode: z.string().trim().regex(/^\d{6}$/, 'Kode OTP harus 6 digit angka.').optional(),
  role: z.enum(['APPLICANT', 'MODERATOR', 'ADMIN']).default('APPLICANT'),
  accessKey: z.string().max(128).optional(),
  clientType: z.enum(['web', 'mobile']).default('web'),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      {
        authenticated: false,
        user: null,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const applicantStatus =
    session.role === 'APPLICANT'
      ? await getApplicantEmailVerificationStatus(session.userId)
      : null;

  return NextResponse.json(
    {
      authenticated: true,
      user: {
        userId: session.userId,
        displayName: session.displayName,
        role: session.role,
        ...(applicantStatus
          ? {
              emailVerified: applicantStatus.emailVerified,
              ...(applicantStatus.emailMasked ? { emailMasked: applicantStatus.emailMasked } : {}),
            }
          : {}),
      },
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body harus berupa JSON yang valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = SessionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Nama tampilan (2–80 karakter) dan peran wajib valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { mode, displayName, email, password, otpCode, role, accessKey, clientType } = parsed.data;

  let userId = '';
  let resolvedDisplayName = displayName?.trim() ?? '';
  let applicantEmailVerified: boolean | undefined;

  if (role === 'APPLICANT') {
    if (!email || !password) {
      return NextResponse.json(
        {
          error: {
            code: 'PASSWORD_AND_EMAIL_REQUIRED',
            message: 'Email valid dan kata sandi (minimal 8 karakter) wajib diisi.',
          },
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (mode === 'register_request_otp') {
      if (!resolvedDisplayName || resolvedDisplayName.length < 2) {
        return NextResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Nama lengkap/organisasi (minimal 2 karakter) wajib diisi saat mendaftar.',
            },
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      const reqOtp = await requestRegistrationEmailOtp({
        displayName: resolvedDisplayName,
        email,
        password,
      });
      if (!reqOtp.ok) {
        return NextResponse.json(
          { error: { code: reqOtp.code, message: reqOtp.message } },
          { status: reqOtp.status, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      return NextResponse.json(
        {
          otpSent: true,
          emailMasked: reqOtp.emailMasked,
          deliveryProvider: reqOtp.deliveryProvider,
          message: `Kode OTP 6 digit telah dikirim ke ${reqOtp.emailMasked}.`,
        },
        { status: 200, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    if (mode === 'register_confirm_otp') {
      if (!resolvedDisplayName || resolvedDisplayName.length < 2) {
        return NextResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Nama lengkap/organisasi (minimal 2 karakter) wajib diisi saat mendaftar.',
            },
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      if (!otpCode) {
        return NextResponse.json(
          {
            error: {
              code: 'OTP_REQUIRED',
              message: 'Kode OTP 6 digit wajib diisi untuk menyelesaikan pendaftaran.',
            },
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      const regOtp = await confirmRegistrationWithOtp({
        displayName: resolvedDisplayName,
        email,
        password,
        code: otpCode,
      });
      if (!regOtp.ok) {
        return NextResponse.json(
          { error: { code: regOtp.code, message: regOtp.message } },
          { status: regOtp.status, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      userId = regOtp.user.id;
      resolvedDisplayName = regOtp.user.displayName;
      applicantEmailVerified = true;
    } else if (mode === 'register') {
      if (!resolvedDisplayName || resolvedDisplayName.length < 2) {
        return NextResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Nama lengkap/organisasi (minimal 2 karakter) wajib diisi saat mendaftar.',
            },
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      const reg = await registerApplicantAccount({
        displayName: resolvedDisplayName,
        email,
        password,
      });
      if (!reg.ok) {
        return NextResponse.json(
          { error: { code: reg.code, message: reg.message } },
          { status: reg.status, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      userId = reg.user.id;
      resolvedDisplayName = reg.user.displayName;
      applicantEmailVerified = Boolean(reg.user.emailVerified);
    } else {
      const auth = await authenticateApplicantAccount({ email, password });
      if (!auth.ok) {
        return NextResponse.json(
          { error: { code: auth.code, message: auth.message } },
          { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      userId = auth.user.id;
      resolvedDisplayName = auth.user.displayName;
      applicantEmailVerified = Boolean(auth.user.emailVerified);
    }
  } else {
    if (!resolvedDisplayName || resolvedDisplayName.length < 2) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Nama petugas (minimal 2 karakter) wajib diisi.',
          },
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const ok = verifyPrivilegedAccessKey(role, accessKey);
    if (!ok) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_PRIVILEGED_KEY',
            message: `Kunci akses server untuk peran ${role} tidak valid atau belum dikonfigurasi.`,
          },
        },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    userId = deriveServerSaltedUserId(role.toLowerCase(), resolvedDisplayName, 10);
  }

  const token = createSignedSessionToken({
    userId,
    displayName: resolvedDisplayName,
    role,
  });

  const expiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();

  const response = NextResponse.json(
    {
      authenticated: true,
      user: {
        userId,
        displayName: resolvedDisplayName,
        role,
        ...(applicantEmailVerified !== undefined
          ? { emailVerified: applicantEmailVerified }
          : {}),
      },
      ...(clientType === 'mobile'
        ? {
            sessionToken: token,
            expiresAt,
          }
        : {}),
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 12 * 60 * 60,
  });

  return response;
}

export async function DELETE() {
  const response = NextResponse.json(
    { authenticated: false, user: null },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  response.cookies.set('bismillah_session', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return response;
}
