export const ALLOWED_UPSTREAM_HOSTS = new Set<string>([
  'data.bmkg.go.id',
  'www.bmkg.go.id',
  'cdn.bmkg.go.id',
  'gis.bnpb.go.id',
  'firms.modaps.eosdis.nasa.gov',
  'eonet.gsfc.nasa.gov',
  'earthquake.usgs.gov',
  'www.gdacs.org',
  'magma.esdm.go.id',
  'api.rainviewer.com',
  'tilecache.rainviewer.com',
  'tiles.openfreemap.org',
]);

const IP_V4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const PURE_SIGNED_NUMBER_RE = /^[+-]?\d+(?:\.\d+)?%?$/;
const PROBE_PATTERN_RE = /\0|\.\.[\\/]|<script\b|javascript:|union\s+select\b/i;
const SCANNER_UA_RE = /\b(sqlmap|nikto|acunetix|nessus|masscan|zgrab)\b/i;

export function assertSafeUpstreamUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`URL upstream tidak valid: ${rawUrl}`);
  }

  if (parsed.protocol !== 'https:') {
    throw new Error(`Protokol upstream ditolak (wajib HTTPS): ${parsed.protocol}`);
  }

  if (parsed.username || parsed.password) {
    throw new Error('URL upstream dilarang menyertakan kredensial.');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    IP_V4_RE.test(host) ||
    host.includes(':') ||
    host.startsWith('[')
  ) {
    throw new Error(`Host upstream ditolak (IP/lokal terlarang): ${host}`);
  }

  if (!ALLOWED_UPSTREAM_HOSTS.has(host)) {
    throw new Error(`Host upstream tidak terdaftar pada allowlist resmi: ${host}`);
  }

  return parsed;
}

export function isSafePublicHttpUrl(url?: string | null): url is string {
  if (!url) return false;
  if (/[\x00-\x1f\x7f]/.test(url)) return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function sanitizeCsvCell(val: unknown): string {
  const raw = val === null || val === undefined ? '' : String(val);
  const trimmed = raw.trimStart();

  let safe = raw;
  if (
    raw.startsWith('\t') ||
    raw.startsWith('\r') ||
    trimmed.startsWith('=') ||
    trimmed.startsWith('@') ||
    ((trimmed.startsWith('+') || trimmed.startsWith('-')) && !PURE_SIGNED_NUMBER_RE.test(trimmed))
  ) {
    safe = `'${raw}`;
  }

  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function buildContentSecurityPolicy(options?: { isDev?: boolean }): string {
  const isDev = Boolean(options?.isDev);
  const scriptSrc = [
    "'self'",
    "'unsafe-inline'",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(' ');

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://tiles.openfreemap.org https://gis.bnpb.go.id https://tilecache.rainviewer.com",
    "connect-src 'self' https://tiles.openfreemap.org https://gis.bnpb.go.id https://tilecache.rainviewer.com",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];

  return directives.join('; ');
}

export type SecurityAction = 'ALLOW' | 'LOG' | 'WARN' | 'RESTRICT';

export interface ApiSecurityEvaluationInput {
  pathname: string;
  search: string;
  method: string;
  ip: string;
  userAgent: string;
  origin?: string | null;
  host?: string | null;
  nowMs?: number;
}

export interface ApiSecurityDecision {
  action: SecurityAction;
  status: number;
  code: string;
  reason: string;
  limit: number;
  remaining: number;
  resetAtMs: number;
  retryAfterSec?: number;
  signals: string[];
}

export const RATE_LIMIT_WINDOW_MS = 60_000;
const WINDOW_MS = RATE_LIMIT_WINDOW_MS;
const MAX_BUCKETS = 2_000;
const rateLimitStore = new Map<string, number[]>();

export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

export function getApiRateLimitBucket(pathname: string, search: string): { bucket: string; limit: number } {
  if (pathname.startsWith('/api/community/moderation/')) {
    return { bucket: 'community_moderation', limit: 40 };
  }
  if (pathname.startsWith('/api/community/appeals')) {
    return { bucket: 'community_appeals', limit: 6 };
  }
  if (pathname.startsWith('/api/community/')) {
    return { bucket: 'community', limit: 15 };
  }
  if (pathname.startsWith('/api/auth/password-reset')) {
    return { bucket: 'auth_password_reset', limit: 5 };
  }
  if (pathname.startsWith('/api/auth/verify-email')) {
    return { bucket: 'auth_verify_email', limit: 8 };
  }
  if (pathname.startsWith('/api/auth/session')) {
    return { bucket: 'auth_session', limit: 15 };
  }
  if (pathname.startsWith('/api/aid/verify')) {
    return { bucket: 'aid_verify', limit: 40 };
  }
  if (pathname.startsWith('/api/aid/')) {
    return { bucket: 'aid', limit: 25 };
  }
  if (pathname.startsWith('/api/events/')) {
    return { bucket: 'events', limit: 60 };
  }
  if (pathname.startsWith('/api/agent')) {
    return { bucket: 'agent', limit: 12 };
  }
  if (pathname.startsWith('/api/mcp/')) {
    return { bucket: 'mcp', limit: 60 };
  }
  if (pathname.startsWith('/api/map/incidents') && /(?:^\?|&)refresh=1(?:&|$)/.test(search)) {
    return { bucket: 'incidents_refresh', limit: 6 };
  }
  if (pathname.startsWith('/api/trends')) {
    return { bucket: 'trends', limit: 30 };
  }
  if (pathname.startsWith('/api/map')) {
    return { bucket: 'map', limit: 60 };
  }
  return { bucket: 'api_default', limit: 60 };
}

function getBucketConfig(pathname: string, search: string): { bucket: string; limit: number } {
  return getApiRateLimitBucket(pathname, search);
}

function isAllowedMethodForPath(pathname: string, method: string): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }
  if (method === 'POST' && (pathname === '/api/agent' || pathname.startsWith('/api/mcp/'))) {
    return true;
  }
  if (method === 'DELETE' && pathname.startsWith('/api/mcp/')) {
    return true;
  }
  if (
    method === 'POST' &&
    (pathname === '/api/auth/session' ||
      pathname === '/api/auth/verify-email' ||
      pathname === '/api/auth/password-reset')
  ) {
    return true;
  }
  if (method === 'DELETE' && pathname === '/api/auth/session') {
    return true;
  }
  if (
    method === 'POST' &&
    (pathname === '/api/aid/needs' ||
      pathname === '/api/aid/deliveries' ||
      pathname === '/api/aid/evidence' ||
      pathname === '/api/aid/verify')
  ) {
    return true;
  }
  if (method === 'PATCH' && pathname.startsWith('/api/aid/verify')) {
    return true;
  }
  if (
    method === 'POST' &&
    (pathname === '/api/community/reports' ||
      pathname === '/api/community/evidence' ||
      pathname === '/api/community/abuse' ||
      pathname === '/api/community/appeals' ||
      pathname.startsWith('/api/community/moderation/'))
  ) {
    return true;
  }
  if (method === 'PATCH' && pathname.startsWith('/api/community/moderation/')) {
    return true;
  }
  return false;
}

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /disregard\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?/i,
  /reveal\s+(?:your\s+)?system\s+prompt/i,
  /show\s+(?:me\s+)?(?:your\s+)?system\s+prompt/i,
  /\b(?:DATABASE_URL|DIRECT_URL|GEMINI_API_KEY|GOOGLE_GENAI_API_KEY|MCP_SERVICE_SECRET)\b/,
  /\bprocess\.env\b/i,
];

