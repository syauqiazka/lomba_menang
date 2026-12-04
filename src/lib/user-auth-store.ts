import crypto from 'crypto';
import { deriveServerSaltedUserId } from '@/lib/session-auth';
import { sendTransactionalEmail } from '@/lib/email-delivery';
import { buildResqmapOtpEmail } from '@/lib/email-templates';
import { isDbCircuitOpen, prisma } from '@/lib/prisma';

export interface PublicUserAccount {
  id: string;
  email: string;
  displayName: string;
  role: 'APPLICANT';
  emailVerified?: boolean;
}

interface StoredUserAccount extends PublicUserAccount {
  passwordHash: string;
  emailVerifiedAt: string | null;
  createdAt: string;
}

export type AuthTokenPurposeType = 'EMAIL_VERIFY' | 'PASSWORD_RESET';

interface StoredAuthToken {
  id: string;
  email: string;
  purpose: AuthTokenPurposeType;
  codeHash: string;
  attempts: number;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;
const SCRYPT_KEYLEN = 64;
const OTP_TTL_MS = 15 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

let memoryTestMode = false;
const inMemoryAccounts = new Map<string, StoredUserAccount>();
const inMemoryAuthTokens: StoredAuthToken[] = [];

export function resetUserAuthStoreForTests(): void {
  memoryTestMode = true;
  inMemoryAccounts.clear();
  inMemoryAuthTokens.length = 0;
}

function getOtpSecret(): string {
  return (
    process.env.DONATION_SESSION_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.MCP_SERVICE_SECRET?.trim() ||
    process.env.MODERATION_ADMIN_KEY?.trim() ||
    'resqmap_otp_dev_secret_2026'
  );
}

function hashOtpCode(email: string, purpose: AuthTokenPurposeType, code: string): string {
  return crypto
    .createHmac('sha256', getOtpSecret())
    .update(`${email.trim().toLowerCase()}|${purpose}|${code.trim()}`, 'utf8')
    .digest('hex');
}

function generateSixDigitOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

function verifyOtpHashMatch(
  email: string,
  purpose: AuthTokenPurposeType,
  candidateCode: string,
  storedHashHex: string
): boolean {
  const expectedHex = hashOtpCode(email, purpose, candidateCode);
  try {
    const a = Buffer.from(expectedHex, 'hex');
    const b = Buffer.from(storedHashHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function maskEmailAddress(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}${'*'.repeat(Math.max(2, local.length - prefix.length))}@${domain}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !parts[1] || !parts[2]) {
    return false;
  }

  const [, salt, expectedHex] = parts;
  try {
    const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN, SCRYPT_OPTIONS);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function shouldUseMemoryStore(): boolean {
  if (memoryTestMode) return true;
  if (!process.env.DATABASE_URL?.trim()) return true;
  return false;
}

export async function registerApplicantAccount(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<
  | { ok: true; user: PublicUserAccount }
  | { ok: false; status: number; code: string; message: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim();

  if (cleanName.length < 2 || cleanName.length > 80) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Nama tampilan harus antara 2 hingga 80 karakter.',
    };
  }

  if (input.password.length < 8 || input.password.length > 128) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kata sandi harus antara 8 hingga 128 karakter.',
    };
  }

  const userId = deriveServerSaltedUserId('app_usr', normalizedEmail, 12);
  const passwordHash = hashPassword(input.password);

  if (shouldUseMemoryStore()) {
    if (inMemoryAccounts.has(normalizedEmail)) {
      return {
        ok: false,
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email sudah terdaftar. Silakan masuk dengan kata sandi Anda.',
      };
    }

    const account: StoredUserAccount = {
      id: userId,
      email: normalizedEmail,
      displayName: cleanName,
      role: 'APPLICANT',
      passwordHash,
      emailVerifiedAt: null,
      createdAt: new Date().toISOString(),
    };
    inMemoryAccounts.set(normalizedEmail, account);

    return {
      ok: true,
      user: {
        id: account.id,
        email: account.email,
        displayName: account.displayName,
        role: 'APPLICANT',
        emailVerified: false,
      },
    };
  }

