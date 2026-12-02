import type { UserRole } from '@/types/auth';
import type { PublicStatus, SourceCategory } from '@/types/map';

export type AidCategory =
  | 'FOOD'
  | 'CLEAN_WATER'
  | 'SHELTER'
  | 'MEDICAL'
  | 'SANITATION'
  | 'CLOTHING'
  | 'LOGISTICS'
  | 'ACCESS_EQUIPMENT'
  | 'OTHER';

export type AidPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type AidVerificationStatus = 'UNVERIFIED' | 'VERIFIED' | 'NEEDS_REVISION' | 'REJECTED';

export type AidDeliveryStage = 'PLEDGED' | 'IN_TRANSIT' | 'CONFIRMED_RECEIVED';

export type AidTargetType = 'AID_NEED' | 'AID_DELIVERY';

export type AidEvidencePrivacy = 'PUBLIC_REDACTED' | 'RESTRICTED_VERIFIER';

export type SourceFreshnessStatus = 'LIVE' | 'SNAPSHOT' | 'STALE' | 'UNAVAILABLE';

export type DataQualityStatus =
  | SourceFreshnessStatus
  | 'UNVERIFIED'
  | 'VERIFIED'
  | 'REJECTED';

export const AID_CATEGORY_LABELS: Record<AidCategory, string> = {
  FOOD: 'Pangan & Sembako',
  CLEAN_WATER: 'Air Bersih',
  SHELTER: 'Hunian & Tenda Darurat',
  MEDICAL: 'Medis & Obat-Obatan',
  SANITATION: 'Sanitasi & Higiene',
  CLOTHING: 'Sandang & Selimut',
  LOGISTICS: 'Logistik & Energi',
  ACCESS_EQUIPMENT: 'Akses & Alat Berat',
  OTHER: 'Kebutuhan Lainnya',
};

export const AID_PRIORITY_LABELS: Record<AidPriority, string> = {
  CRITICAL: 'Kritis / Mendesak',
  HIGH: 'Prioritas Tinggi',
  MEDIUM: 'Prioritas Sedang',
  LOW: 'Prioritas Rendah',
};

export const AID_VERIFICATION_LABELS: Record<AidVerificationStatus, string> = {
  UNVERIFIED: 'Belum Diverifikasi',
  VERIFIED: 'Terverifikasi',
  NEEDS_REVISION: 'Perlu Revisi',
  REJECTED: 'Ditolak',
};

export const AID_DELIVERY_STAGE_LABELS: Record<AidDeliveryStage, string> = {
  PLEDGED: 'Dijanjikan (Belum Diterima)',
  IN_TRANSIT: 'Dalam Perjalanan',
  CONFIRMED_RECEIVED: 'Terkonfirmasi Diterima',
};

export const DISASTER_TYPE_LABELS: Record<string, string> = {
  EARTHQUAKE: 'Gempabumi',
  FLOOD: 'Banjir',
  LANDSLIDE: 'Tanah Longsor',
  COASTAL_EROSION: 'Abrasi Pantai',
  TIDAL_FLOOD: 'Banjir Rob',
  EXTREME_WEATHER: 'Cuaca Ekstrem',
  LAND_SUBSIDENCE: 'Penurunan Muka Tanah',
  VOLCANIC_ERUPTION: 'Erupsi Gunung Api',
  TSUNAMI: 'Tsunami',
  OTHER: 'Lainnya / Karhutla',
};

export interface SourceFreshnessInfo {
  status: SourceFreshnessStatus;
  label: string;
  ageMinutes: number | null;
  fetchedAt?: string;
}

export interface DataQualityAnomaly {
  code:
    | 'OUT_OF_INDONESIA_BOUNDS'
    | 'FUTURE_TIMESTAMP'
    | 'MISSING_SOURCE'
    | 'DUPLICATE_RECORD'
    | 'NEGATIVE_OR_ZERO_QUANTITY'
    | 'INVALID_UNIT';
  severity: 'WARN' | 'ERROR';
  targetId: string;
  message: string;
}

export interface AidEvidenceDTO {
  id: string;
  targetType: AidTargetType;
  needId?: string;
  deliveryId?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  evidenceType: string;
  description?: string;
  privacyLevel: AidEvidencePrivacy;
  uploadedAt: string;
}

export interface AidVerificationRecordDTO {
  id: string;
  targetType: AidTargetType;
  needId?: string;
  deliveryId?: string;
  verifierRole: UserRole;
  previousStatus: AidVerificationStatus;
  newStatus: AidVerificationStatus;
  notes: string;
  verifiedAt: string;
}