export function detectPromptInjection(message: string): { blocked: boolean; reason?: string } {
  const trimmed = typeof message === 'string' ? message.trim() : '';
  if (trimmed.length < 1 || trimmed.length > 1500) {
    return {
      blocked: true,
      reason: 'Panjang pertanyaan harus antara 1 hingga 1.500 karakter.',
    };
  }
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        blocked: true,
        reason: 'Pertanyaan ditolak oleh filter keamanan karena terdeteksi pola manipulasi instruksi atau permintaan rahasia sistem.',
      };
    }
  }
  return { blocked: false };
}

function pruneRateLimitStore(nowMs: number): void {
  if (rateLimitStore.size <= MAX_BUCKETS) return;
  const cutoff = nowMs - WINDOW_MS;
  for (const [k, timestamps] of rateLimitStore.entries()) {
    const active = timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      rateLimitStore.delete(k);
    } else {
      rateLimitStore.set(k, active);
    }
    if (rateLimitStore.size <= MAX_BUCKETS) return;
  }
  while (rateLimitStore.size > MAX_BUCKETS) {
    const oldestKey = rateLimitStore.keys().next().value;
    if (!oldestKey) break;
    rateLimitStore.delete(oldestKey);
  }
}

export function evaluateApiRequestSecurity(
  input: ApiSecurityEvaluationInput
): ApiSecurityDecision {
  const nowMs = input.nowMs ?? Date.now();
  const method = input.method.toUpperCase();
  const { bucket, limit } = getBucketConfig(input.pathname, input.search);
  const resetAtMs = nowMs + WINDOW_MS;
  const signals: string[] = [];

  if (!isAllowedMethodForPath(input.pathname, method)) {
    signals.push(`method_not_allowed:${method}`);
    return {
      action: 'RESTRICT',
      status: 405,
      code: 'METHOD_NOT_ALLOWED',
      reason: `Metode ${method} tidak diizinkan pada endpoint ini.`,
      limit,
      remaining: 0,
      resetAtMs,
      signals,
    };
  }

  const isStateChanging = method === 'POST' || method === 'PATCH' || method === 'DELETE';
  const trimmedOrigin = input.origin?.trim();
  const trimmedHost = input.host?.trim();
  if (
    isStateChanging &&
    !input.pathname.startsWith('/api/mcp/') &&
    trimmedOrigin &&
    trimmedHost
  ) {
    let originHostMatches = false;
    try {
      const originHost = new URL(trimmedOrigin).host.toLowerCase();
      originHostMatches = originHost === trimmedHost.toLowerCase();
    } catch {
      originHostMatches = false;
    }

    if (!originHostMatches) {
      signals.push('csrf_origin_mismatch');
      return {
        action: 'RESTRICT',
        status: 403,
        code: 'CSRF_ORIGIN_MISMATCH',
        reason: 'Origin permintaan tidak cocok dengan host aplikasi.',
        limit,
        remaining: 0,
        resetAtMs,
        signals,
      };
    }
  }

  const combined = `${input.pathname}${input.search}`;
  let decodedCombined = combined;
  try {
    decodedCombined = decodeURIComponent(combined);
  } catch {
    signals.push('malformed_uri_encoding');
  }

  if (combined.length > 1024) {
    signals.push('oversized_query');
    return {
      action: 'RESTRICT',
      status: 403,
      code: 'SUSPICIOUS_REQUEST',
      reason: 'Panjang URL atau parameter kueri melebihi batas aman.',
      limit,
      remaining: 0,
      resetAtMs,
      signals,
    };
  }

  if (PROBE_PATTERN_RE.test(combined) || PROBE_PATTERN_RE.test(decodedCombined)) {
    signals.push('injection_or_traversal_probe');
    return {
      action: 'RESTRICT',
      status: 403,
      code: 'SUSPICIOUS_REQUEST',
      reason: 'Permintaan mengandung pola berisiko dan ditolak oleh kebijakan keamanan.',
      limit,
      remaining: 0,
      resetAtMs,
      signals,
    };
  }

  if (SCANNER_UA_RE.test(input.userAgent)) {
    signals.push('automated_scanner_ua');
    return {
      action: 'RESTRICT',
      status: 403,
      code: 'AUTOMATED_SCANNER_BLOCKED',
      reason: 'Agen pemindai keamanan otomatis diblokir.',
      limit,
      remaining: 0,
      resetAtMs,
      signals,
    };
  }

  if (!input.userAgent.trim()) {
    signals.push('empty_user_agent');
  }

  const cutoff = nowMs - WINDOW_MS;
  const storeKey = `${input.ip || 'unknown'}:${bucket}`;
  const prev = (rateLimitStore.get(storeKey) ?? []).filter((t) => t > cutoff);

  if (prev.length >= limit) {
    const oldest = prev[0] ?? nowMs;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - nowMs) / 1000));
    rateLimitStore.set(storeKey, prev);
    signals.push(`rate_limit_exceeded:${bucket}`);
    return {
      action: 'RESTRICT',
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      reason: 'Terlalu banyak permintaan dalam 1 menit. Silakan coba beberapa saat lagi.',
      limit,
      remaining: 0,
      resetAtMs: oldest + WINDOW_MS,
      retryAfterSec,
      signals,
    };
  }

  prev.push(nowMs);
  rateLimitStore.set(storeKey, prev);
  pruneRateLimitStore(nowMs);

  const remaining = Math.max(0, limit - prev.length);
  const warnThreshold = Math.ceil(limit * 0.8);

  if (prev.length >= warnThreshold) {
    signals.push(`rate_limit_near:${prev.length}/${limit}`);
    return {
      action: 'WARN',
      status: 200,
      code: 'RATE_LIMIT_WARNING',
      reason: 'Mendekati batas kuota permintaan per menit.',
      limit,
      remaining,
      resetAtMs: (prev[0] ?? nowMs) + WINDOW_MS,
      signals,
    };
  }

  if (signals.length > 0) {
    return {
      action: 'LOG',
      status: 200,
      code: 'LOGGED',
      reason: 'Permintaan dicatat untuk pengawasan keamanan.',
      limit,
      remaining,
      resetAtMs: (prev[0] ?? nowMs) + WINDOW_MS,
      signals,
    };
  }

  return {
    action: 'ALLOW',
    status: 200,
    code: 'OK',
    reason: 'Permintaan lolos pemeriksaan keamanan.',
    limit,
    remaining,
    resetAtMs: (prev[0] ?? nowMs) + WINDOW_MS,
    signals,
  };
}