  if (isDbCircuitOpen()) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Layanan autentikasi database sedang tidak tersedia. Coba beberapa saat lagi.',
    };
  }

  try {
    const existing = await prisma.userAccount.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      return {
        ok: false,
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email sudah terdaftar. Silakan masuk dengan kata sandi Anda.',
      };
    }

    const created = await prisma.userAccount.create({
      data: {
        id: userId,
        email: normalizedEmail,
        displayName: cleanName,
        role: 'APPLICANT',
        passwordHash,
      },
    });

    return {
      ok: true,
      user: {
        id: created.id,
        email: created.email,
        displayName: created.displayName,
        role: 'APPLICANT',
        emailVerified: Boolean(created.emailVerifiedAt),
      },
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Gagal mendaftarkan akun ke database.',
    };
  }
}

export async function requestRegistrationEmailOtp(input: {
  displayName: string;
  email: string;
  password: string;
}): Promise<
  | {
      ok: true;
      emailMasked: string;
      deliveryProvider: 'resend' | 'memory-test' | 'dev-noop';
    }
  | { ok: false; status: number; code: string; message: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim();

  if (cleanName.length < 2 || cleanName.length > 80) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Nama tampilan harus antara 2 hingga 80 karakter.',
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 120) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Format alamat email tidak valid.',
    };
  }

  if (input.password.length < 8 || input.password.length > 128) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kata sandi harus antara 8 hingga 128 karakter.',
    };
  }

  if (shouldUseMemoryStore()) {
    if (inMemoryAccounts.has(normalizedEmail)) {
      return {
        ok: false,
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email sudah terdaftar. Silakan masuk dengan kata sandi Anda.',
      };
    }
  } else {
    if (isDbCircuitOpen()) {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Layanan autentikasi database sedang tidak tersedia. Coba beberapa saat lagi.',
      };
    }
    try {
      const existing = await prisma.userAccount.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });
      if (existing) {
        return {
          ok: false,
          status: 409,
          code: 'EMAIL_ALREADY_REGISTERED',
          message: 'Email sudah terdaftar. Silakan masuk dengan kata sandi Anda.',
        };
      }
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Gagal memeriksa ketersediaan email di database.',
      };
    }
  }

  const otpCode = generateSixDigitOtp();
  const codeHash = hashOtpCode(normalizedEmail, 'EMAIL_VERIFY', otpCode);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  if (shouldUseMemoryStore()) {
    for (const t of inMemoryAuthTokens) {
      if (t.email === normalizedEmail && t.purpose === 'EMAIL_VERIFY' && !t.usedAt) {
        t.usedAt = now.toISOString();
      }
    }
    inMemoryAuthTokens.push({
      id: `tok_${crypto.randomUUID().slice(0, 12)}`,
      email: normalizedEmail,
      purpose: 'EMAIL_VERIFY',
      codeHash,
      attempts: 0,
      expiresAt: expiresAt.toISOString(),
      usedAt: null,
      createdAt: now.toISOString(),
    });
  } else {
    try {
      await prisma.authToken.updateMany({
        where: { email: normalizedEmail, purpose: 'EMAIL_VERIFY', usedAt: null },
        data: { usedAt: now },
      });
      await prisma.authToken.create({
        data: {
          email: normalizedEmail,
          purpose: 'EMAIL_VERIFY',
          codeHash,
          expiresAt,
        },
      });
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Gagal membuat kode verifikasi email pendaftaran.',
      };
    }
  }

  const renderedEmail = buildResqmapOtpEmail({
    template: 'REGISTER_VERIFY',
    otpCode,
    recipientName: cleanName,
  });

  const sent = await sendTransactionalEmail({
    to: normalizedEmail,
    subject: renderedEmail.subject,
    text: renderedEmail.text,
    html: renderedEmail.html,
    purpose: 'EMAIL_VERIFY',
    otpCode,
  });

  if (!sent.delivered && (sent.provider === 'resend' || process.env.NODE_ENV === 'production')) {
    return {
      ok: false,
      status: sent.provider === 'resend' ? 502 : 503,
      code: 'EMAIL_DELIVERY_FAILED',
      message: sent.errorMessage ?? 'Gagal mengirim kode OTP ke email Anda.',
    };
  }

  return {
    ok: true,
    emailMasked: maskEmailAddress(normalizedEmail),
    deliveryProvider: sent.provider,
  };
}