export interface AidNeedDTO {
  id: string;
  disasterEventId: string;
  regionCode: string;
  regionName: string;
  category: AidCategory;
  itemName: string;
  normalizedItemKey: string;
  quantity: number;
  unit: string;
  normalizedUnit: string;
  priority: AidPriority;
  description: string;
  sourceName: string;
  sourceUrl?: string;
  isSimulation: boolean;
  reportedByName: string;
  reportedAt: string;
  verificationStatus: AidVerificationStatus;
  updatedAt: string;
  evidenceCount: number;
  publicEvidences?: AidEvidenceDTO[];
}

export interface AidDeliveryDTO {
  id: string;
  disasterEventId: string;
  regionCode: string;
  regionName: string;
  category: AidCategory;
  itemName: string;
  normalizedItemKey: string;
  quantity: number;
  unit: string;
  normalizedUnit: string;
  deliveryStage: AidDeliveryStage;
  deliveryDate: string;
  receivedDate?: string;
  recipientDescription: string;
  providerName: string;
  sourceUrl?: string;
  isSimulation: boolean;
  reportedByName: string;
  verificationStatus: AidVerificationStatus;
  updatedAt: string;
  evidenceCount: number;
  publicEvidences?: AidEvidenceDTO[];
}

export interface AidReconciliationRowDTO {
  key: string;
  disasterEventId: string;
  regionCode: string;
  regionName: string;
  category: AidCategory;
  itemName: string;
  normalizedItemKey: string;
  unit: string;
  normalizedUnit: string;
  totalVerifiedNeed: number;
  totalConfirmedReceived: number;
  pledgedOrInTransitQuantity: number;
  remainingQuantity: number;
  surplusQuantity: number;
  fulfillmentPct: number | null;
  statusLabel: 'Terpenuhi' | 'Sebagian Terpenuhi' | 'Belum Terpenuhi' | 'Belum cukup data';
  verifiedNeedCount: number;
  confirmedDeliveryCount: number;
  lastUpdatedAt: string;
  containsSimulation: boolean;
}

export interface AidReconciliationSummaryDTO {
  summaryStatus: 'AVAILABLE' | 'INSUFFICIENT_DATA';
  summaryLabel: string;
  hasMixedUnits: boolean;
  commonUnit: string | null;
  totalVerifiedNeedAggregate: number | null;
  totalConfirmedReceivedAggregate: number | null;
  totalRemainingAggregate: number | null;
  overallFulfillmentPct: number | null;
  verifiedNeedCount: number;
  confirmedDeliveryCount: number;
  unverifiedNeedCount: number;
  unverifiedDeliveryCount: number;
  rejectedCount: number;
  unitMismatchWarnings: string[];
  rows: AidReconciliationRowDTO[];
}

export interface DisasterTimelineEntryDTO {
  id: string;
  occurredAt: string;
  kind: 'EVENT_DETECTED' | 'OFFICIAL_IMPACT' | 'NEED_REPORTED' | 'AID_CONFIRMED' | 'VERIFICATION' | 'COMMUNITY_REPORT';
  title: string;
  description: string;
  sourceName: string;
  sourceUrl?: string;
  regionName?: string;
  verificationStatus?: DataQualityStatus;
  isSimulation?: boolean;
}

export interface DisasterEventSummaryDTO {
  id: string;
  name: string;
  type: string;
  typeLabel: string;
  nature: 'GEOLOGICAL' | 'ENVIRONMENTAL';
  occurredAt: string;
  endedAt?: string;
  description?: string;
  impactedRegionsCount: number;
  statsCount: number;
  verifiedNeedsCount: number;
  confirmedDeliveriesCount: number;
  provinceCodes: string[];
  hasSimulationData: boolean;
}

export interface EventImpactDetailDTO {
  id: string;
  regionCode: string;
  regionName: string;
  regionLevel: string;
  status?: PublicStatus;
  affectedCount?: number;
  displacedCount?: number;
  injuredCount?: number;
  fatalitiesCount?: number;
  damagedHouses?: number;
  notes?: string;
  sourceTitle?: string;
  sourcePublisher?: string;
  sourceCategory?: SourceCategory;
  sourceUrl?: string;
  updatedAt: string;
}

export interface DisasterEventDetailDTO {
  event: DisasterEventSummaryDTO;
  impacts: EventImpactDetailDTO[];
  stats: Array<{
    id: string;
    key: string;
    label: string;
    value: string;
    unit?: string;
    asOfDate: string;
    regionName?: string;
    source: {
      title: string;
      publisher?: string;
      category: SourceCategory;
      url?: string;
    };
  }>;
  needs: AidNeedDTO[];
  deliveries: AidDeliveryDTO[];
  reconciliation: AidReconciliationSummaryDTO;
  timeline: DisasterTimelineEntryDTO[];
  freshness: SourceFreshnessInfo;
  anomalies: DataQualityAnomaly[];
}
