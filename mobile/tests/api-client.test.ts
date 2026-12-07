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
  fetchVerificationQueue,
  getApiBaseUrl,
  loginMobileSession,
  submitAidDelivery,
  submitAidNeed,
  submitVerificationDecision,
  uploadAidEvidenceMobile,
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

  it('injects Authorization Bearer token and X-Idempotency-Key on need and delivery submissions', async () => {
    let capturedHeaders: Record<string, string> = {};
    let capturedUrl = '';
    globalThis.fetch = vi.fn(async (url, init) => {
      capturedUrl = String(url);
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      return new Response(
        JSON.stringify({
          ok: true,
          need: { id: 'need-99' },
          delivery: { id: 'deliv-99' },
        }),
        { status: 201 }
      );
    }) as typeof fetch;

    const needRes = await submitAidNeed(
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

    expect(needRes.id).toBe('need-99');
    expect(capturedHeaders.Authorization).toBe('Bearer mobile-token-123');
    expect(capturedHeaders['X-Idempotency-Key']).toBe('mob-sync-99999999');

    const delivRes = await submitAidDelivery(
      'mobile-token-123',
      {
        disasterEventId: 'ev-1',
        regionCode: '53',
        regionName: 'Nusa Tenggara Timur',
        category: 'CLEAN_WATER',
        itemName: 'Air Bersih',
        quantity: 80,
        unit: 'liter',
        deliveryStage: 'CONFIRMED_RECEIVED',
        deliveryDate: '2026-12-07T08:00:00.000Z',
        receivedDate: '2026-12-07T09:00:00.000Z',
        recipientDescription: 'Posko Desa Ile Boleng',
        providerName: 'PMI NTT',
      },
      'mob-deliv-99999999'
    );

    expect(delivRes.id).toBe('deliv-99');
    expect(capturedUrl).toContain('/api/aid/deliveries');
    expect(capturedHeaders['X-Idempotency-Key']).toBe('mob-deliv-99999999');
  });

  it('sends multipart FormData without overriding JSON Content-Type for evidence uploads', async () => {
    let capturedHeaders: Record<string, string> = {};
    let capturedBody: unknown = null;
    globalThis.fetch = vi.fn(async (_url, init) => {
      capturedHeaders = (init?.headers ?? {}) as Record<string, string>;
      capturedBody = init?.body;
      return new Response(JSON.stringify({ ok: true, evidence: { id: 'ev-img-1' } }), {
        status: 201,
      });
    }) as typeof fetch;

    const uploaded = await uploadAidEvidenceMobile('mobile-token-123', {
      targetType: 'AID_DELIVERY',
      targetId: 'deliv-99',
      photo: {
        uri: 'file:///data/user/0/bukti.png',
        fileName: 'bukti.png',
        mimeType: 'image/png',
      },
    });

    expect(uploaded.id).toBe('ev-img-1');
    expect(capturedHeaders['Content-Type']).toBeUndefined();
    expect(capturedHeaders.Authorization).toBe('Bearer mobile-token-123');
    expect(capturedBody instanceof FormData).toBe(true);
  });

  it('supports staff verification queue fetch and decision POST', async () => {
    globalThis.fetch = vi.fn(async (url, init) => {
      if (init?.method === 'POST') {
        return new Response(JSON.stringify({ ok: true, currentStatus: 'VERIFIED' }), {
          status: 200,
        });
      }
      expect(String(url)).toContain('/api/aid/verify');
      return new Response(
        JSON.stringify({ needs: [], deliveries: [], auditTrail: [] }),
        { status: 200 }
      );
    }) as typeof fetch;

    const q = await fetchVerificationQueue('mod-token');
    expect(q.needs).toEqual([]);

    const decision = await submitVerificationDecision('mod-token', {
      targetType: 'AID_NEED',
      targetId: 'need-99',
      nextStatus: 'VERIFIED',
      notes: 'Berita acara posko sesuai dokumen resmi.',
    });
    expect(decision.currentStatus).toBe('VERIFIED');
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