export async function confirmRegistrationWithOtp(input: {
  displayName: string;
  email: string;
  password: string;
  code: string;
}): Promise<
  | { ok: true; user: PublicUserAccount }
  | { ok: false; status: number; code: string; message: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.displayName.trim();
  const cleanCode = input.code.trim();

  if (cleanName.length < 2 || cleanName.length > 80) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Nama tampilan harus antara 2 hingga 80 karakter.',
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 120) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Format alamat email tidak valid.',
    };
  }

  if (input.password.length < 8 || input.password.length > 128) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kata sandi harus antara 8 hingga 128 karakter.',
    };
  }

  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kode OTP harus berupa 6 digit angka.',
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const userId = deriveServerSaltedUserId('app_usr', normalizedEmail, 12);
  const passwordHash = hashPassword(input.password);

  if (shouldUseMemoryStore()) {
    if (inMemoryAccounts.has(normalizedEmail)) {
      return {
        ok: false,
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email sudah terdaftar. Silakan masuk dengan kata sandi Anda.',
      };
    }

    const token = [...inMemoryAuthTokens]
      .reverse()
      .find((t) => t.email === normalizedEmail && t.purpose === 'EMAIL_VERIFY' && !t.usedAt);

    if (!token || new Date(token.expiresAt).getTime() <= now.getTime()) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_EXPIRED_OR_MISSING',
        message: 'Kode verifikasi tidak ditemukan atau sudah kedaluwarsa. Minta kode baru.',
      };
    }

    if (token.attempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Batas percobaan kode terlampaui. Silakan minta kode verifikasi baru.',
      };
    }

    if (!verifyOtpHashMatch(normalizedEmail, 'EMAIL_VERIFY', cleanCode, token.codeHash)) {
      token.attempts += 1;
      if (token.attempts >= MAX_OTP_ATTEMPTS) {
        token.usedAt = nowIso;
      }
      return {
        ok: false,
        status: 400,
        code: 'OTP_INVALID',
        message: 'Kode verifikasi tidak sesuai.',
      };
    }

    token.usedAt = nowIso;
    const account: StoredUserAccount = {
      id: userId,
      email: normalizedEmail,
      displayName: cleanName,
      role: 'APPLICANT',
      passwordHash,
      emailVerifiedAt: nowIso,
      createdAt: nowIso,
    };
    inMemoryAccounts.set(normalizedEmail, account);

    return {
      ok: true,
      user: {
        id: account.id,
        email: account.email,
        displayName: account.displayName,
        role: 'APPLICANT',
        emailVerified: true,
      },
    };
  }

  if (isDbCircuitOpen()) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Layanan autentikasi database sedang tidak tersedia.',
    };
  }

  try {
    const existing = await prisma.userAccount.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      return {
        ok: false,
        status: 409,
        code: 'EMAIL_ALREADY_REGISTERED',
        message: 'Email sudah terdaftar. Silakan masuk dengan kata sandi Anda.',
      };
    }

    const token = await prisma.authToken.findFirst({
      where: { email: normalizedEmail, purpose: 'EMAIL_VERIFY', usedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!token || token.expiresAt.getTime() <= now.getTime()) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_EXPIRED_OR_MISSING',
        message: 'Kode verifikasi tidak ditemukan atau sudah kedaluwarsa. Minta kode baru.',
      };
    }

    if (token.attempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Batas percobaan kode terlampaui. Silakan minta kode verifikasi baru.',
      };
    }

    if (!verifyOtpHashMatch(normalizedEmail, 'EMAIL_VERIFY', cleanCode, token.codeHash)) {
      const nextAttempts = token.attempts + 1;
      await prisma.authToken.update({
        where: { id: token.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { usedAt: now } : {}),
        },
      });
      return {
        ok: false,
        status: 400,
        code: 'OTP_INVALID',
        message: 'Kode verifikasi tidak sesuai.',
      };
    }

    const [, created] = await prisma.$transaction([
      prisma.authToken.update({
        where: { id: token.id },
        data: { usedAt: now },
      }),
      prisma.userAccount.create({
        data: {
          id: userId,
          email: normalizedEmail,
          displayName: cleanName,
          role: 'APPLICANT',
          passwordHash,
          emailVerifiedAt: now,
        },
      }),
    ]);

    return {
      ok: true,
      user: {
        id: created.id,
        email: created.email,
        displayName: created.displayName,
        role: 'APPLICANT',
        emailVerified: true,
      },
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Gagal mendaftarkan akun terverifikasi ke database.',
    };
  }
}

