import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { POST as sessionPost, GET as sessionGet } from '@/app/api/auth/session/route';
import { POST as verifyEmailPost } from '@/app/api/auth/verify-email/route';
import { POST as passwordResetPost } from '@/app/api/auth/password-reset/route';
import { GET as reportsGet } from '@/app/api/community/reports/route';
import {
  getTestEmailsForTests,
  resetTestEmailsForTests,
} from '@/lib/email-delivery';
import { buildResqmapOtpEmail } from '@/lib/email-templates';
import { resetUserAuthStoreForTests } from '@/lib/user-auth-store';
import {
  resetCommunityStoreForTests,
  submitCommunityReport,
  moderateCommunityReport,
} from '@/lib/community-store';
import { getActiveObjectStorageProvider } from '@/lib/object-storage';
import {
  checkDistributedRateLimit,
  isUpstashRateLimitConfigured,
} from '@/lib/distributed-rate-limit';
import {
  evaluateApiRequestSecurity,
  getApiRateLimitBucket,
  resetRateLimitStore,
} from '@/lib/security';

function extractCookiePair(setCookieHeader: string | null): string {
  const firstSegment = (setCookieHeader ?? '').split(';')[0] ?? '';
  expect(firstSegment).toContain('resqmap_session=');
  return firstSegment;
}

