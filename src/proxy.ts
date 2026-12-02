import { NextRequest, NextResponse } from 'next/server';
import {
  checkDistributedRateLimit,
  isUpstashRateLimitConfigured,
  type RateLimitBackend,
} from '@/lib/distributed-rate-limit';
import {
  evaluateApiRequestSecurity,
  getApiRateLimitBucket,
  RATE_LIMIT_WINDOW_MS,
} from '@/lib/security';

function resolveClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  return '127.0.0.1';
}

export async function proxy(request: NextRequest) {
  const ip = resolveClientIp(request);
  const userAgent = request.headers.get('user-agent') ?? '';
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');

  let decision = evaluateApiRequestSecurity({
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    method: request.method,
    ip,
    userAgent,
    origin,
    host,
  });

  let rateLimitBackend: RateLimitBackend = 'memory-fallback';

  if (decision.action !== 'RESTRICT' && isUpstashRateLimitConfigured()) {
    const { bucket, limit } = getApiRateLimitBucket(
      request.nextUrl.pathname,
      request.nextUrl.search
    );
    const distributed = await checkDistributedRateLimit({
      key: `${ip || 'unknown'}:${bucket}`,
      limit,
      windowMs: RATE_LIMIT_WINDOW_MS,
    });
    if (distributed.usedRedis) {
      rateLimitBackend = distributed.backend;
      if (!distributed.allowed) {
        decision = {
          action: 'RESTRICT',
          status: 429,
          code: 'RATE_LIMIT_EXCEEDED',
          reason: 'Terlalu banyak permintaan dalam 1 menit. Silakan coba beberapa saat lagi.',
          limit: distributed.limit,
          remaining: 0,
          resetAtMs: distributed.resetAtMs,
          retryAfterSec: Math.max(1, Math.ceil((distributed.resetAtMs - Date.now()) / 1000)),
          signals: [...decision.signals, `distributed_rate_limit_exceeded:${bucket}`],
        };
      } else {
        const warnThreshold = Math.ceil(distributed.limit * 0.8);
        decision = {
          ...decision,
          limit: distributed.limit,
          remaining: distributed.remaining,
          resetAtMs: distributed.resetAtMs,
          action:
            distributed.count >= warnThreshold && decision.action === 'ALLOW'
              ? 'WARN'
              : decision.action,
        };
      }
    }
  }

  if (decision.action === 'WARN' || decision.action === 'RESTRICT' || decision.action === 'LOG') {
    console.warn(
      JSON.stringify({
        type: 'security_signal',
        action: decision.action,
        status: decision.status,
        code: decision.code,
        path: request.nextUrl.pathname,
        method: request.method,
        signals: decision.signals,
        remaining: decision.remaining,
        backend: rateLimitBackend,
      })
    );
  }

  if (decision.action === 'RESTRICT') {
    const headers: Record<string, string> = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-RateLimit-Limit': String(decision.limit),
      'X-RateLimit-Remaining': '0',
      'X-RateLimit-Backend': rateLimitBackend,
    };
    if (decision.status === 429 && decision.retryAfterSec) {
      headers['Retry-After'] = String(decision.retryAfterSec);
    }
    return NextResponse.json(
      {
        error: {
          code: decision.code,
          message: decision.reason,
        },
      },
      {
        status: decision.status,
        headers,
      }
    );
  }

  const response = NextResponse.next();
  response.headers.set('X-RateLimit-Limit', String(decision.limit));
  response.headers.set('X-RateLimit-Remaining', String(decision.remaining));
  response.headers.set('X-RateLimit-Backend', rateLimitBackend);
  if (decision.action === 'WARN') {
    response.headers.set('X-Security-Notice', 'rate-limit-approaching');
  }
  return response;
}

export const config = {
  matcher: ['/api/:path*'],
};