export async function authenticateApplicantAccount(input: {
  email: string;
  password: string;
}): Promise<
  | { ok: true; user: PublicUserAccount }
  | { ok: false; status: number; code: string; message: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();

  if (shouldUseMemoryStore()) {
    const found = inMemoryAccounts.get(normalizedEmail);
    if (!found || !verifyPassword(input.password, found.passwordHash)) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Email atau kata sandi tidak sesuai.',
      };
    }

    return {
      ok: true,
      user: {
        id: found.id,
        email: found.email,
        displayName: found.displayName,
        role: 'APPLICANT',
        emailVerified: Boolean(found.emailVerifiedAt),
      },
    };
  }

  if (isDbCircuitOpen()) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Layanan autentikasi database sedang tidak tersedia.',
    };
  }

  try {
    const found = await prisma.userAccount.findUnique({
      where: { email: normalizedEmail },
    });

    if (!found || found.role !== 'APPLICANT' || !verifyPassword(input.password, found.passwordHash)) {
      return {
        ok: false,
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Email atau kata sandi tidak sesuai.',
      };
    }

    return {
      ok: true,
      user: {
        id: found.id,
        email: found.email,
        displayName: found.displayName,
        role: 'APPLICANT',
        emailVerified: Boolean(found.emailVerifiedAt),
      },
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Gagal memverifikasi akun pada database.',
    };
  }
}

export async function getApplicantEmailVerificationStatus(userId: string): Promise<{
  emailVerified: boolean;
  emailMasked?: string;
}> {
  if (shouldUseMemoryStore()) {
    for (const acc of inMemoryAccounts.values()) {
      if (acc.id === userId) {
        return {
          emailVerified: Boolean(acc.emailVerifiedAt),
          emailMasked: maskEmailAddress(acc.email),
        };
      }
    }
    return { emailVerified: false };
  }

  if (isDbCircuitOpen()) {
    return { emailVerified: false };
  }

  try {
    const found = await prisma.userAccount.findUnique({
      where: { id: userId },
      select: { email: true, emailVerifiedAt: true },
    });
    if (!found) return { emailVerified: false };
    return {
      emailVerified: Boolean(found.emailVerifiedAt),
      emailMasked: maskEmailAddress(found.email),
    };
  } catch {
    return { emailVerified: false };
  }
}

export async function requestEmailVerificationOtp(userId: string): Promise<
  | { ok: true; deliveryProvider: string; emailMasked: string }
  | { ok: false; status: number; code: string; message: string }
