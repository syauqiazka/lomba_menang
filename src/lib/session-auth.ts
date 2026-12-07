import crypto from 'crypto';
import type { NextRequest } from 'next/server';
import { getMcpServiceSecret } from '@/lib/service-auth';
import type { UserRole } from '@/types/auth';

export const SESSION_COOKIE_NAME = 'resqmap_session';
const LEGACY_SESSION_COOKIE_NAME = 'bismillah_session';
const SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours

export interface SessionUser {
  userId: string;
  displayName: string;
  role: UserRole;
  iat: number;
  exp: number;
}

function getSessionSigningSecret(): string {
  const resqSecret = process.env.RESQMAP_SESSION_SECRET?.trim();
  if (resqSecret && resqSecret.length >= 16) {
    return resqSecret;
  }
  const envSecret = process.env.DONATION_SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  return getMcpServiceSecret();
}

function signSessionPayload(encoded: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
}

export function deriveServerSaltedUserId(
  prefix: string,
  rawKey: string,
  length = 12
): string {
  const normalized = rawKey.trim().toLowerCase();
  const digest = crypto
    .createHmac('sha256', getSessionSigningSecret())
    .update(normalized)
    .digest('hex')
    .slice(0, length);
  return `${prefix}_${digest}`;
}

export function createSignedSessionToken(input: {
  userId: string;
  displayName: string;
  role: UserRole;
  ttlSec?: number;
  nowMs?: number;
}): string {
  const iat = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const exp = iat + (input.ttlSec ?? SESSION_TTL_SEC);
  const payload: SessionUser = {
    userId: input.userId,
    displayName: input.displayName,
    role: input.role,
    iat,
    exp,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = signSessionPayload(encoded, getSessionSigningSecret());
  return `${encoded}.${sig}`;
}

export function verifySignedSessionToken(
  token: string | undefined | null,
  nowMs?: number
): SessionUser | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encoded, receivedSig] = parts;
  const expectedSig = signSessionPayload(encoded, getSessionSigningSecret());
  const recvBuf = Buffer.from(receivedSig, 'utf-8');
  const expBuf = Buffer.from(expectedSig, 'utf-8');
  if (recvBuf.length !== expBuf.length || !crypto.timingSafeEqual(recvBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionUser;
    if (
      !parsed ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.displayName !== 'string' ||
      (parsed.role !== 'APPLICANT' && parsed.role !== 'MODERATOR' && parsed.role !== 'ADMIN') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    const nowSec = Math.floor((nowMs ?? Date.now()) / 1000);
    if (parsed.exp <= nowSec) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const k = pair.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function getSessionFromRequest(request: Request | NextRequest): SessionUser | null {
  if ('cookies' in request && typeof request.cookies?.get === 'function') {
    const cookieVal =
      request.cookies.get(SESSION_COOKIE_NAME)?.value ??
      request.cookies.get(LEGACY_SESSION_COOKIE_NAME)?.value;
    if (cookieVal) {
      return verifySignedSessionToken(cookieVal);
    }
  }
  const cookieHeader = request.headers.get('cookie');
  const rawToken =
    parseCookieHeader(cookieHeader, SESSION_COOKIE_NAME) ??
    parseCookieHeader(cookieHeader, LEGACY_SESSION_COOKIE_NAME);
  if (rawToken) {
    return verifySignedSessionToken(rawToken);
  }

  // Mobile native clients store the HMAC-signed session token in SecureStore and send Authorization: Bearer
  const authHeader = request.headers.get('authorization');
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1]) {
      return verifySignedSessionToken(match[1].trim());
    }
  }
  return null;
}

function constantTimeMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies server-side role credentials.
 * In production, MODERATION_REVIEWER_KEY and MODERATION_ADMIN_KEY must be set explicitly.
 */
export function verifyPrivilegedAccessKey(
  role: 'MODERATOR' | 'ADMIN',
  providedKey?: string
): boolean {
  if (!providedKey || typeof providedKey !== 'string') return false;
  const trimmed = providedKey.trim();
  if (trimmed.length < 8) return false;

  const envKey =
    role === 'ADMIN'
      ? process.env.MODERATION_ADMIN_KEY?.trim()
      : process.env.MODERATION_REVIEWER_KEY?.trim();

  if (envKey && envKey.length >= 8) {
    return constantTimeMatch(trimmed, envKey);
  }

  return false;
}

export function assertAuthorizedRole(
  session: SessionUser | null,
  allowedRoles: UserRole[]
): { ok: true; session: SessionUser } | { ok: false; status: 401 | 403; code: string; message: string } {
  if (!session) {
    return {
      ok: false,
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Autentikasi sesi diperlukan untuk mengakses endpoint ini.',
    };
  }
  if (!allowedRoles.includes(session.role)) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_ROLE',
      message: `Peran ${session.role} tidak memiliki izin untuk aksi ini.`,
    };
  }
  return { ok: true, session };
}

export function assertEvidenceAccess(
  session: SessionUser | null,
  record: { ownerUserId: string }
): { ok: true; session: SessionUser } | { ok: false; status: 401 | 403; code: string; message: string } {
  if (!session) {
    return {
      ok: false,
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
      message: 'Dokumen bukti bersifat privat dan hanya dapat diakses pengguna terautentikasi.',
    };
  }
  if (session.role === 'MODERATOR' || session.role === 'ADMIN') {
    return { ok: true, session };
  }
  if (session.userId === record.ownerUserId) {
    return { ok: true, session };
  }
  return {
    ok: false,
    status: 403,
    code: 'FORBIDDEN_IDOR',
    message: 'Akses ditolak: Anda tidak berhak melihat atau mengunduh bukti milik pengguna lain.',
  };
}

export function assertNotSelfApproval(
  verifierUserId: string,
  submitterUserId: string
): { ok: true } | { ok: false; status: 403; code: string; message: string } {
  if (verifierUserId === submitterUserId) {
    return {
      ok: false,
      status: 403,
      code: 'SELF_APPROVAL_FORBIDDEN',
      message: 'Pelapor tidak diperbolehkan memverifikasi atau menyetujui pengajuannya sendiri.',
    };
  }
  return { ok: true };
}
