export type UserRole = 'APPLICANT' | 'MODERATOR' | 'ADMIN';

export type PublicStatus =
  | 'DILAPORKAN_BELUM_MENERIMA_BANTUAN'
  | 'AKSES_TERISOLIR'
  | 'BELUM_TERVERIFIKASI';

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

export type IncidentCategory =
  | 'FLOOD'
  | 'LANDSLIDE'
  | 'EARTHQUAKE'
  | 'EXTREME_WEATHER'
  | 'VOLCANO'
  | 'OTHER';

export type CommunityReportCategory =
  | 'DISASTER_CONDITION'
  | 'INFRASTRUCTURE_DAMAGE'
  | 'ROAD_ACCESS'
  | 'EVACUATION_SHELTER'
  | 'COMMUNITY_NEEDS'
  | 'PUBLIC_FACILITY'
  | 'VERIFIED_FIELD_UPDATE';

export type CommunityVerificationLabel =
  | 'AWAITING_REVIEW'
  | 'UNDER_VERIFICATION'
  | 'CONFIRMED'
  | 'PARTIALLY_CONFIRMED'
  | 'UNCONFIRMED'
  | 'REJECTED';

export interface SessionUser {
  userId: string;
  displayName: string;
  role: UserRole;
  emailVerified?: boolean;
  emailMasked?: string;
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
  isSimulation: boolean;
  impactedRegionsCount: number;
  verifiedNeedsCount: number;
  confirmedDeliveriesCount: number;
  pendingVerificationCount: number;
  updatedAt: string;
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
  statusLabel: 'Belum cukup data' | 'Terpenuhi' | 'Sebagian Terpenuhi' | 'Belum Terpenuhi';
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

export interface DisasterIncidentDTO {
  id: string;
  title: string;
  category: IncidentCategory;
  categoryLabel: string;
  occurredAt: string;
  coordinates: [number, number];
  locationText: string;
  provinceCode?: string;
  regionCode?: string;
  precisionLabel: string;
  severity: 'high' | 'medium' | 'low';
  summary: string;
  metrics?: {
    magnitude?: number;
    depth?: string;
    eventStatus?: string;
  };
  source?: {
    title: string;
    publisher?: string;
    url?: string;
  };
}

export interface DisasterEventDetailDTO {
  event: DisasterEventSummaryDTO;
  impacts: Array<{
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
    sourceUrl?: string;
    updatedAt: string;
  }>;
  reconciliation: AidReconciliationSummaryDTO;
  timeline: Array<{
    id: string;
    timestamp: string;
    kind: string;
    title: string;
    detail: string;
    statusLabel: string;
    sourceName?: string;
    sourceUrl?: string;
    isSimulation?: boolean;
  }>;
}

export interface AidNeedDTO {
  id: string;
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
  reportedAt: string;
  verificationStatus: AidVerificationStatus;
  latestReviewNotes?: string;
  evidenceCount?: number;
  evidences?: Array<{ id: string; fileName: string; evidenceType: string }>;
  updatedAt: string;
}

export interface AidDeliveryDTO {
  id: string;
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
  verificationStatus: AidVerificationStatus;
  latestReviewNotes?: string;
  evidenceCount?: number;
  evidences?: Array<{ id: string; fileName: string; evidenceType: string }>;
  updatedAt: string;
}

export interface AidVerificationRecordDTO {
  id: string;
  targetType: 'AID_NEED' | 'AID_DELIVERY';
  needId?: string;
  deliveryId?: string;
  verifierRole: UserRole;
  previousStatus: AidVerificationStatus;
  newStatus: AidVerificationStatus;
  notes: string;
  verifiedAt: string;
}

export interface AidVerificationQueueDTO {
  needs: AidNeedDTO[];
  deliveries: AidDeliveryDTO[];
  auditTrail: AidVerificationRecordDTO[];
}

export interface EvidencePhotoAttachment {
  uri: string;
  fileName: string;
  mimeType: string;
}

export const AID_DELIVERY_STAGE_LABELS: Record<AidDeliveryStage, string> = {
  PLEDGED: 'Dijanjikan (Belum Diterima)',
  IN_TRANSIT: 'Dalam Perjalanan',
  CONFIRMED_RECEIVED: 'Terkonfirmasi Diterima',
};

export interface PublicCommunityReportDTO {
  id: string;
  category: CommunityReportCategory;
  title: string;
  description: string;
  provinceCode: string;
  provinceName: string;
  regencyName: string;
  districtName?: string;
  villageName?: string;
  moderationStatus?: string;
  verificationLabel: CommunityVerificationLabel;
  submittedAt: string;
  publishedAt?: string;
  verificationSummary?: string;
}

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

export const COMMUNITY_CATEGORY_LABELS: Record<CommunityReportCategory, string> = {
  DISASTER_CONDITION: 'Kondisi Bencana Lapangan',
  INFRASTRUCTURE_DAMAGE: 'Kerusakan Infrastruktur',
  ROAD_ACCESS: 'Kondisi Jalan & Akses',
  EVACUATION_SHELTER: 'Evakuasi & Posko',
  COMMUNITY_NEEDS: 'Kebutuhan Warga',
  PUBLIC_FACILITY: 'Fasilitas Umum',
  VERIFIED_FIELD_UPDATE: 'Pembaruan Lapangan',
};
