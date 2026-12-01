/**
 * Validates post-login redirect targets so open redirects and external schemes
 * (https://, //evil.com, javascript:, backslashes) are always rejected.
 */
export function sanitizeNextPath(
  raw: string | null | undefined,
  fallback = '/akun'
): string {
  if (!raw || typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;
  if (trimmed.includes('\\') || trimmed.includes('://')) return fallback;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return fallback;
  if (trimmed === '/login' || trimmed.startsWith('/login?') || trimmed.startsWith('/login/')) {
    return fallback;
  }
  return trimmed;
}
