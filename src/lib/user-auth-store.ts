import crypto from 'crypto';
import { deriveServerSaltedUserId } from '@/lib/donation-auth';
import { isDbCircuitOpen, prisma } from '@/lib/prisma';

export interface PublicUserAccount {
  id: string;
  email: string;
  displayName: string;
  role: 'APPLICANT';
}

interface StoredUserAccount extends PublicUserAccount {
  passwordHash: string;
  createdAt: string;
}

const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;
const SCRYPT_KEYLEN = 64;

let memoryTestMode = false;
const inMemoryAccounts = new Map<string, StoredUserAccount>();

export function resetUserAuthStoreForTests(): void {
  memoryTestMode = true;
  inMemoryAccounts.clear();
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
