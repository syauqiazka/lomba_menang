import { NextRequest, NextResponse } from 'next/server';
import { evaluateApiRequestSecurity } from '@/lib/security';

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

export function proxy(request: NextRequest) {
  const ip = resolveClientIp(request);
  const userAgent = request.headers.get('user-agent') ?? '';
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');

  const decision = evaluateApiRequestSecurity({
    pathname: request.nextUrl.pathname,
    search: request.nextUrl.search,
    method: request.method,
    ip,
    userAgent,
    origin,
    host,
  });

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
      })
    );
  }

  if (decision.action === 'RESTRICT') {
    const headers: Record<string, string> = {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-RateLimit-Limit': String(decision.limit),
      'X-RateLimit-Remaining': '0',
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
  if (decision.action === 'WARN') {
    response.headers.set('X-Security-Notice', 'rate-limit-approaching');
  }
  return response;
}

export const config = {
  matcher: ['/api/:path*'],
};
