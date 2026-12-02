import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { sanitizeNextPath } from '@/lib/auth-redirect';
import { resetUserAuthStoreForTests } from '@/lib/user-auth-store';
import { GET, POST, DELETE } from '@/app/api/auth/session/route';

function extractCookiePair(setCookieHeader: string | null): string {
  expect(setCookieHeader).toBeTruthy();
  const firstSegment = (setCookieHeader ?? '').split(';')[0] ?? '';
  expect(firstSegment).toContain('bismillah_session=');
  return firstSegment;
}

describe('Auth Redirect & Session Role Separation', () => {
  const prevAdminKey = process.env.MODERATION_ADMIN_KEY;
  const prevReviewerKey = process.env.MODERATION_REVIEWER_KEY;

  beforeEach(() => {
    resetUserAuthStoreForTests();
    process.env.MODERATION_ADMIN_KEY = 'admin_test_key_12345';
    process.env.MODERATION_REVIEWER_KEY = 'reviewer_test_key_12345';
  });

  afterEach(() => {
    if (prevAdminKey === undefined) delete process.env.MODERATION_ADMIN_KEY;
    else process.env.MODERATION_ADMIN_KEY = prevAdminKey;

    if (prevReviewerKey === undefined) delete process.env.MODERATION_REVIEWER_KEY;
    else process.env.MODERATION_REVIEWER_KEY = prevReviewerKey;
  });

  it('sanitizeNextPath permits safe relative paths and rejects open redirects', () => {
    expect(sanitizeNextPath('/community/create')).toBe('/community/create');
    expect(sanitizeNextPath('/bantuan/ajukan-kampanye?step=1')).toBe('/bantuan/ajukan-kampanye?step=1');
    expect(sanitizeNextPath(null)).toBe('/akun');
    expect(sanitizeNextPath('')).toBe('/akun');
    expect(sanitizeNextPath('https://evil.example.com/phish')).toBe('/akun');
    expect(sanitizeNextPath('//evil.example.com')).toBe('/akun');
    expect(sanitizeNextPath('/\\evil.example.com')).toBe('/akun');
    expect(sanitizeNextPath('/login')).toBe('/akun');
    expect(sanitizeNextPath('/login?next=/moderasi')).toBe('/akun');
  });

  it('GET without cookie returns unauthenticated guest state', async () => {
    const res = await GET(new Request('http://localhost/api/auth/session'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ authenticated: false, user: null });
  });

  it('APPLICANT requires scrypt-backed registration & password verification, rejects passwordless login and duplicate emails', async () => {
    const passwordlessRes = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Budi Relawan',
          role: 'APPLICANT',
          email: 'budi@contoh.id',
        }),
      })
    );
    expect(passwordlessRes.status).toBe(400);

    const registerRes = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register',
          displayName: 'Budi Relawan',
          role: 'APPLICANT',
          email: 'budi@contoh.id',
          password: 'PasswordKuat123!',
        }),
      })
    );
    expect(registerRes.status).toBe(200);
    const regBody = await registerRes.json();
    expect(regBody.authenticated).toBe(true);
    expect(regBody.user.role).toBe('APPLICANT');
    expect(regBody.user.displayName).toBe('Budi Relawan');

    const dupRes = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'register',
          displayName: 'Budi Duplikat',
          role: 'APPLICANT',
          email: 'budi@contoh.id',
          password: 'PasswordKuat123!',
        }),
      })
    );
    expect(dupRes.status).toBe(409);

    const wrongPassRes = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          role: 'APPLICANT',
          email: 'budi@contoh.id',
          password: 'SalahPassword999!',
        }),
      })
    );
    expect(wrongPassRes.status).toBe(401);

    const loginRes = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'login',
          role: 'APPLICANT',
          email: 'budi@contoh.id',
          password: 'PasswordKuat123!',
        }),
      })
    );
    expect(loginRes.status).toBe(200);
    const loginBody = await loginRes.json();
    expect(loginBody.authenticated).toBe(true);
    expect(loginBody.user.userId).toBe(regBody.user.userId);

    const cookiePair = extractCookiePair(loginRes.headers.get('set-cookie'));

    const sessionRes = await GET(
      new Request('http://localhost/api/auth/session', {
        headers: { cookie: cookiePair },
      })
    );
    expect(sessionRes.status).toBe(200);
    const sessionBody = await sessionRes.json();
    expect(sessionBody.authenticated).toBe(true);
    expect(sessionBody.user.role).toBe('APPLICANT');
    expect(sessionBody.user.userId).toBe(loginBody.user.userId);

    const logoutRes = await DELETE();
    expect(logoutRes.status).toBe(200);
    const logoutBody = await logoutRes.json();
    expect(logoutBody).toEqual({ authenticated: false, user: null });
    expect(logoutRes.headers.get('set-cookie')).toContain('Max-Age=0');
  });

  it('rejects MODERATOR and ADMIN sign-in without valid access key, accepts with matching key', async () => {
    const modNoKey = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Moderator Uji',
          role: 'MODERATOR',
        }),
      })
    );
    expect(modNoKey.status).toBe(401);

    const adminWrongKey = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Admin Uji',
          role: 'ADMIN',
          accessKey: 'salah-banget',
        }),
      })
    );
    expect(adminWrongKey.status).toBe(401);

    const modValid = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Moderator Resmi',
          role: 'MODERATOR',
          accessKey: 'reviewer_test_key_12345',
        }),
      })
    );
    expect(modValid.status).toBe(200);
    const modBody = await modValid.json();
    expect(modBody.authenticated).toBe(true);
    expect(modBody.user.role).toBe('MODERATOR');

    const adminValid = await POST(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Admin Resmi',
          role: 'ADMIN',
          accessKey: 'admin_test_key_12345',
        }),
      })
    );
    expect(adminValid.status).toBe(200);
    const adminBody = await adminValid.json();
    expect(adminBody.authenticated).toBe(true);
    expect(adminBody.user.role).toBe('ADMIN');
  });
});
