import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({
  default: {
    expoConfig: {
      extra: {
        apiBaseUrl: 'https://lombamenang.vercel.app',
      },
    },
  },
}));

import {
  getApiBaseUrl,
  loginMobileSession,
  submitAidNeed,
} from '../src/lib/api-client';

describe('Mobile Shared API Client Contracts', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('sends clientType=mobile on login and extracts sessionToken', async () => {
    let capturedBody: Record<string, unknown> = {};
    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      return new Response(
        JSON.stringify({
          authenticated: true,
          user: { userId: 'app_01', displayName: 'Relawan', role: 'APPLICANT' },
          sessionToken: 'abc.def',
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    expect(getApiBaseUrl()).toBe('https://lombamenang.vercel.app');
    const result = await loginMobileSession({
      email: 'relawan@example.id',
      password: 'password123',
    });

    expect(capturedBody.clientType).toBe('mobile');
    expect(result.sessionToken).toBe('abc.def');
    expect(result.user.role).toBe('APPLICANT');
  });

  it('injects Authorization Bearer token and X-Idempotency-Key on field need submission', async () => {
    let capturedHeaders: Record<string, string> = {};
    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response(
        JSON.stringify({
          ok: true,
          need: { id: 'need-99' },
        }),
        { status: 201 }
      );
    }) as typeof fetch;

    const res = await submitAidNeed(
      'mobile-token-123',
      {
        disasterEventId: 'ev-1',
        regionCode: '53',
        regionName: 'Nusa Tenggara Timur',
        category: 'CLEAN_WATER',
        itemName: 'Air Bersih',
        quantity: 100,
        unit: 'liter',
        priority: 'CRITICAL',
        description: 'Posko membutuhkan air bersih minum segera.',
        sourceName: 'BPBD NTT',
      },
      'mob-sync-99999999'
    );

    expect(res.id).toBe('need-99');
    expect(capturedHeaders.Authorization).toBe('Bearer mobile-token-123');
    expect(capturedHeaders['X-Idempotency-Key']).toBe('mob-sync-99999999');
  });

  it('maps server JSON error codes into ApiClientError cleanly', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 'AUTHENTICATION_REQUIRED',
            message: 'Sesi Anda telah berakhir.',
          },
        }),
        { status: 401 }
      );
    }) as typeof fetch;

    await expect(
      submitAidNeed(
        'expired',
        {
          disasterEventId: 'ev-1',
          regionCode: '53',
          regionName: 'NTT',
          category: 'FOOD',
          itemName: 'Beras',
          quantity: 10,
          unit: 'kg',
          priority: 'HIGH',
          description: 'Kebutuhan beras darurat posko pengungsi.',
          sourceName: 'Posko',
        },
        'mob-sync-00000001'
      )
    ).rejects.toMatchObject({
      status: 401,
      code: 'AUTHENTICATION_REQUIRED',
    });
  });
});