> {
  let accountEmail: string | null = null;
  let accountDisplayName: string | null = null;
  let alreadyVerified = false;

  if (shouldUseMemoryStore()) {
    for (const acc of inMemoryAccounts.values()) {
      if (acc.id === userId) {
        accountEmail = acc.email;
        accountDisplayName = acc.displayName;
        alreadyVerified = Boolean(acc.emailVerifiedAt);
        break;
      }
    }
  } else {
    if (isDbCircuitOpen()) {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Layanan database autentikasi sedang tidak tersedia.',
      };
    }
    try {
      const found = await prisma.userAccount.findUnique({ where: { id: userId } });
      if (found && found.role === 'APPLICANT') {
        accountEmail = found.email;
        accountDisplayName = found.displayName;
        alreadyVerified = Boolean(found.emailVerifiedAt);
      }
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Gagal memeriksa akun pengguna.',
      };
    }
  }

  if (!accountEmail) {
    return {
      ok: false,
      status: 404,
      code: 'ACCOUNT_NOT_FOUND',
      message: 'Akun pengguna tidak ditemukan.',
    };
  }

  if (alreadyVerified) {
    return {
      ok: false,
      status: 400,
      code: 'EMAIL_ALREADY_VERIFIED',
      message: 'Email akun Anda sudah terverifikasi.',
    };
  }

  const otpCode = generateSixDigitOtp();
  const codeHash = hashOtpCode(accountEmail, 'EMAIL_VERIFY', otpCode);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  if (shouldUseMemoryStore()) {
    for (const t of inMemoryAuthTokens) {
      if (t.email === accountEmail && t.purpose === 'EMAIL_VERIFY' && !t.usedAt) {
        t.usedAt = now.toISOString();
      }
    }
    inMemoryAuthTokens.push({
      id: `tok_${crypto.randomUUID().slice(0, 12)}`,
      email: accountEmail,
      purpose: 'EMAIL_VERIFY',
      codeHash,
      attempts: 0,
      expiresAt: expiresAt.toISOString(),
      usedAt: null,
      createdAt: now.toISOString(),
    });
  } else {
    try {
      await prisma.authToken.updateMany({
        where: { email: accountEmail, purpose: 'EMAIL_VERIFY', usedAt: null },
        data: { usedAt: now },
      });
      await prisma.authToken.create({
        data: {
          email: accountEmail,
          purpose: 'EMAIL_VERIFY',
          codeHash,
          expiresAt,
        },
      });
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Gagal membuat kode verifikasi email.',
      };
    }
  }

  const renderedVerifyEmail = buildResqmapOtpEmail({
    template: 'ACCOUNT_EMAIL_VERIFY',
    otpCode,
    recipientName: accountDisplayName,
  });

  const sent = await sendTransactionalEmail({
    to: accountEmail,
    subject: renderedVerifyEmail.subject,
    text: renderedVerifyEmail.text,
    html: renderedVerifyEmail.html,
    purpose: 'EMAIL_VERIFY',
    otpCode,
  });

  if (!sent.delivered && (sent.provider === 'resend' || process.env.NODE_ENV === 'production')) {
    return {
      ok: false,
      status: sent.provider === 'resend' ? 502 : 503,
      code: 'EMAIL_DELIVERY_FAILED',
      message: sent.errorMessage ?? 'Gagal mengirim kode OTP ke email Anda.',
    };
  }

  return {
    ok: true,
    deliveryProvider: sent.provider,
    emailMasked: maskEmailAddress(accountEmail),
  };
}

export async function confirmEmailVerificationOtp(input: {
  userId: string;
  code: string;
}): Promise<
  | { ok: true; emailVerifiedAt: string }
  | { ok: false; status: number; code: string; message: string }
> {
  const cleanCode = input.code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kode verifikasi harus berupa 6 digit angka.',
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();

  if (shouldUseMemoryStore()) {
    let targetAccount: StoredUserAccount | null = null;
    for (const acc of inMemoryAccounts.values()) {
      if (acc.id === input.userId) {
        targetAccount = acc;
        break;
      }
    }
    if (!targetAccount) {
      return { ok: false, status: 404, code: 'ACCOUNT_NOT_FOUND', message: 'Akun tidak ditemukan.' };
    }

    const token = [...inMemoryAuthTokens]
      .reverse()
      .find((t) => t.email === targetAccount!.email && t.purpose === 'EMAIL_VERIFY' && !t.usedAt);
    if (!token || new Date(token.expiresAt).getTime() <= now.getTime()) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_EXPIRED_OR_MISSING',
        message: 'Kode verifikasi tidak ditemukan atau sudah kedaluwarsa. Minta kode baru.',
      };
    }
    if (token.attempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Batas percobaan kode terlampaui. Silakan minta kode verifikasi baru.',
      };
    }

    if (!verifyOtpHashMatch(targetAccount.email, 'EMAIL_VERIFY', cleanCode, token.codeHash)) {
      token.attempts += 1;
      if (token.attempts >= MAX_OTP_ATTEMPTS) {
        token.usedAt = nowIso;
      }
      return {
        ok: false,
        status: 400,
        code: 'OTP_INVALID',
        message: 'Kode verifikasi tidak sesuai.',
      };
    }

    token.usedAt = nowIso;
    targetAccount.emailVerifiedAt = nowIso;
    targetAccount.emailVerified = true;
    return { ok: true, emailVerifiedAt: nowIso };
  }

  if (isDbCircuitOpen()) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Layanan database autentikasi sedang tidak tersedia.',
    };
  }

  try {
    const account = await prisma.userAccount.findUnique({ where: { id: input.userId } });
    if (!account || account.role !== 'APPLICANT') {
      return { ok: false, status: 404, code: 'ACCOUNT_NOT_FOUND', message: 'Akun tidak ditemukan.' };
    }

    const token = await prisma.authToken.findFirst({
      where: { email: account.email, purpose: 'EMAIL_VERIFY', usedAt: null },
      orderBy: { createdAt: 'desc' },
    });

    if (!token || token.expiresAt.getTime() <= now.getTime()) {
      return {
        ok: false,
        status: 400,
        code: 'OTP_EXPIRED_OR_MISSING',
        message: 'Kode verifikasi tidak ditemukan atau sudah kedaluwarsa. Minta kode baru.',
      };
    }

    if (token.attempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Batas percobaan kode terlampaui. Silakan minta kode verifikasi baru.',
      };
    }

    if (!verifyOtpHashMatch(account.email, 'EMAIL_VERIFY', cleanCode, token.codeHash)) {
      const nextAttempts = token.attempts + 1;
      await prisma.authToken.update({
        where: { id: token.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { usedAt: now } : {}),
        },
      });
      return {
        ok: false,
        status: 400,
        code: 'OTP_INVALID',
        message: 'Kode verifikasi tidak sesuai.',
      };
    }

    await prisma.$transaction([
      prisma.authToken.update({
        where: { id: token.id },
        data: { usedAt: now },
      }),
      prisma.userAccount.update({
        where: { id: account.id },
        data: { emailVerifiedAt: now },
      }),
    ]);

    return { ok: true, emailVerifiedAt: nowIso };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Gagal memverifikasi kode email pada database.',
    };
  }
}

