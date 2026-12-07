import AsyncStorage from '@react-native-async-storage/async-storage';
import type {
  AidCategory,
  AidDeliveryStage,
  AidPriority,
  AidReconciliationSummaryDTO,
  CommunityReportCategory,
  DisasterEventDetailDTO,
  DisasterEventSummaryDTO,
  DisasterIncidentDTO,
  EvidencePhotoAttachment,
} from '../types/api';

const KEYS = {
  ONBOARDED: 'resqmap:mobile:onboarded:v1',
  SNAPSHOT: 'resqmap:mobile:public_snapshot:v1',
  EVENT_DETAILS: 'resqmap:mobile:event_details:v1',
  DRAFT: 'resqmap:mobile:report_draft:v1',
  QUEUE: 'resqmap:mobile:submission_queue:v1',
} as const;

export interface KeyValueStorage {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

const defaultStorage: KeyValueStorage = {
  getItem: (k) => AsyncStorage.getItem(k),
  setItem: (k, v) => AsyncStorage.setItem(k, v),
  removeItem: (k) => AsyncStorage.removeItem(k),
};

let storage: KeyValueStorage = defaultStorage;

export function setOfflineStorageForTests(custom: KeyValueStorage): void {
  storage = custom;
}

export interface CachedPublicSnapshot {
  events: DisasterEventSummaryDTO[];
  reconciliation: AidReconciliationSummaryDTO | null;
  incidents: DisasterIncidentDTO[];
  syncedAt: string;
}

export interface ReportDraft {
  mode: 'need' | 'delivery' | 'community';
  disasterEventId: string;
  provinceCode: string;
  regencyName: string;
  aidCategory: AidCategory;
  communityCategory: CommunityReportCategory;
  priority: AidPriority;
  deliveryStage: AidDeliveryStage;
  providerName: string;
  recipientDescription: string;
  itemName: string;
  quantity: string;
  unit: string;
  title: string;
  description: string;
  sourceName: string;
  honestyConfirmed: boolean;
  savedAt: string;
}

export interface QueuedNeedPayload {
  kind: 'need';
  disasterEventId: string;
  regionCode: string;
  regionName: string;
  category: AidCategory;
  itemName: string;
  quantity: number;
  unit: string;
  priority: AidPriority;
  description: string;
  sourceName: string;
  evidencePhoto?: EvidencePhotoAttachment;
}

export interface QueuedDeliveryPayload {
  kind: 'delivery';
  disasterEventId: string;
  regionCode: string;
  regionName: string;
  category: AidCategory;
  itemName: string;
  quantity: number;
  unit: string;
  deliveryStage: AidDeliveryStage;
  deliveryDate: string;
  receivedDate?: string;
  recipientDescription: string;
  providerName: string;
  evidencePhoto?: EvidencePhotoAttachment;
}

export interface QueuedCommunityPayload {
  kind: 'community';
  category: CommunityReportCategory;
  title: string;
  description: string;
  provinceCode: string;
  provinceName: string;
  regencyName: string;
  honestyConfirmed: true;
  evidencePhoto?: EvidencePhotoAttachment;
}

export type QueuedSubmissionPayload =
  | QueuedNeedPayload
  | QueuedDeliveryPayload
  | QueuedCommunityPayload;

export interface QueuedSubmission {
  clientSubmissionId: string;
  payload: QueuedSubmissionPayload;
  status: 'PENDING' | 'SYNCING' | 'FAILED';
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export function createClientSubmissionId(prefix = 'mob'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`;
}

export async function hasCompletedOnboarding(): Promise<boolean> {
  const val = await storage.getItem(KEYS.ONBOARDED);
  return val === '1';
}

export async function markOnboardingCompleted(): Promise<void> {
  await storage.setItem(KEYS.ONBOARDED, '1');
}

export async function loadCachedPublicSnapshot(): Promise<CachedPublicSnapshot | null> {
  const raw = await storage.getItem(KEYS.SNAPSHOT);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as CachedPublicSnapshot;
    if (!parsed || !Array.isArray(parsed.events) || typeof parsed.syncedAt !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Saves server snapshot only if it is newer than (or equal to) any already cached timestamp,
 * preventing stale responses from overwriting newer data.
 */
export async function saveCachedPublicSnapshot(
  next: CachedPublicSnapshot
): Promise<CachedPublicSnapshot> {
  const current = await loadCachedPublicSnapshot();
  if (current && Date.parse(current.syncedAt) > Date.parse(next.syncedAt)) {
    return current;
  }
  await storage.setItem(KEYS.SNAPSHOT, JSON.stringify(next));
  return next;
}

export async function saveCachedEventDetail(detail: DisasterEventDetailDTO): Promise<void> {
  const raw = await storage.getItem(KEYS.EVENT_DETAILS);
  let map: Record<string, DisasterEventDetailDTO> = {};
  if (raw) {
    try {
      map = JSON.parse(raw) as Record<string, DisasterEventDetailDTO>;
    } catch {
      map = {};
    }
  }
  const existing = map[detail.event.id];
  if (
    existing &&
    Date.parse(existing.event.updatedAt) > Date.parse(detail.event.updatedAt)
  ) {
    return;
  }
  map[detail.event.id] = detail;
  // Bound to 15 most recent event details to keep mobile storage small
  const entries = Object.entries(map).slice(-15);
  await storage.setItem(KEYS.EVENT_DETAILS, JSON.stringify(Object.fromEntries(entries)));
}

export async function loadCachedEventDetail(
  eventId: string
): Promise<DisasterEventDetailDTO | null> {
  const raw = await storage.getItem(KEYS.EVENT_DETAILS);
  if (!raw) return null;
  try {
    const map = JSON.parse(raw) as Record<string, DisasterEventDetailDTO>;
    return map[eventId] ?? null;
  } catch {
    return null;
  }
}

export async function loadReportDraft(): Promise<ReportDraft | null> {
  const raw = await storage.getItem(KEYS.DRAFT);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ReportDraft;
  } catch {
    return null;
  }
}

export async function saveReportDraft(draft: ReportDraft): Promise<void> {
  await storage.setItem(KEYS.DRAFT, JSON.stringify(draft));
}

export async function clearReportDraft(): Promise<void> {
  await storage.removeItem(KEYS.DRAFT);
}

export async function loadSubmissionQueue(): Promise<QueuedSubmission[]> {
  const raw = await storage.getItem(KEYS.QUEUE);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as QueuedSubmission[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function enqueueSubmission(
  payload: QueuedSubmissionPayload,
  clientSubmissionId = createClientSubmissionId()
): Promise<QueuedSubmission[]> {
  const queue = await loadSubmissionQueue();
  if (queue.some((item) => item.clientSubmissionId === clientSubmissionId)) {
    return queue;
  }
  const nowIso = new Date().toISOString();
  const next: QueuedSubmission[] = [
    ...queue,
    {
      clientSubmissionId,
      payload,
      status: 'PENDING',
      attempts: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
  await storage.setItem(KEYS.QUEUE, JSON.stringify(next));
  return next;
}

export async function replaceSubmissionQueue(items: QueuedSubmission[]): Promise<void> {
  await storage.setItem(KEYS.QUEUE, JSON.stringify(items));
}

export function formatWibTimestamp(isoString: string | null | undefined): string {
  if (!isoString) return 'Belum tersinkron';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak valid';
  try {
    return (
      date.toLocaleString('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) + ' WIB'
    );
  } catch {
    return isoString;
  }
}
