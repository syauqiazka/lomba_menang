import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
    removeItem: vi.fn(async () => undefined),
  },
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import {
  clearReportDraft,
  enqueueSubmission,
  formatWibTimestamp,
  loadCachedPublicSnapshot,
  loadReportDraft,
  loadSubmissionQueue,
  replaceSubmissionQueue,
  saveCachedPublicSnapshot,
  saveReportDraft,
  setOfflineStorageForTests,
} from '../src/lib/offline-store';
import {
  clearStoredSessionToken,
  getStoredSessionToken,
  saveStoredSessionToken,
  setSecureStorageAdapterForTests,
} from '../src/lib/secure-storage';

describe('Mobile Offline Snapshot, Drafts, Queue Deduplication & SecureStore', () => {
  const kvMap = new Map<string, string>();
  const secureMap = new Map<string, string>();

  beforeEach(() => {
    kvMap.clear();
    secureMap.clear();

    setOfflineStorageForTests({
      getItem: async (k) => kvMap.get(k) ?? null,
      setItem: async (k, v) => {
        kvMap.set(k, v);
      },
      removeItem: async (k) => {
        kvMap.delete(k);
      },
    });

    setSecureStorageAdapterForTests({
      getItem: async (k) => secureMap.get(k) ?? null,
      setItem: async (k, v) => {
        secureMap.set(k, v);
      },
      deleteItem: async (k) => {
        secureMap.delete(k);
      },
    });
  });

  it('prevents stale snapshots from overwriting newer synced server snapshots', async () => {
    await saveCachedPublicSnapshot({
      events: [],
      reconciliation: null,
      incidents: [],
      syncedAt: '2026-12-07T10:00:00.000Z',
    });

    const afterOlderWrite = await saveCachedPublicSnapshot({
      events: [
        {
          id: 'stale-ev',
          name: 'Stale',
          type: 'FLOOD',
          typeLabel: 'Banjir',
          nature: 'ENVIRONMENTAL',
          occurredAt: '2026-12-01T00:00:00.000Z',
          isSimulation: false,
          impactedRegionsCount: 1,
          verifiedNeedsCount: 0,
          confirmedDeliveriesCount: 0,
          pendingVerificationCount: 0,
          updatedAt: '2026-12-06T00:00:00.000Z',
        },
      ],
      reconciliation: null,
      incidents: [],
      syncedAt: '2026-12-06T10:00:00.000Z',
    });

    expect(afterOlderWrite.syncedAt).toBe('2026-12-07T10:00:00.000Z');
    const loaded = await loadCachedPublicSnapshot();
    expect(loaded?.events).toHaveLength(0);
    expect(formatWibTimestamp(loaded?.syncedAt)).toContain('WIB');
  });

  it('preserves delivery drafts and deduplicates offline delivery + photo queue items', async () => {
    await saveReportDraft({
      mode: 'delivery',
      disasterEventId: 'ev-1',
      provinceCode: '53',
      regencyName: 'Kab. Flores Timur',
      aidCategory: 'CLEAN_WATER',
      communityCategory: 'ROAD_ACCESS',
      priority: 'CRITICAL',
      deliveryStage: 'CONFIRMED_RECEIVED',
      providerName: 'PMI NTT',
      recipientDescription: 'Posko Pengungsian Wulanggitang',
      itemName: 'Air Mineral',
      quantity: '200',
      unit: 'liter',
      title: '',
      description: 'Penyaluran air bersih ke posko pengungsian.',
      sourceName: 'Relawan',
      honestyConfirmed: true,
      savedAt: '2026-12-07T11:00:00.000Z',
    });

    const draft = await loadReportDraft();
    expect(draft?.mode).toBe('delivery');
    expect(draft?.providerName).toBe('PMI NTT');

    const firstQueue = await enqueueSubmission(
      {
        kind: 'delivery',
        disasterEventId: 'ev-1',
        regionCode: '53',
        regionName: 'Nusa Tenggara Timur',
        category: 'CLEAN_WATER',
        itemName: 'Air Mineral',
        quantity: 200,
        unit: 'liter',
        deliveryStage: 'CONFIRMED_RECEIVED',
        deliveryDate: '2026-12-07T11:00:00.000Z',
        receivedDate: '2026-12-07T11:30:00.000Z',
        recipientDescription: 'Posko Pengungsian Wulanggitang',
        providerName: 'PMI NTT',
        evidencePhoto: {
          uri: 'file:///tmp/photo.jpg',
          fileName: 'photo.jpg',
          mimeType: 'image/jpeg',
        },
      },
      'mob-deliv-fixed-001'
    );
    expect(firstQueue).toHaveLength(1);
    expect(firstQueue[0]?.payload.evidencePhoto?.fileName).toBe('photo.jpg');

    const dupQueue = await enqueueSubmission(firstQueue[0].payload, 'mob-deliv-fixed-001');
    expect(dupQueue).toHaveLength(1);

    await clearReportDraft();
    expect(await loadReportDraft()).toBeNull();

    await replaceSubmissionQueue([]);
    expect(await loadSubmissionQueue()).toHaveLength(0);
  });

  it('stores and clears mobile session tokens strictly via SecureStore adapter', async () => {
    await saveStoredSessionToken('header.signature');
    expect(await getStoredSessionToken()).toBe('header.signature');
    expect(kvMap.size).toBe(0);

    await clearStoredSessionToken();
    expect(await getStoredSessionToken()).toBeNull();
  });
});
