import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  createSignedSessionToken,
  getSessionFromRequest,
  SESSION_COOKIE_NAME,
  verifyPrivilegedAccessKey,
} from '@/lib/donation-auth';

const SessionCreateSchema = z.object({
  displayName: z.string().min(2).max(80),
  role: z.enum(['APPLICANT', 'MODERATOR', 'ADMIN']).default('APPLICANT'),
  accessKey: z.string().max(128).optional(),
  applicantEmailHint: z.string().email().max(120).optional(),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  return NextResponse.json(
    {
      authenticated: Boolean(session),
      user: session
        ? {
            userId: session.userId,
            displayName: session.displayName,
            role: session.role,
          }
        : null,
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

  const { displayName, role, accessKey, applicantEmailHint } = parsed.data;

  if (role === 'MODERATOR' || role === 'ADMIN') {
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
  }

  const userId =
    role === 'APPLICANT'
      ? applicantEmailHint
        ? `app_usr_${crypto.createHash('sha256').update(applicantEmailHint.toLowerCase()).digest('hex').slice(0, 12)}`
        : `app_usr_${crypto.randomUUID().slice(0, 12)}`
      : `${role.toLowerCase()}_${crypto.createHash('sha256').update(displayName.trim().toLowerCase()).digest('hex').slice(0, 10)}`;

  const token = createSignedSessionToken({
    userId,
    displayName: displayName.trim(),
    role,
  });

  const response = NextResponse.json(
    {
      authenticated: true,
      user: {
        userId,
        displayName: displayName.trim(),
        role,
      },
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
  return response;
}
