import crypto from 'crypto';

export interface ServiceTokenPayload {
  sub: string;
  scope: string;
  iat: number;
  exp: number;
}

export interface ServiceTokenVerification {
  valid: boolean;
  subject?: string;
  reason?: string;
}

const MIN_SECRET_LENGTH = 16;

/* ---------- MCP service secret ---------- */

let _cachedProcessSecret: string | null = null;

/**
 * Returns true if MCP_SERVICE_SECRET is explicitly set in environment variables (≥16 chars).
 * Required in multi-instance/serverless deployments (e.g. Vercel) so /api/agent and /api/mcp/*
 * share the same HMAC verification secret.
 */
export function isMcpSecretExplicitlyConfigured(): boolean {
  const envSecret = process.env.MCP_SERVICE_SECRET;
  return Boolean(envSecret && envSecret.length >= MIN_SECRET_LENGTH);
}

/**
 * Returns the MCP inter-service secret.
 * Uses MCP_SERVICE_SECRET env var if set (≥16 chars), otherwise generates
 * a per-process random 32-byte hex string cached for the lifetime of the process.
 */
export function getMcpServiceSecret(): string {
  const envSecret = process.env.MCP_SERVICE_SECRET;
  if (envSecret && envSecret.length >= MIN_SECRET_LENGTH) {
    return envSecret;
  }
  if (!_cachedProcessSecret) {
    _cachedProcessSecret = crypto.randomBytes(32).toString('hex');
  }
  return _cachedProcessSecret;
}

/**
 * Verifies a Bearer token from the Authorization header against the MCP service secret.
 */
export function verifyBearerServiceRequest(
  authHeader: string | null | undefined,
  expectedScope: string
): ServiceTokenVerification {
  const secret = getMcpServiceSecret();
  if (!authHeader || typeof authHeader !== 'string') {
    return { valid: false, reason: 'AUTH_HEADER_MISSING' };
  }
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match || !match[1]) {
    return { valid: false, reason: 'MALFORMED_AUTH_HEADER' };
  }
  return verifyServiceToken(match[1], expectedScope, secret);
}

function signRaw(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function signServiceToken(
  input: { sub: string; scope: string; ttlSec?: number; nowMs?: number },
  secret: string
): string {
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error('Secret token layanan tidak memadai (minimal 16 karakter).');
  }
  const iat = Math.floor((input.nowMs ?? Date.now()) / 1000);
  const ttl = Math.max(10, Math.floor(input.ttlSec ?? 300));
  const payload: ServiceTokenPayload = {
    sub: input.sub,
    scope: input.scope,
    iat,
    exp: iat + ttl,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const signature = signRaw(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export function verifyServiceToken(
  token: string,
  expectedScope: string,
  secret: string,
  nowMs?: number
): ServiceTokenVerification {
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    return { valid: false, reason: 'SECRET_MISSING' };
  }
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'TOKEN_MISSING' };
  }
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: 'MALFORMED_TOKEN' };
  }

  const [encodedPayload, receivedSig] = parts;
  const expectedSig = signRaw(encodedPayload, secret);
  const receivedBuf = Buffer.from(receivedSig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');

  if (
    receivedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(receivedBuf, expectedBuf)
  ) {
    return { valid: false, reason: 'INVALID_SIGNATURE' };
  }

  let parsed: ServiceTokenPayload;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf-8')) as ServiceTokenPayload;
  } catch {
    return { valid: false, reason: 'INVALID_PAYLOAD' };
  }

  if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.scope !== 'string' || typeof parsed.exp !== 'number') {
    return { valid: false, reason: 'INCOMPLETE_CLAIMS' };
  }

  const nowSec = Math.floor((nowMs ?? Date.now()) / 1000);
  if (parsed.exp <= nowSec) {
    return { valid: false, reason: 'TOKEN_EXPIRED' };
  }

  if (parsed.scope !== expectedScope) {
    return { valid: false, reason: 'SCOPE_MISMATCH' };
  }

  return { valid: true, subject: parsed.sub };
}
