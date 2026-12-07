import { beforeEach, describe, expect, it } from 'vitest';
import { POST as sessionPost } from '@/app/api/auth/session/route';
import {
  canonicalizeAidQuantity,
  reconcileAidRecords,
} from '@/lib/aid-reconciliation';
import {
  extractIdempotencyKey,
  getIdempotentReplay,
  resetIdempotencyStore,
  storeIdempotentResponse,
} from '@/lib/idempotency';
import {
  createSignedSessionToken,
  getSessionFromRequest,
  SESSION_COOKIE_NAME,
} from '@/lib/session-auth';
import { resetUserAuthStoreForTests } from '@/lib/user-auth-store';
import type { AidDeliveryDTO, AidNeedDTO } from '@/types/aid';

function makeNeed(overrides: Partial<AidNeedDTO> = {}): AidNeedDTO {
  return {
    id: 'need-1',
    disasterEventId: 'ev-flores',
    regionCode: '5306',
    regionName: 'Kab. Flores Timur',
    category: 'CLEAN_WATER',
    itemName: 'Air Bersih',
    normalizedItemKey: 'air bersih',
    quantity: 1000,
    unit: 'liter',
    normalizedUnit: 'liter',
    priority: 'CRITICAL',
    description: 'Kebutuhan air minum harian posko.',
    sourceName: 'BPBD Flores Timur',
    isSimulation: false,
    reportedByName: 'Petugas Lapangan',
    reportedAt: '2026-12-07T01:00:00.000Z',
    verificationStatus: 'VERIFIED',
    updatedAt: '2026-12-07T02:00:00.000Z',
    evidenceCount: 0,
    ...overrides,
  };
}

function makeDelivery(overrides: Partial<AidDeliveryDTO> = {}): AidDeliveryDTO {
  return {
    id: 'deliv-1',
    disasterEventId: 'ev-flores',
    regionCode: '5306',
    regionName: 'Kab. Flores Timur',
    category: 'CLEAN_WATER',
    itemName: 'Air Bersih',
    normalizedItemKey: 'air bersih',
    quantity: 500000,
    unit: 'ml',
    normalizedUnit: 'ml',
    deliveryStage: 'CONFIRMED_RECEIVED',
    deliveryDate: '2026-12-07T03:00:00.000Z',
    receivedDate: '2026-12-07T04:00:00.000Z',
    recipientDescription: 'Posko Pengungsian Ile Boleng',
    providerName: 'PMI NTT',
    isSimulation: false,
    reportedByName: 'Relawan PMI',
    verificationStatus: 'VERIFIED',
    updatedAt: '2026-12-07T05:00:00.000Z',
    evidenceCount: 0,
    ...overrides,
  };
}

