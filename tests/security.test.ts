import { describe, it, expect, beforeEach } from 'vitest';
import {
  ALLOWED_UPSTREAM_HOSTS,
  assertSafeUpstreamUrl,
  isSafePublicHttpUrl,
  sanitizeCsvCell,
  buildContentSecurityPolicy,
  evaluateApiRequestSecurity,
  resetRateLimitStore,
} from '@/lib/security';
import { signServiceToken, verifyServiceToken } from '@/lib/service-auth';

describe('Security Controls — SSRF & URL Validation', () => {
  it('allows verified HTTPS official upstream URLs', () => {
    expect(ALLOWED_UPSTREAM_HOSTS.has('data.bmkg.go.id')).toBe(true);
    const parsed = assertSafeUpstreamUrl('https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json');
    expect(parsed.hostname).toBe('data.bmkg.go.id');
  });

  it('rejects non-HTTPS, credentials, local/private IPs, and non-allowlisted domains', () => {
    expect(() => assertSafeUpstreamUrl('http://data.bmkg.go.id/feed.json')).toThrow();
    expect(() => assertSafeUpstreamUrl('https://user:pass@data.bmkg.go.id/feed.json')).toThrow();
    expect(() => assertSafeUpstreamUrl('https://localhost:3000/api/secret')).toThrow();
    expect(() => assertSafeUpstreamUrl('https://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => assertSafeUpstreamUrl('https://evil.example.com/payload.json')).toThrow();
  });

  it('validates safe public HTTP(S) URLs and rejects javascript:/control chars', () => {
    expect(isSafePublicHttpUrl('https://www.bmkg.go.id/alerts/nowcast/id')).toBe(true);
    expect(isSafePublicHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafePublicHttpUrl('https://user:pass@example.com')).toBe(false);
    expect(isSafePublicHttpUrl('https://example.com/\n')).toBe(false);
  });
});

describe('Security Controls — CSV Formula Injection Defense', () => {
  it('prefixes dangerous formula starters while preserving signed numbers and coordinates', () => {
    expect(sanitizeCsvCell('=CMD("calc")')).toBe('"\'=CMD(""calc"")"');
    expect(sanitizeCsvCell('@SUM(1+1)')).toBe("'@SUM(1+1)");
    expect(sanitizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvCell('-cmd|calc')).toBe("'-cmd|calc");
    expect(sanitizeCsvCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeCsvCell('-7.2134')).toBe('-7.2134');
    expect(sanitizeCsvCell('+14%')).toBe('+14%');
    expect(sanitizeCsvCell('Papua Selatan')).toBe('Papua Selatan');
  });
});

describe('Security Controls — Content-Security-Policy', () => {
  it('builds strict CSP without unsafe-eval in production and locks down frames/objects', () => {
    const prodCsp = buildContentSecurityPolicy({ isDev: false });
    expect(prodCsp).not.toContain("'unsafe-eval'");
    expect(prodCsp).toContain("frame-ancestors 'none'");
    expect(prodCsp).toContain("object-src 'none'");
    expect(prodCsp).toContain('https://gis.bnpb.go.id');
    expect(prodCsp).toContain('https://tilecache.rainviewer.com');

    const devCsp = buildContentSecurityPolicy({ isDev: true });
    expect(devCsp).toContain("'unsafe-eval'");
  });
});

describe('Security Controls — Layered API Risk Evaluation & Rate Limiter', () => {
  beforeEach(() => {
    resetRateLimitStore();
  });

  it('allows normal GET API calls and emits WARN near quota before RESTRICT 429', () => {
    const base = {
      pathname: '/api/map/incidents',
      search: '?refresh=1',
      method: 'GET',
      ip: '203.0.113.10',
      userAgent: 'Mozilla/5.0 Test',
      nowMs: 1_700_000_000_000,
    };

    for (let i = 1; i <= 4; i++) {
      const dec = evaluateApiRequestSecurity(base);
      expect(dec.action).toBe('ALLOW');
      expect(dec.status).toBe(200);
    }

    const warn1 = evaluateApiRequestSecurity(base);
    expect(warn1.action).toBe('WARN');
    expect(warn1.remaining).toBe(1);

    const warn2 = evaluateApiRequestSecurity(base);
    expect(warn2.action).toBe('WARN');
    expect(warn2.remaining).toBe(0);

    const blocked = evaluateApiRequestSecurity(base);
    expect(blocked.action).toBe('RESTRICT');
    expect(blocked.status).toBe(429);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it('rejects non-read-only HTTP methods with 405 and probes/scanners with 403', () => {
    const postRes = evaluateApiRequestSecurity({
      pathname: '/api/trends',
      search: '',
      method: 'POST',
      ip: '203.0.113.20',
      userAgent: 'Mozilla/5.0',
    });
    expect(postRes.action).toBe('RESTRICT');
    expect(postRes.status).toBe(405);

    const xssRes = evaluateApiRequestSecurity({
      pathname: '/api/trends',
      search: '?category=%3Cscript%3Ealert(1)%3C/script%3E',
      method: 'GET',
      ip: '203.0.113.21',
      userAgent: 'Mozilla/5.0',
    });
    expect(xssRes.action).toBe('RESTRICT');
    expect(xssRes.status).toBe(403);

    const scannerRes = evaluateApiRequestSecurity({
      pathname: '/api/map/incidents',
      search: '',
      method: 'GET',
      ip: '203.0.113.22',
      userAgent: 'sqlmap/1.7',
    });
    expect(scannerRes.action).toBe('RESTRICT');
    expect(scannerRes.status).toBe(403);
  });
});

describe('Security Controls — Zero-Trust Service Auth HMAC', () => {
  const secret = 'test-zero-trust-secret-key-2026';

  it('verifies valid scoped tokens and rejects tampered, expired, or wrong-scope tokens', () => {
    const now = 1_796_000_000_000;
    const token = signServiceToken(
      { sub: 'adk-agent', scope: 'mcp:disaster-read', ttlSec: 60, nowMs: now },
      secret
    );

    const ok = verifyServiceToken(token, 'mcp:disaster-read', secret, now + 10_000);
    expect(ok).toEqual({ valid: true, subject: 'adk-agent' });

    const wrongScope = verifyServiceToken(token, 'mcp:admin', secret, now + 10_000);
    expect(wrongScope.valid).toBe(false);
    expect(wrongScope.reason).toBe('SCOPE_MISMATCH');

    const expired = verifyServiceToken(token, 'mcp:disaster-read', secret, now + 120_000);
    expect(expired.valid).toBe(false);
    expect(expired.reason).toBe('TOKEN_EXPIRED');

    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifyServiceToken(tampered, 'mcp:disaster-read', secret, now + 10_000).valid).toBe(false);
  });
});