export async function requestPasswordResetOtp(input: {
  email: string;
}): Promise<
  | { ok: true; message: string }
  | { ok: false; status: number; code: string; message: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Format alamat email tidak valid.',
    };
  }

  const genericSuccess = {
    ok: true as const,
    message: 'Jika email terdaftar, kode reset kata sandi telah dikirim.',
  };

  let accountExists = false;
  let accountDisplayName: string | null = null;
  if (shouldUseMemoryStore()) {
    const existingAccount = inMemoryAccounts.get(normalizedEmail);
    accountExists = Boolean(existingAccount);
    accountDisplayName = existingAccount?.displayName ?? null;
  } else {
    if (isDbCircuitOpen()) {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Layanan database autentikasi sedang tidak tersedia.',
      };
    }
    try {
      const found = await prisma.userAccount.findUnique({
        where: { email: normalizedEmail },
        select: { id: true, role: true, displayName: true },
      });
      if (found && found.role === 'APPLICANT') {
        accountExists = true;
        accountDisplayName = found.displayName;
      }
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Gagal memproses permintaan reset kata sandi.',
      };
    }
  }

  if (!accountExists) {
    return genericSuccess;
  }

  const otpCode = generateSixDigitOtp();
  const codeHash = hashOtpCode(normalizedEmail, 'PASSWORD_RESET', otpCode);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

  if (shouldUseMemoryStore()) {
    for (const t of inMemoryAuthTokens) {
      if (t.email === normalizedEmail && t.purpose === 'PASSWORD_RESET' && !t.usedAt) {
        t.usedAt = now.toISOString();
      }
    }
    inMemoryAuthTokens.push({
      id: `tok_${crypto.randomUUID().slice(0, 12)}`,
      email: normalizedEmail,
      purpose: 'PASSWORD_RESET',
      codeHash,
      attempts: 0,
      expiresAt: expiresAt.toISOString(),
      usedAt: null,
      createdAt: now.toISOString(),
    });
  } else {
    try {
      await prisma.authToken.updateMany({
        where: { email: normalizedEmail, purpose: 'PASSWORD_RESET', usedAt: null },
        data: { usedAt: now },
      });
      await prisma.authToken.create({
        data: {
          email: normalizedEmail,
          purpose: 'PASSWORD_RESET',
          codeHash,
          expiresAt,
        },
      });
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AUTH_DB_UNAVAILABLE',
        message: 'Gagal membuat kode reset kata sandi.',
      };
    }
  }

  const renderedResetEmail = buildResqmapOtpEmail({
    template: 'PASSWORD_RESET',
    otpCode,
    recipientName: accountDisplayName,
  });

  await sendTransactionalEmail({
    to: normalizedEmail,
    subject: renderedResetEmail.subject,
    text: renderedResetEmail.text,
    html: renderedResetEmail.html,
    purpose: 'PASSWORD_RESET',
    otpCode,
  });

  return genericSuccess;
}