describe('Shared Mobile Bearer Auth, Idempotency & Metric Unit Canonicalization', () => {
  beforeEach(() => {
    resetIdempotencyStore();
    resetUserAuthStoreForTests();
    process.env.RESQMAP_SESSION_SECRET = 'test_resqmap_session_secret_32_characters_minimum!';
    process.env.MODERATION_REVIEWER_KEY = 'reviewer_test_key_12345';
  });

  it('authenticates mobile requests via Authorization: Bearer token while preserving cookie precedence', () => {
    const mobileToken = createSignedSessionToken({
      userId: 'app_mobile_01',
      displayName: 'Relawan Mobile',
      role: 'APPLICANT',
    });

    const bearerReq = new Request('http://localhost/api/aid/needs', {
      headers: { Authorization: `Bearer ${mobileToken}` },
    });
    const parsedBearer = getSessionFromRequest(bearerReq);
    expect(parsedBearer?.userId).toBe('app_mobile_01');
    expect(parsedBearer?.role).toBe('APPLICANT');

    const forgedReq = new Request('http://localhost/api/aid/needs', {
      headers: { Authorization: `Bearer ${mobileToken}tampered` },
    });
    expect(getSessionFromRequest(forgedReq)).toBeNull();

    const expiredToken = createSignedSessionToken({
      userId: 'app_expired',
      displayName: 'Expired',
      role: 'APPLICANT',
      ttlSec: -10,
      nowMs: Date.now() - 60_000,
    });
    expect(
      getSessionFromRequest(
        new Request('http://localhost/api/aid/needs', {
          headers: { Authorization: `Bearer ${expiredToken}` },
        })
      )
    ).toBeNull();

    const cookieToken = createSignedSessionToken({
      userId: 'app_web_cookie',
      displayName: 'Web User',
      role: 'APPLICANT',
    });
    const bothReq = new Request('http://localhost/api/aid/needs', {
      headers: {
        Cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(cookieToken)}`,
        Authorization: `Bearer ${mobileToken}`,
      },
    });
    expect(getSessionFromRequest(bothReq)?.userId).toBe('app_web_cookie');
  });

  it('returns sessionToken ONLY for clientType=mobile on POST /api/auth/session', async () => {
    const mobileRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Petugas Lapangan',
          role: 'MODERATOR',
          accessKey: process.env.MODERATION_REVIEWER_KEY,
          clientType: 'mobile',
        }),
      })
    );
    expect(mobileRes.status).toBe(200);
    const mobileJson = (await mobileRes.json()) as {
      authenticated: boolean;
      sessionToken?: string;
      expiresAt?: string;
    };
    expect(mobileJson.authenticated).toBe(true);
    expect(mobileJson.sessionToken).toMatch(/\./);
    expect(mobileJson.expiresAt).toBeTruthy();

    const webRes = await sessionPost(
      new Request('http://localhost/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: 'Petugas Web',
          role: 'MODERATOR',
          accessKey: process.env.MODERATION_REVIEWER_KEY,
        }),
      })
    );
    expect(webRes.status).toBe(200);
    const webJson = (await webRes.json()) as { sessionToken?: string };
    expect(webJson.sessionToken).toBeUndefined();
  });

  it('converts compatible SI metric scales deterministically without guessing discrete packaging units', () => {
    expect(canonicalizeAidQuantity(500_000, 'ml')).toEqual({
      quantity: 500,
      canonicalUnit: 'liter',
    });
    expect(canonicalizeAidQuantity(2500, 'gr')).toEqual({
      quantity: 2.5,
      canonicalUnit: 'kg',
    });
    expect(canonicalizeAidQuantity(1.5, 'ton')).toEqual({
      quantity: 1500,
      canonicalUnit: 'kg',
    });
    expect(canonicalizeAidQuantity(40, 'paket')).toEqual({
      quantity: 40,
      canonicalUnit: 'paket',
    });

    const summary = reconcileAidRecords({
      needs: [
        makeNeed({ id: 'n-water', quantity: 1000, unit: 'liter', normalizedUnit: 'liter' }),
        makeNeed({
          id: 'n-rice',
          category: 'FOOD',
          itemName: 'Beras',
          normalizedItemKey: 'beras',
          quantity: 1.2,
          unit: 'ton',
          normalizedUnit: 'ton',
        }),
      ],
      deliveries: [
        makeDelivery({ id: 'd-water', quantity: 500_000, unit: 'ml', normalizedUnit: 'ml' }),
        makeDelivery({
          id: 'd-rice',
          category: 'FOOD',
          itemName: 'Beras',
          normalizedItemKey: 'beras',
          quantity: 1500,
          unit: 'kg',
          normalizedUnit: 'kg',
        }),
        makeDelivery({
          id: 'd-rice-pledged',
          category: 'FOOD',
          itemName: 'Beras',
          normalizedItemKey: 'beras',
          quantity: 200,
          unit: 'paket',
          normalizedUnit: 'paket',
          deliveryStage: 'PLEDGED',
        }),
      ],
    });

    const waterRow = summary.rows.find((r) => r.normalizedItemKey === 'air bersih');
    expect(waterRow?.totalVerifiedNeed).toBe(1000);
    expect(waterRow?.totalConfirmedReceived).toBe(500);
    expect(waterRow?.remainingQuantity).toBe(500);
    expect(waterRow?.normalizedUnit).toBe('liter');

    const riceKgRow = summary.rows.find(
      (r) => r.normalizedItemKey === 'beras' && r.normalizedUnit === 'kg'
    );
    expect(riceKgRow?.totalVerifiedNeed).toBe(1200);
    expect(riceKgRow?.totalConfirmedReceived).toBe(1500);
    expect(riceKgRow?.remainingQuantity).toBe(0);
    expect(riceKgRow?.surplusQuantity).toBe(300);
    expect(summary.unitMismatchWarnings.length).toBe(1);
    expect(summary.unitMismatchWarnings[0]).toContain('Beras');
  });

  it('deduplicates repeated offline retries via idempotency key per user and endpoint', () => {
    const reqWithHeader = new Request('http://localhost/api/aid/needs', {
      method: 'POST',
      headers: { 'X-Idempotency-Key': 'offline-sync-179655-abc' },
    });
    const key = extractIdempotencyKey(reqWithHeader);
    expect(key).toBe('offline-sync-179655-abc');

    storeIdempotentResponse({
      userId: 'user-1',
      endpoint: 'POST:/api/aid/needs',
      key,
      status: 201,
      body: { ok: true, need: { id: 'created-1' } },
    });

    expect(
      getIdempotentReplay({
        userId: 'user-1',
        endpoint: 'POST:/api/aid/needs',
        key,
      })
    ).toEqual({ status: 201, body: { ok: true, need: { id: 'created-1' } } });

    // Never replays across different users
    expect(
      getIdempotentReplay({
        userId: 'user-2',
        endpoint: 'POST:/api/aid/needs',
        key,
      })
    ).toBeNull();
  });
});