describe('Scalability, Auth Lifecycle & Distributed Rate Limiting', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    resetUserAuthStoreForTests();
    resetTestEmailsForTests();
    resetCommunityStoreForTests();
    resetRateLimitStore();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env = { ...origEnv };
  });

  it('completes full email verification OTP flow with attempt limit and single-use invalidation', async () => {
    const regRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register',
          displayName: 'Dewi Pelapor',
          email: 'dewi@contoh.id',
          password: 'PasswordRahasia123',
          role: 'APPLICANT',
        }),
      })
    );
    expect(regRes.status).toBe(200);
    const cookie = extractCookiePair(regRes.headers.get('set-cookie'));

    const initialSession = await sessionGet(
      new Request('http://localhost/api/auth/session', {
        headers: { Cookie: cookie },
      })
    );
    const initialBody = (await initialSession.json()) as {
      authenticated: boolean;
      user: { emailVerified?: boolean };
    };
    expect(initialBody.authenticated).toBe(true);
    expect(initialBody.user.emailVerified).toBe(false);

    const reqOtpRes = await verifyEmailPost(
      new Request('http://localhost/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ action: 'request' }),
      })
    );
    expect(reqOtpRes.status).toBe(200);
    const reqOtpBodyText = await reqOtpRes.text();
    const sent = getTestEmailsForTests();
    expect(sent).toHaveLength(1);
    expect(sent[0].purpose).toBe('EMAIL_VERIFY');
    // Ensure raw OTP is never returned in API HTTP payload
    expect(reqOtpBodyText).not.toContain(sent[0].otpCode);

    // 5 failed attempts exhaust token
    for (let i = 0; i < 5; i++) {
      const wrongRes = await verifyEmailPost(
        new Request('http://localhost/api/auth/verify-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookie },
          body: JSON.stringify({ action: 'confirm', code: '000000' }),
        })
      );
      expect(wrongRes.status).toBe(400);
    }

    // Attempting the real OTP after 5 wrong guesses must be locked out / rejected
    const lockedOutRes = await verifyEmailPost(
      new Request('http://localhost/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ action: 'confirm', code: sent[0].otpCode }),
      })
    );
    expect([400, 429]).toContain(lockedOutRes.status);

    // Request fresh OTP and confirm successfully
    const reqOtp2Res = await verifyEmailPost(
      new Request('http://localhost/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ action: 'request' }),
      })
    );
    expect(reqOtp2Res.status).toBe(200);
    const sent2 = getTestEmailsForTests();
    expect(sent2).toHaveLength(2);

    const confirmRes = await verifyEmailPost(
      new Request('http://localhost/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ action: 'confirm', code: sent2[1].otpCode }),
      })
    );
    expect(confirmRes.status).toBe(200);

    // Reuse must fail
    const reuseRes = await verifyEmailPost(
      new Request('http://localhost/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: JSON.stringify({ action: 'confirm', code: sent2[1].otpCode }),
      })
    );
    expect(reuseRes.status).toBe(400);

    const verifiedSession = await sessionGet(
      new Request('http://localhost/api/auth/session', {
        headers: { Cookie: cookie },
      })
    );
    const verifiedBody = (await verifiedSession.json()) as {
      user: { emailVerified?: boolean };
    };
    expect(verifiedBody.user.emailVerified).toBe(true);
  });

  it('prevents account enumeration on password reset request and updates password on valid OTP', async () => {
    await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register',
          displayName: 'Raka Relawan',
          email: 'raka@contoh.id',
          password: 'OldPassword123!',
          role: 'APPLICANT',
        }),
      })
    );

    // Unknown email returns generic 200 without sending email
    const unknownRes = await passwordResetPost(
      new Request('http://localhost/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request', email: 'tidakada@contoh.id' }),
      })
    );
    expect(unknownRes.status).toBe(200);
    expect(getTestEmailsForTests()).toHaveLength(0);

    // Registered email sends reset OTP with identical HTTP shape
    const knownRes = await passwordResetPost(
      new Request('http://localhost/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'request', email: 'raka@contoh.id' }),
      })
    );
    expect(knownRes.status).toBe(200);
    expect(await knownRes.json()).toEqual(await unknownRes.json());

    const sent = getTestEmailsForTests();
    expect(sent).toHaveLength(1);
    expect(sent[0].purpose).toBe('PASSWORD_RESET');

    const confirmRes = await passwordResetPost(
      new Request('http://localhost/api/auth/password-reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'confirm',
          email: 'raka@contoh.id',
          code: sent[0].otpCode,
          newPassword: 'NewStrongPassword456!',
        }),
      })
    );
    expect(confirmRes.status).toBe(200);

    // Old password rejected, new password succeeds
    const oldLoginRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          email: 'raka@contoh.id',
          password: 'OldPassword123!',
          role: 'APPLICANT',
        }),
      })
    );
    expect(oldLoginRes.status).toBe(401);

    const newLoginRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          email: 'raka@contoh.id',
          password: 'NewStrongPassword456!',
          role: 'APPLICANT',
        }),
      })
    );
    expect(newLoginRes.status).toBe(200);
  });

  it('requires valid 6-digit email OTP before creating account in OTP-gated registration flow', async () => {
    const reqOtpRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register_request_otp',
          displayName: 'Budi Relawan',
          email: 'budi.otp@contoh.id',
          password: 'StrongPassword123!',
          role: 'APPLICANT',
        }),
      })
    );
    expect(reqOtpRes.status).toBe(200);
    const reqOtpBody = await reqOtpRes.json();
    expect(reqOtpBody.otpSent).toBe(true);
    expect(reqOtpRes.headers.get('set-cookie')).toBeNull();

    // Account does NOT exist yet before confirming OTP
    const preConfirmLogin = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          email: 'budi.otp@contoh.id',
          password: 'StrongPassword123!',
          role: 'APPLICANT',
        }),
      })
    );
    expect(preConfirmLogin.status).toBe(401);

    const emails = getTestEmailsForTests();
    expect(emails).toHaveLength(1);
    expect(emails[0].subject).toBe('[ResQMap] Kode Verifikasi Pendaftaran Akun');
    expect(emails[0].html).toBeTruthy();
    expect(emails[0].html).toContain(emails[0].otpCode);
    expect(emails[0].html).toContain('ResQMap');
    expect(emails[0].html).toContain('Budi Relawan');

    // Wrong OTP is rejected and still does not create account
    const badConfirmRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register_confirm_otp',
          displayName: 'Budi Relawan',
          email: 'budi.otp@contoh.id',
          password: 'StrongPassword123!',
          otpCode: emails[0].otpCode === '000000' ? '111111' : '000000',
          role: 'APPLICANT',
        }),
      })
    );
    expect(badConfirmRes.status).toBe(400);

    // Valid OTP creates verified account and sets signed session cookie
    const goodConfirmRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register_confirm_otp',
          displayName: 'Budi Relawan',
          email: 'budi.otp@contoh.id',
          password: 'StrongPassword123!',
          otpCode: emails[0].otpCode,
          role: 'APPLICANT',
        }),
      })
    );
    expect(goodConfirmRes.status).toBe(200);
    const goodBody = await goodConfirmRes.json();
    expect(goodBody.authenticated).toBe(true);
    expect(goodBody.user.emailVerified).toBe(true);
    expect(goodConfirmRes.headers.get('set-cookie')).toContain('resqmap_session=');
  });

  it('falls back safely when Upstash is unconfigured and enforces pipeline quotas when configured', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    expect(isUpstashRateLimitConfigured()).toBe(false);

    const unconfigured = await checkDistributedRateLimit({
      key: '1.2.3.4:auth_password_reset',
      limit: 5,
      windowMs: 60_000,
    });
    expect(unconfigured).toEqual({ usedRedis: false, backend: 'memory-fallback' });

    process.env.UPSTASH_REDIS_REST_URL = 'https://mock-redis.upstash.io';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test_upstash_token';
    expect(isUpstashRateLimitConfigured()).toBe(true);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 6 }, { result: 45000 }]), { status: 200 })
      );

    const exceeded = await checkDistributedRateLimit({
      key: '1.2.3.4:auth_password_reset',
      limit: 5,
      windowMs: 60_000,
      nowMs: 1_700_000_000_000,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(exceeded.usedRedis).toBe(true);
    if (exceeded.usedRedis) {
      expect(exceeded.allowed).toBe(false);
      expect(exceeded.remaining).toBe(0);
      expect(exceeded.count).toBe(6);
    }

    expect(getApiRateLimitBucket('/api/auth/password-reset', '')).toEqual({
      bucket: 'auth_password_reset',
      limit: 5,
    });
    expect(getApiRateLimitBucket('/api/auth/verify-email', '')).toEqual({
      bucket: 'auth_verify_email',
      limit: 8,
    });

    const secDecision = evaluateApiRequestSecurity({
      pathname: '/api/auth/password-reset',
      search: '',
      method: 'POST',
      ip: '127.0.0.1',
      userAgent: 'Vitest/1.0',
    });
    expect(secDecision.action).toBe('ALLOW');
    expect(secDecision.limit).toBe(5);
  });

  it('selects active object storage provider from env and returns paginated reports & campaigns', async () => {
    delete process.env.OBJECT_STORAGE_ENDPOINT;
    delete process.env.OBJECT_STORAGE_BUCKET;
    delete process.env.OBJECT_STORAGE_ACCESS_KEY_ID;
    delete process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY;
    delete process.env.BLOB_READ_WRITE_TOKEN;
    expect(getActiveObjectStorageProvider()).toBe('neon-bytea');

    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test';
    expect(getActiveObjectStorageProvider()).toBe('vercel-blob');

    process.env.OBJECT_STORAGE_ENDPOINT = 'https://account.r2.cloudflarestorage.com';
    process.env.OBJECT_STORAGE_BUCKET = 'nusantara-private';
    process.env.OBJECT_STORAGE_ACCESS_KEY_ID = 'r2_key';
    process.env.OBJECT_STORAGE_SECRET_ACCESS_KEY = 'r2_secret';
    expect(getActiveObjectStorageProvider()).toBe('r2-s3');

    for (let i = 1; i <= 3; i++) {
      const submitted = submitCommunityReport({
        submitterUserId: 'usr_pag_test',
        submitterRole: 'APPLICANT',
        category: 'ROAD_ACCESS',
        title: `Akses Jalan Putus Ruas ${i} Terdampak Longsor`,
        description: `Terjadi penutupan badan jalan akibat material tanah di segmen ke-${i} sehingga kendaraan dialihkan.`,
        provinceCode: '32',
        provinceName: 'Jawa Barat',
        regencyName: 'Kabupaten Cianjur',
        honestyConfirmed: true,
      });
      expect(submitted.ok).toBe(true);
      if (submitted.ok) {
        const moderated = moderateCommunityReport({
          reportId: submitted.report.id,
          moderatorId: 'mod_test',
          moderatorRole: 'MODERATOR',
          nextStatus: 'APPROVED',
          verificationLabel: 'CONFIRMED',
          reason: 'Disetujui untuk uji paginasi.',
          verificationSummary: 'Terverifikasi oleh tim moderasi.',
        });
        expect(moderated.ok).toBe(true);
      }
    }

    const repPage2 = await reportsGet(
      new Request('http://localhost/api/community/reports?page=2&limit=2')
    );
    expect(repPage2.status).toBe(200);
    const repData = (await repPage2.json()) as {
      reports: Array<{ id: string }>;
      pagination: { page: number; limit: number; totalCount: number; totalPages: number; hasMore: boolean };
    };
    expect(repData.reports).toHaveLength(1);
    expect(repData.pagination).toEqual({
      page: 2,
      limit: 2,
      totalCount: 3,
      totalPages: 2,
      hasMore: false,
    });
  });

  it('renders branded HTML and plain-text ResQMap OTP emails with escaped recipient names', () => {
    const registerEmail = buildResqmapOtpEmail({
      template: 'REGISTER_VERIFY',
      otpCode: '695345',
      recipientName: '<b>Budi</b> & <script>alert(1)</script>',
    });
    expect(registerEmail.subject).toBe('[ResQMap] Kode Verifikasi Pendaftaran Akun');
    expect(registerEmail.text).toContain('695345');
    expect(registerEmail.html).toContain('695345');
    expect(registerEmail.html).toContain('&lt;b&gt;Budi&lt;/b&gt; &amp; &lt;script&gt;alert(1)&lt;/script&gt;');
    expect(registerEmail.html).not.toContain('<script>');

    const verifyEmail = buildResqmapOtpEmail({
      template: 'ACCOUNT_EMAIL_VERIFY',
      otpCode: '112233',
      recipientName: 'Siti',
    });
    expect(verifyEmail.subject).toBe('[ResQMap] Kode Verifikasi Email Akun');
    expect(verifyEmail.html).toContain('112233');

    const resetEmail = buildResqmapOtpEmail({
      template: 'PASSWORD_RESET',
      otpCode: '998877',
    });
    expect(resetEmail.subject).toBe('[ResQMap] Kode Reset Kata Sandi Akun');
    expect(resetEmail.html).toContain('998877');
    expect(resetEmail.text).toContain('Halo,');
  });
});