export async function confirmPasswordResetOtp(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<
  | { ok: true; message: string }
  | { ok: false; status: number; code: string; message: string }
> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanCode = input.code.trim();

  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kode reset harus berupa 6 digit angka.',
    };
  }

  if (input.newPassword.length < 8 || input.newPassword.length > 128) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Kata sandi baru harus antara 8 hingga 128 karakter.',
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();

  if (shouldUseMemoryStore()) {
    const account = inMemoryAccounts.get(normalizedEmail);
    const token = [...inMemoryAuthTokens]
      .reverse()
      .find((t) => t.email === normalizedEmail && t.purpose === 'PASSWORD_RESET' && !t.usedAt);
    if (!account || !token || new Date(token.expiresAt).getTime() <= now.getTime()) {
      return {
        ok: false,
        status: 400,
        code: 'RESET_INVALID_OR_EXPIRED',
        message: 'Email atau kode reset tidak valid atau sudah kedaluwarsa.',
      };
    }
    if (token.attempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Batas percobaan kode terlampaui. Silakan minta kode reset baru.',
      };
    }

    if (!verifyOtpHashMatch(normalizedEmail, 'PASSWORD_RESET', cleanCode, token.codeHash)) {
      token.attempts += 1;
      if (token.attempts >= MAX_OTP_ATTEMPTS) {
        token.usedAt = nowIso;
      }
      return {
        ok: false,
        status: 400,
        code: 'RESET_INVALID_OR_EXPIRED',
        message: 'Email atau kode reset tidak valid atau sudah kedaluwarsa.',
      };
    }

    token.usedAt = nowIso;
    account.passwordHash = hashPassword(input.newPassword);
    if (!account.emailVerifiedAt) {
      account.emailVerifiedAt = nowIso;
      account.emailVerified = true;
    }
    return {
      ok: true,
      message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
    };
  }

  if (isDbCircuitOpen()) {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Layanan database autentikasi sedang tidak tersedia.',
    };
  }

  try {
    const account = await prisma.userAccount.findUnique({ where: { email: normalizedEmail } });
    const token = account
      ? await prisma.authToken.findFirst({
          where: { email: normalizedEmail, purpose: 'PASSWORD_RESET', usedAt: null },
          orderBy: { createdAt: 'desc' },
        })
      : null;

    if (
      !account ||
      account.role !== 'APPLICANT' ||
      !token ||
      token.expiresAt.getTime() <= now.getTime()
    ) {
      return {
        ok: false,
        status: 400,
        code: 'RESET_INVALID_OR_EXPIRED',
        message: 'Email atau kode reset tidak valid atau sudah kedaluwarsa.',
      };
    }

    if (token.attempts >= MAX_OTP_ATTEMPTS) {
      return {
        ok: false,
        status: 429,
        code: 'OTP_MAX_ATTEMPTS',
        message: 'Batas percobaan kode terlampaui. Silakan minta kode reset baru.',
      };
    }

    if (!verifyOtpHashMatch(normalizedEmail, 'PASSWORD_RESET', cleanCode, token.codeHash)) {
      const nextAttempts = token.attempts + 1;
      await prisma.authToken.update({
        where: { id: token.id },
        data: {
          attempts: nextAttempts,
          ...(nextAttempts >= MAX_OTP_ATTEMPTS ? { usedAt: now } : {}),
        },
      });
      return {
        ok: false,
        status: 400,
        code: 'RESET_INVALID_OR_EXPIRED',
        message: 'Email atau kode reset tidak valid atau sudah kedaluwarsa.',
      };
    }

    const nextHash = hashPassword(input.newPassword);
    await prisma.$transaction([
      prisma.authToken.update({
        where: { id: token.id },
        data: { usedAt: now },
      }),
      prisma.userAccount.update({
        where: { id: account.id },
        data: {
          passwordHash: nextHash,
          ...(account.emailVerifiedAt ? {} : { emailVerifiedAt: now }),
        },
      }),
    ]);

    return {
      ok: true,
      message: 'Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru Anda.',
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'AUTH_DB_UNAVAILABLE',
      message: 'Gagal memperbarui kata sandi pada database.',
    };
  }
}
