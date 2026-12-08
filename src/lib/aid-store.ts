import crypto from 'crypto';
import type { Prisma } from '@prisma/client';
import {
  normalizeAidItemKey,
  normalizeAidUnit,
  reconcileAidRecords,
} from '@/lib/aid-reconciliation';
import {
  detectAidRecordAnomalies,
  evaluateSourceFreshness,
} from '@/lib/data-quality';
import { validateEvidenceUpload } from '@/lib/evidence-validation';
import { stripImageMetadataForPrivacy } from '@/lib/image-privacy';
import { getProvinceByCode } from '@/lib/indonesian-admin-codes';
import { getPrivateObject, putPrivateObject } from '@/lib/object-storage';
import { isDbCircuitOpen, prisma } from '@/lib/prisma';
import {
  assertEvidenceAccess,
  assertNotSelfApproval,
  type SessionUser,
} from '@/lib/session-auth';
import { isSafePublicHttpUrl } from '@/lib/security';
import {
  DISASTER_TYPE_LABELS,
  type AidCategory,
  type AidDeliveryDTO,
  type AidDeliveryStage,
  type AidEvidenceDTO,
  type AidEvidencePrivacy,
  type AidNeedDTO,
  type AidPriority,
  type AidReconciliationSummaryDTO,
  type AidTargetType,
  type AidVerificationRecordDTO,
  type AidVerificationStatus,
  type DisasterEventDetailDTO,
  type DisasterEventSummaryDTO,
  type DisasterTimelineEntryDTO,
} from '@/types/aid';
import type { UserRole } from '@/types/auth';
import type { PublicStatus, SourceCategory } from '@/types/map';

interface InternalAidNeed extends AidNeedDTO {
  reportedByUserId: string;
  regionId?: string;
}

interface InternalAidDelivery extends AidDeliveryDTO {
  reportedByUserId: string;
  regionId?: string;
}

interface InternalAidEvidence extends AidEvidenceDTO {
  storageKey: string;
  uploadedByUserId: string;
}

interface InternalVerificationRecord extends AidVerificationRecordDTO {
  verifierId: string;
}

interface MemoryEventStub {
  id: string;
  name: string;
  type: string;
  nature: 'GEOLOGICAL' | 'ENVIRONMENTAL';
  occurredAt: string;
  endedAt?: string;
  description?: string;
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
    sourceCategory?: SourceCategory;
    sourceUrl?: string;
    updatedAt: string;
  }>;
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
}

let memoryTestMode = false;
const memEvents = new Map<string, MemoryEventStub>();
const memNeeds = new Map<string, InternalAidNeed>();
const memDeliveries = new Map<string, InternalAidDelivery>();
const memEvidences = new Map<string, InternalAidEvidence>();
const memVerifications: InternalVerificationRecord[] = [];
const memEvidenceBuffers = new Map<string, Buffer>();

export function resetAidStoreForTests(seedEvents?: MemoryEventStub[]): void {
  memoryTestMode = true;
  memEvents.clear();
  memNeeds.clear();
  memDeliveries.clear();
  memEvidences.clear();
  memVerifications.length = 0;
  memEvidenceBuffers.clear();

  const defaults: MemoryEventStub[] = seedEvents ?? [
    {
      id: 'evt_ntt_test_2026',
      name: 'Gempabumi Flores NTT Agustus 2026',
      type: 'EARTHQUAKE',
      nature: 'GEOLOGICAL',
      occurredAt: '2026-08-15T04:58:00.000Z',
      description: 'Kejadian uji gempabumi Flores NTT berdasarkan data BNPB.',
      impacts: [
        {
          id: 'imp_5308',
          regionCode: '5308',
          regionName: 'Kabupaten Flores Timur',
          regionLevel: 'REGENCY_CITY',
          status: 'AKSES_TERISOLIR',
          affectedCount: 1200,
          displacedCount: 450,
          damagedHouses: 180,
          notes: 'Ruas jalan terdampak longsor pascagempa.',
          sourceTitle: 'BNPB Geoportal NTT 2026',
          sourcePublisher: 'BNPB',
          sourceCategory: 'OFFICIAL',
          updatedAt: '2026-08-16T08:00:00.000Z',
        },
      ],
      stats: [],
    },
  ];

  for (const ev of defaults) {
    memEvents.set(ev.id, ev);
  }
}

function shouldUseAidDb(): boolean {
  return !memoryTestMode && Boolean(process.env.DATABASE_URL?.trim()) && !isDbCircuitOpen();
}

function clampPagination(page?: number, limit?: number): { page: number; limit: number } {
  const safePage =
    typeof page === 'number' && Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
  const safeLimit =
    typeof limit === 'number' && Number.isFinite(limit)
      ? Math.min(50, Math.max(1, Math.floor(limit)))
      : 20;
  return { page: safePage, limit: safeLimit };
}

function formatCentroidCoord(centroid: unknown): [number, number] | null {
  if (!centroid || typeof centroid !== 'object') return null;
  const c = centroid as { coordinates?: number[]; lng?: number; lat?: number };
  if (Array.isArray(c.coordinates) && c.coordinates.length >= 2) {
    return [c.coordinates[0], c.coordinates[1]];
  }
  if (typeof c.lng === 'number' && typeof c.lat === 'number') {
    return [c.lng, c.lat];
  }
  return null;
}

function toPublicNeedDto(
  need: InternalAidNeed,
  allEvidences: InternalAidEvidence[]
): AidNeedDTO {
  const linked = allEvidences.filter((e) => e.needId === need.id);
  const publicEvidences =
    need.verificationStatus === 'VERIFIED'
      ? linked
          .filter((e) => e.privacyLevel === 'PUBLIC_REDACTED')
          .map((e) => ({
            id: e.id,
            targetType: e.targetType,
            needId: e.needId,
            fileName: e.fileName,
            mimeType: e.mimeType,
            sizeBytes: e.sizeBytes,
            sha256: e.sha256,
            evidenceType: e.evidenceType,
            description: e.description,
            privacyLevel: e.privacyLevel,
            uploadedAt: e.uploadedAt,
          }))
      : [];

  return {
    id: need.id,
    disasterEventId: need.disasterEventId,
    regionCode: need.regionCode,
    regionName: need.regionName,
    category: need.category,
    itemName: need.itemName,
    normalizedItemKey: need.normalizedItemKey,
    quantity: need.quantity,
    unit: need.unit,
    normalizedUnit: need.normalizedUnit,
    priority: need.priority,
    description: need.description,
    sourceName: need.sourceName,
    sourceUrl: need.sourceUrl,
    isSimulation: need.isSimulation,
    reportedByName: need.reportedByName,
    reportedAt: need.reportedAt,
    verificationStatus: need.verificationStatus,
    updatedAt: need.updatedAt,
    evidenceCount: linked.length,
    publicEvidences,
  };
}

function toPublicDeliveryDto(
  delivery: InternalAidDelivery,
  allEvidences: InternalAidEvidence[]
): AidDeliveryDTO {
  const linked = allEvidences.filter((e) => e.deliveryId === delivery.id);
  const publicEvidences =
    delivery.verificationStatus === 'VERIFIED'
      ? linked
          .filter((e) => e.privacyLevel === 'PUBLIC_REDACTED')
          .map((e) => ({
            id: e.id,
            targetType: e.targetType,
            deliveryId: e.deliveryId,
            fileName: e.fileName,
            mimeType: e.mimeType,
            sizeBytes: e.sizeBytes,
            sha256: e.sha256,
            evidenceType: e.evidenceType,
            description: e.description,
            privacyLevel: e.privacyLevel,
            uploadedAt: e.uploadedAt,
          }))
      : [];

  return {
    id: delivery.id,
    disasterEventId: delivery.disasterEventId,
    regionCode: delivery.regionCode,
    regionName: delivery.regionName,
    category: delivery.category,
    itemName: delivery.itemName,
    normalizedItemKey: delivery.normalizedItemKey,
    quantity: delivery.quantity,
    unit: delivery.unit,
    normalizedUnit: delivery.normalizedUnit,
    deliveryStage: delivery.deliveryStage,
    deliveryDate: delivery.deliveryDate,
    receivedDate: delivery.receivedDate,
    recipientDescription: delivery.recipientDescription,
    providerName: delivery.providerName,
    sourceUrl: delivery.sourceUrl,
    isSimulation: delivery.isSimulation,
    reportedByName: delivery.reportedByName,
    verificationStatus: delivery.verificationStatus,
    updatedAt: delivery.updatedAt,
    evidenceCount: linked.length,
    publicEvidences,
  };
}

export async function listDisasterEventsWithSummary(options?: {
  includeSimulation?: boolean;
  page?: number;
  limit?: number;
}): Promise<{
  events: DisasterEventSummaryDTO[];
  pagination: { page: number; limit: number; totalCount: number; totalPages: number; hasMore: boolean };
}> {
  const includeSim = Boolean(options?.includeSimulation);
  const { page, limit } = clampPagination(options?.page, options?.limit);

  if (shouldUseAidDb()) {
    try {
      const [totalCount, rows] = await Promise.all([
        prisma.disasterEvent.count(),
        prisma.disasterEvent.findMany({
          orderBy: { occurredAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
          include: {
            impacts: {
              select: {
                region: { select: { code: true } },
              },
            },
            _count: {
              select: {
                impacts: true,
                stats: true,
              },
            },
            aidNeeds: {
              where: includeSim
                ? { verificationStatus: 'VERIFIED' }
                : { verificationStatus: 'VERIFIED', isSimulation: false },
              select: { id: true, isSimulation: true },
            },
            aidDeliveries: {
              where: includeSim
                ? { verificationStatus: 'VERIFIED', deliveryStage: 'CONFIRMED_RECEIVED' }
                : {
                    verificationStatus: 'VERIFIED',
                    deliveryStage: 'CONFIRMED_RECEIVED',
                    isSimulation: false,
                  },
              select: { id: true, isSimulation: true },
            },
          },
        }),
      ]);

      const events: DisasterEventSummaryDTO[] = rows.map((r) => {
        const provSet = new Set<string>();
        for (const imp of r.impacts) {
          if (imp.region?.code && imp.region.code.length >= 2) {
            provSet.add(imp.region.code.slice(0, 2));
          }
        }
        const hasSim =
          r.aidNeeds.some((n) => n.isSimulation) || r.aidDeliveries.some((d) => d.isSimulation);

        return {
          id: r.id,
          name: r.name,
          type: r.type,
          typeLabel: DISASTER_TYPE_LABELS[r.type] ?? r.type,
          nature: r.nature,
          occurredAt: r.occurredAt.toISOString(),
          endedAt: r.endedAt ? r.endedAt.toISOString() : undefined,
          description: r.description ?? undefined,
          impactedRegionsCount: r._count.impacts,
          statsCount: r._count.stats,
          verifiedNeedsCount: r.aidNeeds.length,
          confirmedDeliveriesCount: r.aidDeliveries.length,
          provinceCodes: Array.from(provSet),
          hasSimulationData: hasSim,
        };
      });

      const totalPages = Math.max(1, Math.ceil(totalCount / limit));
      return {
        events,
        pagination: {
          page,
          limit,
          totalCount,
          totalPages,
          hasMore: page * limit < totalCount,
        },
      };
    } catch {
      // Fallback cleanly to memory store if DB throws
    }
  }

  const allEvents = Array.from(memEvents.values()).sort((a, b) =>
    b.occurredAt.localeCompare(a.occurredAt)
  );
  const totalCount = allEvents.length;
  const sliced = allEvents.slice((page - 1) * limit, page * limit);
  const events: DisasterEventSummaryDTO[] = sliced.map((ev) => {
    const provSet = new Set(ev.impacts.map((i) => i.regionCode.slice(0, 2)));
    const needs = Array.from(memNeeds.values()).filter(
      (n) => n.disasterEventId === ev.id && n.verificationStatus === 'VERIFIED' && (includeSim || !n.isSimulation)
    );
    const deliveries = Array.from(memDeliveries.values()).filter(
      (d) =>
        d.disasterEventId === ev.id &&
        d.verificationStatus === 'VERIFIED' &&
        d.deliveryStage === 'CONFIRMED_RECEIVED' &&
        (includeSim || !d.isSimulation)
    );
    return {
      id: ev.id,
      name: ev.name,
      type: ev.type,
      typeLabel: DISASTER_TYPE_LABELS[ev.type] ?? ev.type,
      nature: ev.nature,
      occurredAt: ev.occurredAt,
      endedAt: ev.endedAt,
      description: ev.description,
      impactedRegionsCount: ev.impacts.length,
      statsCount: ev.stats.length,
      verifiedNeedsCount: needs.length,
      confirmedDeliveriesCount: deliveries.length,
      provinceCodes: Array.from(provSet),
      hasSimulationData:
        needs.some((n) => n.isSimulation) || deliveries.some((d) => d.isSimulation),
    };
  });

  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  return {
    events,
    pagination: {
      page,
      limit,
      totalCount,
      totalPages,
      hasMore: page * limit < totalCount,
    },
  };
}

export async function getDisasterEventDetailWithTimeline(
  eventId: string,
  options?: { includeSimulation?: boolean }
): Promise<DisasterEventDetailDTO | null> {
  const includeSim = Boolean(options?.includeSimulation);

  if (shouldUseAidDb()) {
    try {
      const event = await prisma.disasterEvent.findUnique({
        where: { id: eventId },
        include: {
          impacts: {
            include: {
              region: { select: { code: true, name: true, level: true } },
              source: { select: { title: true, publisher: true, category: true, url: true, accessDate: true } },
            },
            orderBy: { affectedCount: 'desc' },
          },
          stats: {
            include: {
              region: { select: { name: true } },
              source: { select: { title: true, publisher: true, category: true, url: true, accessDate: true } },
            },
            orderBy: { asOfDate: 'desc' },
          },
          aidNeeds: {
            where: includeSim ? undefined : { isSimulation: false },
            include: { evidences: true, verifications: true },
            orderBy: { reportedAt: 'desc' },
          },
          aidDeliveries: {
            where: includeSim ? undefined : { isSimulation: false },
            include: { evidences: true, verifications: true },
            orderBy: { deliveryDate: 'desc' },
          },
        },
      });

      if (!event) return null;

      const provCodes = Array.from(
        new Set(
          event.impacts
            .map((i) => i.region.code.slice(0, 2))
            .filter((c) => c.length === 2)
        )
      );

      const approvedReports =
        provCodes.length > 0
          ? await prisma.communityReport.findMany({
              where: {
                moderationStatus: 'APPROVED',
                provinceCode: { in: provCodes },
              },
              orderBy: { publishedAt: 'desc' },
              take: 15,
            })
          : [];

      const needDtos: AidNeedDTO[] = event.aidNeeds.map((n) => ({
        id: n.id,
        disasterEventId: n.disasterEventId,
        regionCode: n.regionCode,
        regionName: n.regionName,
        category: n.category,
        itemName: n.itemName,
        normalizedItemKey: n.normalizedItemKey,
        quantity: n.quantity,
        unit: n.unit,
        normalizedUnit: n.normalizedUnit,
        priority: n.priority,
        description: n.description,
        sourceName: n.sourceName,
        sourceUrl: n.sourceUrl ?? undefined,
        isSimulation: n.isSimulation,
        reportedByName: n.reportedByName,
        reportedAt: n.reportedAt.toISOString(),
        verificationStatus: n.verificationStatus,
        updatedAt: n.updatedAt.toISOString(),
        evidenceCount: n.evidences.length,
        publicEvidences:
          n.verificationStatus === 'VERIFIED'
            ? n.evidences
                .filter((e) => e.privacyLevel === 'PUBLIC_REDACTED')
                .map((e) => ({
                  id: e.id,
                  targetType: e.targetType,
                  needId: e.needId ?? undefined,
                  fileName: e.fileName,
                  mimeType: e.mimeType,
                  sizeBytes: e.sizeBytes,
                  sha256: e.sha256,
                  evidenceType: e.evidenceType,
                  description: e.description ?? undefined,
                  privacyLevel: e.privacyLevel,
                  uploadedAt: e.uploadedAt.toISOString(),
                }))
            : [],
      }));

      const deliveryDtos: AidDeliveryDTO[] = event.aidDeliveries.map((d) => ({
        id: d.id,
        disasterEventId: d.disasterEventId,
        regionCode: d.regionCode,
        regionName: d.regionName,
        category: d.category,
        itemName: d.itemName,
        normalizedItemKey: d.normalizedItemKey,
        quantity: d.quantity,
        unit: d.unit,
        normalizedUnit: d.normalizedUnit,
        deliveryStage: d.deliveryStage,
        deliveryDate: d.deliveryDate.toISOString(),
        receivedDate: d.receivedDate ? d.receivedDate.toISOString() : undefined,
        recipientDescription: d.recipientDescription,
        providerName: d.providerName,
        sourceUrl: d.sourceUrl ?? undefined,
        isSimulation: d.isSimulation,
        reportedByName: d.reportedByName,
        verificationStatus: d.verificationStatus,
        updatedAt: d.updatedAt.toISOString(),
        evidenceCount: d.evidences.length,
        publicEvidences:
          d.verificationStatus === 'VERIFIED'
            ? d.evidences
                .filter((e) => e.privacyLevel === 'PUBLIC_REDACTED')
                .map((e) => ({
                  id: e.id,
                  targetType: e.targetType,
                  deliveryId: e.deliveryId ?? undefined,
                  fileName: e.fileName,
                  mimeType: e.mimeType,
                  sizeBytes: e.sizeBytes,
                  sha256: e.sha256,
                  evidenceType: e.evidenceType,
                  description: e.description ?? undefined,
                  privacyLevel: e.privacyLevel,
                  uploadedAt: e.uploadedAt.toISOString(),
                }))
            : [],
      }));

      const reconciliation = reconcileAidRecords({
        needs: needDtos,
        deliveries: deliveryDtos,
        includeSimulation: includeSim,
      });

      const anomalies = detectAidRecordAnomalies({
        needs: needDtos,
        deliveries: deliveryDtos,
      });

      const timeline: DisasterTimelineEntryDTO[] = [
        {
          id: `tl_evt_${event.id}`,
          occurredAt: event.occurredAt.toISOString(),
          kind: 'EVENT_DETECTED',
          title: `Kejadian Terdeteksi: ${event.name}`,
          description:
            event.description ??
            `Kejadian ${DISASTER_TYPE_LABELS[event.type] ?? event.type} tercatat pada sistem ResQMap.`,
          sourceName: event.impacts[0]?.source?.publisher ?? 'BNPB / BMKG',
          sourceUrl: event.impacts[0]?.source?.url ?? undefined,
          verificationStatus: 'VERIFIED',
        },
      ];

      for (const imp of event.impacts.slice(0, 12)) {
        if (!imp.source) continue;
        timeline.push({
          id: `tl_imp_${imp.id}`,
          occurredAt: imp.updatedAt.toISOString(),
          kind: 'OFFICIAL_IMPACT',
          title: `Dampak Resmi di ${imp.region.name}`,
          description: [
            imp.affectedCount ? `Terdampak: ${imp.affectedCount.toLocaleString('id-ID')} jiwa` : null,
            imp.displacedCount ? `Mengungsi: ${imp.displacedCount.toLocaleString('id-ID')} jiwa` : null,
            imp.damagedHouses ? `Rumah rusak: ${imp.damagedHouses.toLocaleString('id-ID')} unit` : null,
            imp.notes ? imp.notes.replace(/\s*[●•·]\s*/g, ' — ') : null,
          ]
            .filter(Boolean)
            .join(' | '),
          sourceName: imp.source.publisher ?? imp.source.title,
          sourceUrl: imp.source.url ?? undefined,
          regionName: imp.region.name,
          verificationStatus: 'VERIFIED',
        });
      }

      for (const n of event.aidNeeds) {
        if (n.verificationStatus === 'REJECTED') continue;
        timeline.push({
          id: `tl_need_${n.id}`,
          occurredAt: n.reportedAt.toISOString(),
          kind: 'NEED_REPORTED',
          title: `Kebutuhan Tercatat: ${n.itemName} (${n.quantity} ${n.unit})`,
          description: n.description,
          sourceName: n.sourceName,
          sourceUrl: n.sourceUrl ?? undefined,
          regionName: n.regionName,
          verificationStatus: n.verificationStatus === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED',
          isSimulation: n.isSimulation,
        });
        for (const v of n.verifications) {
          timeline.push({
            id: `tl_ver_need_${v.id}`,
            occurredAt: v.verifiedAt.toISOString(),
            kind: 'VERIFICATION',
            title: `Verifikasi Kebutuhan "${n.itemName}" → ${v.newStatus}`,
            description: v.notes,
            sourceName: `Petugas ${v.verifierRole === 'ADMIN' ? 'Administrator' : 'Verifikator'} ResQMap`,
            regionName: n.regionName,
            verificationStatus:
              v.newStatus === 'VERIFIED'
                ? 'VERIFIED'
                : v.newStatus === 'REJECTED'
                  ? 'REJECTED'
                  : 'UNVERIFIED',
            isSimulation: n.isSimulation,
          });
        }
      }

      for (const d of event.aidDeliveries) {
        if (d.verificationStatus === 'REJECTED') continue;
        timeline.push({
          id: `tl_del_${d.id}`,
          occurredAt: (d.receivedDate ?? d.deliveryDate).toISOString(),
          kind: 'AID_CONFIRMED',
          title: `${
            d.deliveryStage === 'CONFIRMED_RECEIVED'
              ? 'Bantuan Diterima'
              : d.deliveryStage === 'IN_TRANSIT'
                ? 'Bantuan Dalam Perjalanan'
                : 'Bantuan Dijanjikan'
          }: ${d.itemName} (${d.quantity} ${d.unit})`,
          description: d.recipientDescription,
          sourceName: d.providerName,
          sourceUrl: d.sourceUrl ?? undefined,
          regionName: d.regionName,
          verificationStatus: d.verificationStatus === 'VERIFIED' ? 'VERIFIED' : 'UNVERIFIED',
          isSimulation: d.isSimulation,
        });
        for (const v of d.verifications) {
          timeline.push({
            id: `tl_ver_del_${v.id}`,
            occurredAt: v.verifiedAt.toISOString(),
            kind: 'VERIFICATION',
            title: `Verifikasi Bantuan "${d.itemName}" → ${v.newStatus}`,
            description: v.notes,
            sourceName: `Petugas ${v.verifierRole === 'ADMIN' ? 'Administrator' : 'Verifikator'} ResQMap`,
            regionName: d.regionName,
            verificationStatus:
              v.newStatus === 'VERIFIED'
                ? 'VERIFIED'
                : v.newStatus === 'REJECTED'
                  ? 'REJECTED'
                  : 'UNVERIFIED',
            isSimulation: d.isSimulation,
          });
        }
      }

      for (const rep of approvedReports) {
        timeline.push({
          id: `tl_com_${rep.id}`,
          occurredAt: (rep.publishedAt ?? rep.submittedAt).toISOString(),
          kind: 'COMMUNITY_REPORT',
          title: `Laporan Masyarakat Terverifikasi: ${rep.title}`,
          description: rep.description.slice(0, 200),
          sourceName: `Laporan Komunitas Terverifikasi (${rep.regencyName})`,
          regionName: `${rep.regencyName}, ${rep.provinceName}`,
          verificationStatus: 'VERIFIED',
        });
      }

      timeline.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));

      const latestAccess = event.impacts
        .map((i) => i.source?.accessDate)
        .filter((d): d is Date => Boolean(d))
        .sort((a, b) => b.getTime() - a.getTime())[0];

      const verifiedNeedsCount = needDtos.filter((n) => n.verificationStatus === 'VERIFIED').length;
      const confirmedDeliveriesCount = deliveryDtos.filter(
        (d) => d.verificationStatus === 'VERIFIED' && d.deliveryStage === 'CONFIRMED_RECEIVED'
      ).length;

      return {
        event: {
          id: event.id,
          name: event.name,
          type: event.type,
          typeLabel: DISASTER_TYPE_LABELS[event.type] ?? event.type,
          nature: event.nature,
          occurredAt: event.occurredAt.toISOString(),
          endedAt: event.endedAt ? event.endedAt.toISOString() : undefined,
          description: event.description ?? undefined,
          impactedRegionsCount: event.impacts.length,
          statsCount: event.stats.length,
          verifiedNeedsCount,
          confirmedDeliveriesCount,
          provinceCodes: provCodes,
          hasSimulationData:
            needDtos.some((n) => n.isSimulation) || deliveryDtos.some((d) => d.isSimulation),
        },
        impacts: event.impacts.map((imp) => ({
          id: imp.id,
          regionCode: imp.region.code,
          regionName: imp.region.name,
          regionLevel: imp.region.level,
          status: imp.status ?? undefined,
          affectedCount: imp.affectedCount ?? undefined,
          displacedCount: imp.displacedCount ?? undefined,
          injuredCount: imp.injuredCount ?? undefined,
          fatalitiesCount: imp.fatalitiesCount ?? undefined,
          damagedHouses: imp.damagedHouses ?? undefined,
          notes: imp.notes ?? undefined,
          sourceTitle: imp.source?.title,
          sourcePublisher: imp.source?.publisher ?? undefined,
          sourceCategory: imp.source?.category,
          sourceUrl: imp.source?.url ?? undefined,
          updatedAt: imp.updatedAt.toISOString(),
        })),
        stats: event.stats.map((st) => ({
          id: st.id,
          key: st.key,
          label: st.label,
          value: st.value,
          unit: st.unit ?? undefined,
          asOfDate: st.asOfDate.toISOString(),
          regionName: st.region?.name,
          source: {
            title: st.source.title,
            publisher: st.source.publisher ?? undefined,
            category: st.source.category,
            url: st.source.url ?? undefined,
          },
        })),
        needs: needDtos,
        deliveries: deliveryDtos,
        reconciliation,
        timeline,
        freshness: evaluateSourceFreshness({
          isLive: false,
          fetchedAtIso: (latestAccess ?? event.updatedAt).toISOString(),
          staleThresholdMinutes: 24 * 60,
        }),
        anomalies,
      };
    } catch {
      // Fall through to memory store
    }
  }

  const ev = memEvents.get(eventId);
  if (!ev) return null;

  const allEvs = Array.from(memEvidences.values());
  const needs = Array.from(memNeeds.values())
    .filter((n) => n.disasterEventId === eventId && (includeSim || !n.isSimulation))
    .map((n) => toPublicNeedDto(n, allEvs));
  const deliveries = Array.from(memDeliveries.values())
    .filter((d) => d.disasterEventId === eventId && (includeSim || !d.isSimulation))
    .map((d) => toPublicDeliveryDto(d, allEvs));

  const reconciliation = reconcileAidRecords({
    needs,
    deliveries,
    includeSimulation: includeSim,
  });

  const timelineEntries: DisasterTimelineEntryDTO[] = [
    {
      id: `tl_evt_${ev.id}`,
      occurredAt: ev.occurredAt,
      kind: 'EVENT_DETECTED',
      title: `Kejadian Terdeteksi: ${ev.name}`,
      description: ev.description ?? 'Kejadian bencana tercatat pada ResQMap.',
      sourceName: ev.impacts[0]?.sourcePublisher ?? 'BNPB / BMKG',
      verificationStatus: 'VERIFIED',
    },
    ...ev.impacts.map((imp) => ({
      id: `tl_imp_${imp.id}`,
      occurredAt: imp.updatedAt,
      kind: 'OFFICIAL_IMPACT' as const,
      title: `Dampak Resmi di ${imp.regionName}`,
      description: imp.notes ?? 'Pembaruan dampak wilayah resmi.',
      sourceName: imp.sourcePublisher ?? imp.sourceTitle ?? 'BNPB',
      regionName: imp.regionName,
      verificationStatus: 'VERIFIED' as const,
    })),
    ...needs
      .filter((n) => n.verificationStatus !== 'REJECTED')
      .map((n) => ({
        id: `tl_need_${n.id}`,
        occurredAt: n.reportedAt,
        kind: 'NEED_REPORTED' as const,
        title: `Kebutuhan: ${n.itemName} (${n.quantity} ${n.unit})`,
        description: n.description,
        sourceName: n.sourceName,
        regionName: n.regionName,
        verificationStatus: n.verificationStatus === 'VERIFIED' ? ('VERIFIED' as const) : ('UNVERIFIED' as const),
        isSimulation: n.isSimulation,
      })),
    ...deliveries
      .filter((d) => d.verificationStatus !== 'REJECTED')
      .map((d) => ({
        id: `tl_del_${d.id}`,
        occurredAt: d.receivedDate ?? d.deliveryDate,
        kind: 'AID_CONFIRMED' as const,
        title: `Bantuan (${d.deliveryStage}): ${d.itemName} (${d.quantity} ${d.unit})`,
        description: d.recipientDescription,
        sourceName: d.providerName,
        regionName: d.regionName,
        verificationStatus: d.verificationStatus === 'VERIFIED' ? ('VERIFIED' as const) : ('UNVERIFIED' as const),
        isSimulation: d.isSimulation,
      })),
  ];
  const timeline: DisasterTimelineEntryDTO[] = timelineEntries.sort((a, b) =>
    a.occurredAt.localeCompare(b.occurredAt)
  );

  return {
    event: {
      id: ev.id,
      name: ev.name,
      type: ev.type,
      typeLabel: DISASTER_TYPE_LABELS[ev.type] ?? ev.type,
      nature: ev.nature,
      occurredAt: ev.occurredAt,
      endedAt: ev.endedAt,
      description: ev.description,
      impactedRegionsCount: ev.impacts.length,
      statsCount: ev.stats.length,
      verifiedNeedsCount: needs.filter((n) => n.verificationStatus === 'VERIFIED').length,
      confirmedDeliveriesCount: deliveries.filter(
        (d) => d.verificationStatus === 'VERIFIED' && d.deliveryStage === 'CONFIRMED_RECEIVED'
      ).length,
      provinceCodes: Array.from(new Set(ev.impacts.map((i) => i.regionCode.slice(0, 2)))),
      hasSimulationData:
        needs.some((n) => n.isSimulation) || deliveries.some((d) => d.isSimulation),
    },
    impacts: ev.impacts,
    stats: ev.stats,
    needs,
    deliveries,
    reconciliation,
    timeline,
    freshness: evaluateSourceFreshness({
      isLive: false,
      fetchedAtIso: ev.occurredAt,
      staleThresholdMinutes: 24 * 60,
    }),
    anomalies: detectAidRecordAnomalies({ needs, deliveries }),
  };
}

export async function createAidNeed(input: {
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
  sourceUrl?: string;
  isSimulation?: boolean;
  reportedByUserId: string;
  reportedByName: string;
}): Promise<
  | { ok: true; need: AidNeedDTO }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!Number.isFinite(input.quantity) || input.quantity <= 0 || input.quantity > 10_000_000) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_QUANTITY',
      message: 'Jumlah kebutuhan harus berupa angka positif yang masuk akal.',
    };
  }

  const normalizedItemKey = normalizeAidItemKey(input.itemName);
  const normalizedUnit = normalizeAidUnit(input.unit);
  if (!normalizedItemKey || !normalizedUnit) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Nama barang dan satuan wajib diisi dengan format yang jelas.',
    };
  }

  if (input.sourceUrl && !isSafePublicHttpUrl(input.sourceUrl)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SOURCE_URL',
      message: 'Tautan sumber harus menggunakan URL http/https publik yang valid.',
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();

  if (shouldUseAidDb()) {
    try {
      const event = await prisma.disasterEvent.findUnique({
        where: { id: input.disasterEventId },
        select: { id: true },
      });
      if (!event) {
        return {
          ok: false,
          status: 404,
          code: 'EVENT_NOT_FOUND',
          message: 'Kejadian bencana tidak ditemukan di basis data.',
        };
      }

      const duplicateCutoff = new Date(now.getTime() - 10 * 60_000);
      const duplicate = await prisma.aidNeed.findFirst({
        where: {
          disasterEventId: input.disasterEventId,
          regionCode: input.regionCode.trim(),
          category: input.category,
          normalizedItemKey,
          normalizedUnit,
          quantity: input.quantity,
          reportedByUserId: input.reportedByUserId,
          createdAt: { gte: duplicateCutoff },
        },
      });
      if (duplicate) {
        return {
          ok: false,
          status: 409,
          code: 'DUPLICATE_NEED_SUBMISSION',
          message: 'Catatan kebutuhan yang sama baru saja dikirimkan dalam 10 menit terakhir.',
        };
      }

      const regionRow = await prisma.region.findUnique({
        where: { code: input.regionCode.trim() },
        select: { id: true, name: true },
      });

      const created = await prisma.aidNeed.create({
        data: {
          disasterEventId: input.disasterEventId,
          regionId: regionRow?.id ?? null,
          regionCode: input.regionCode.trim(),
          regionName: regionRow?.name ?? input.regionName.trim(),
          category: input.category,
          itemName: input.itemName.trim(),
          normalizedItemKey,
          quantity: input.quantity,
          unit: input.unit.trim(),
          normalizedUnit,
          priority: input.priority,
          description: input.description.trim(),
          sourceName: input.sourceName.trim(),
          sourceUrl: input.sourceUrl?.trim() || null,
          isSimulation: Boolean(input.isSimulation),
          reportedByUserId: input.reportedByUserId,
          reportedByName: input.reportedByName.trim(),
          reportedAt: now,
          verificationStatus: 'UNVERIFIED',
        },
      });

      return {
        ok: true,
        need: {
          id: created.id,
          disasterEventId: created.disasterEventId,
          regionCode: created.regionCode,
          regionName: created.regionName,
          category: created.category,
          itemName: created.itemName,
          normalizedItemKey: created.normalizedItemKey,
          quantity: created.quantity,
          unit: created.unit,
          normalizedUnit: created.normalizedUnit,
          priority: created.priority,
          description: created.description,
          sourceName: created.sourceName,
          sourceUrl: created.sourceUrl ?? undefined,
          isSimulation: created.isSimulation,
          reportedByName: created.reportedByName,
          reportedAt: created.reportedAt.toISOString(),
          verificationStatus: created.verificationStatus,
          updatedAt: created.updatedAt.toISOString(),
          evidenceCount: 0,
        },
      };
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AID_DB_UNAVAILABLE',
        message: 'Gagal menyimpan catatan kebutuhan ke database.',
      };
    }
  }

  if (!memEvents.has(input.disasterEventId)) {
    return {
      ok: false,
      status: 404,
      code: 'EVENT_NOT_FOUND',
      message: 'Kejadian bencana tidak ditemukan.',
    };
  }

  for (const existing of memNeeds.values()) {
    const ageMs = now.getTime() - new Date(existing.reportedAt).getTime();
    if (
      ageMs <= 10 * 60_000 &&
      existing.disasterEventId === input.disasterEventId &&
      existing.regionCode === input.regionCode.trim() &&
      existing.category === input.category &&
      existing.normalizedItemKey === normalizedItemKey &&
      existing.normalizedUnit === normalizedUnit &&
      existing.quantity === input.quantity &&
      existing.reportedByUserId === input.reportedByUserId
    ) {
      return {
        ok: false,
        status: 409,
        code: 'DUPLICATE_NEED_SUBMISSION',
        message: 'Catatan kebutuhan yang sama baru saja dikirimkan dalam 10 menit terakhir.',
      };
    }
  }

  const record: InternalAidNeed = {
    id: `need_${crypto.randomUUID().slice(0, 12)}`,
    disasterEventId: input.disasterEventId,
    regionCode: input.regionCode.trim(),
    regionName: input.regionName.trim(),
    category: input.category,
    itemName: input.itemName.trim(),
    normalizedItemKey,
    quantity: input.quantity,
    unit: input.unit.trim(),
    normalizedUnit,
    priority: input.priority,
    description: input.description.trim(),
    sourceName: input.sourceName.trim(),
    sourceUrl: input.sourceUrl?.trim() || undefined,
    isSimulation: Boolean(input.isSimulation),
    reportedByUserId: input.reportedByUserId,
    reportedByName: input.reportedByName.trim(),
    reportedAt: nowIso,
    verificationStatus: 'UNVERIFIED',
    updatedAt: nowIso,
    evidenceCount: 0,
  };
  memNeeds.set(record.id, record);
  return { ok: true, need: toPublicNeedDto(record, []) };
}

export async function createAidDelivery(input: {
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
  sourceUrl?: string;
  isSimulation?: boolean;
  reportedByUserId: string;
  reportedByName: string;
}): Promise<
  | { ok: true; delivery: AidDeliveryDTO }
  | { ok: false; status: number; code: string; message: string }
> {
  if (!Number.isFinite(input.quantity) || input.quantity <= 0 || input.quantity > 10_000_000) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_QUANTITY',
      message: 'Jumlah bantuan harus berupa angka positif yang masuk akal.',
    };
  }

  const normalizedItemKey = normalizeAidItemKey(input.itemName);
  const normalizedUnit = normalizeAidUnit(input.unit);
  if (!normalizedItemKey || !normalizedUnit) {
    return {
      ok: false,
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Nama barang dan satuan wajib diisi dengan format yang jelas.',
    };
  }

  const deliveryDt = new Date(input.deliveryDate);
  if (Number.isNaN(deliveryDt.getTime())) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_DATE',
      message: 'Tanggal penyaluran tidak valid.',
    };
  }

  let receivedDt: Date | undefined;
  const now = new Date();
  if (input.deliveryStage === 'CONFIRMED_RECEIVED') {
    if (!input.receivedDate) {
      return {
        ok: false,
        status: 400,
        code: 'RECEIVED_DATE_REQUIRED',
        message: 'Tanggal penerimaan wajib diisi untuk status Terkonfirmasi Diterima.',
      };
    }
    receivedDt = new Date(input.receivedDate);
    if (Number.isNaN(receivedDt.getTime())) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_DATE',
        message: 'Tanggal penerimaan tidak valid.',
      };
    }
    if (receivedDt.getTime() > now.getTime() + 15 * 60_000) {
      return {
        ok: false,
        status: 400,
        code: 'FUTURE_TIMESTAMP',
        message: 'Tanggal penerimaan bantuan tidak boleh berada di masa depan.',
      };
    }
    if (receivedDt.getTime() < deliveryDt.getTime()) {
      return {
        ok: false,
        status: 400,
        code: 'INVALID_DATE_SEQUENCE',
        message: 'Tanggal penerimaan tidak boleh lebih awal dari tanggal penyaluran.',
      };
    }
  } else if (input.receivedDate) {
    const parsed = new Date(input.receivedDate);
    if (!Number.isNaN(parsed.getTime())) {
      receivedDt = parsed;
    }
  }

  if (input.sourceUrl && !isSafePublicHttpUrl(input.sourceUrl)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SOURCE_URL',
      message: 'Tautan sumber harus menggunakan URL http/https publik yang valid.',
    };
  }

  const nowIso = now.toISOString();

  if (shouldUseAidDb()) {
    try {
      const event = await prisma.disasterEvent.findUnique({
        where: { id: input.disasterEventId },
        select: { id: true },
      });
      if (!event) {
        return {
          ok: false,
          status: 404,
          code: 'EVENT_NOT_FOUND',
          message: 'Kejadian bencana tidak ditemukan di basis data.',
        };
      }

      const duplicateCutoff = new Date(now.getTime() - 10 * 60_000);
      const duplicate = await prisma.aidDelivery.findFirst({
        where: {
          disasterEventId: input.disasterEventId,
          regionCode: input.regionCode.trim(),
          category: input.category,
          normalizedItemKey,
          normalizedUnit,
          quantity: input.quantity,
          reportedByUserId: input.reportedByUserId,
          createdAt: { gte: duplicateCutoff },
        },
      });
      if (duplicate) {
        return {
          ok: false,
          status: 409,
          code: 'DUPLICATE_DELIVERY_SUBMISSION',
          message: 'Catatan penyaluran yang sama baru saja dikirimkan dalam 10 menit terakhir.',
        };
      }

      const regionRow = await prisma.region.findUnique({
        where: { code: input.regionCode.trim() },
        select: { id: true, name: true },
      });

      const created = await prisma.aidDelivery.create({
        data: {
          disasterEventId: input.disasterEventId,
          regionId: regionRow?.id ?? null,
          regionCode: input.regionCode.trim(),
          regionName: regionRow?.name ?? input.regionName.trim(),
          category: input.category,
          itemName: input.itemName.trim(),
          normalizedItemKey,
          quantity: input.quantity,
          unit: input.unit.trim(),
          normalizedUnit,
          deliveryStage: input.deliveryStage,
          deliveryDate: deliveryDt,
          receivedDate: receivedDt ?? null,
          recipientDescription: input.recipientDescription.trim(),
          providerName: input.providerName.trim(),
          sourceUrl: input.sourceUrl?.trim() || null,
          isSimulation: Boolean(input.isSimulation),
          reportedByUserId: input.reportedByUserId,
          reportedByName: input.reportedByName.trim(),
          verificationStatus: 'UNVERIFIED',
        },
      });

      return {
        ok: true,
        delivery: {
          id: created.id,
          disasterEventId: created.disasterEventId,
          regionCode: created.regionCode,
          regionName: created.regionName,
          category: created.category,
          itemName: created.itemName,
          normalizedItemKey: created.normalizedItemKey,
          quantity: created.quantity,
          unit: created.unit,
          normalizedUnit: created.normalizedUnit,
          deliveryStage: created.deliveryStage,
          deliveryDate: created.deliveryDate.toISOString(),
          receivedDate: created.receivedDate ? created.receivedDate.toISOString() : undefined,
          recipientDescription: created.recipientDescription,
          providerName: created.providerName,
          sourceUrl: created.sourceUrl ?? undefined,
          isSimulation: created.isSimulation,
          reportedByName: created.reportedByName,
          verificationStatus: created.verificationStatus,
          updatedAt: created.updatedAt.toISOString(),
          evidenceCount: 0,
        },
      };
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AID_DB_UNAVAILABLE',
        message: 'Gagal menyimpan catatan bantuan ke database.',
      };
    }
  }

  if (!memEvents.has(input.disasterEventId)) {
    return {
      ok: false,
      status: 404,
      code: 'EVENT_NOT_FOUND',
      message: 'Kejadian bencana tidak ditemukan.',
    };
  }

  const record: InternalAidDelivery = {
    id: `del_${crypto.randomUUID().slice(0, 12)}`,
    disasterEventId: input.disasterEventId,
    regionCode: input.regionCode.trim(),
    regionName: input.regionName.trim(),
    category: input.category,
    itemName: input.itemName.trim(),
    normalizedItemKey,
    quantity: input.quantity,
    unit: input.unit.trim(),
    normalizedUnit,
    deliveryStage: input.deliveryStage,
    deliveryDate: deliveryDt.toISOString(),
    receivedDate: receivedDt?.toISOString(),
    recipientDescription: input.recipientDescription.trim(),
    providerName: input.providerName.trim(),
    sourceUrl: input.sourceUrl?.trim() || undefined,
    isSimulation: Boolean(input.isSimulation),
    reportedByUserId: input.reportedByUserId,
    reportedByName: input.reportedByName.trim(),
    verificationStatus: 'UNVERIFIED',
    updatedAt: nowIso,
    evidenceCount: 0,
  };
  memDeliveries.set(record.id, record);
  return { ok: true, delivery: toPublicDeliveryDto(record, []) };
}

export async function uploadAidEvidence(input: {
  targetType: AidTargetType;
  targetId: string;
  evidenceType: string;
  description?: string;
  privacyLevel: AidEvidencePrivacy;
  filename: string;
  mimeType: string;
  buffer: Buffer;
  uploadedByUserId: string;
  uploaderRole: UserRole;
}): Promise<
  | { ok: true; evidence: AidEvidenceDTO }
  | { ok: false; status: number; code: string; message: string }
> {
  const fileCheck = validateEvidenceUpload({
    filename: input.filename,
    mimeType: input.mimeType,
    buffer: input.buffer,
  });
  if (!fileCheck.valid) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_EVIDENCE_FILE',
      message: fileCheck.reason ?? 'Berkas bukti tidak valid.',
    };
  }

  const stripped = stripImageMetadataForPrivacy(input.buffer, input.mimeType);
  const finalBytes = stripped.buffer;
  const sha256 = crypto.createHash('sha256').update(finalBytes).digest('hex');
  const safeName = fileCheck.sanitizedFilename ?? 'evidence.bin';
  const storageKey = `aid-evidence/${input.targetType.toLowerCase()}/${crypto.randomUUID().slice(0, 12)}-${safeName}`;
  const nowIso = new Date().toISOString();

  if (shouldUseAidDb()) {
    try {
      const parentOwnerId =
        input.targetType === 'AID_NEED'
          ? (
              await prisma.aidNeed.findUnique({
                where: { id: input.targetId },
                select: { reportedByUserId: true },
              })
            )?.reportedByUserId
          : (
              await prisma.aidDelivery.findUnique({
                where: { id: input.targetId },
                select: { reportedByUserId: true },
              })
            )?.reportedByUserId;

      if (!parentOwnerId) {
        return {
          ok: false,
          status: 404,
          code: 'TARGET_NOT_FOUND',
          message: 'Data kebutuhan atau bantuan yang dituju tidak ditemukan.',
        };
      }

      if (
        parentOwnerId !== input.uploadedByUserId &&
        input.uploaderRole !== 'MODERATOR' &&
        input.uploaderRole !== 'ADMIN'
      ) {
        return {
          ok: false,
          status: 403,
          code: 'FORBIDDEN_IDOR',
          message: 'Anda hanya dapat mengunggah bukti untuk catatan milik Anda sendiri.',
        };
      }

      const stored = await putPrivateObject({
        storageKey,
        mimeType: input.mimeType,
        bytes: finalBytes,
      });

      const created = await prisma.$transaction(async (tx) => {
        await tx.privateFileBlob.upsert({
          where: { storageKey },
          create: {
            storageKey,
            mimeType: input.mimeType,
            bytes: Uint8Array.from(stored.bytesForDbPointer),
          },
          update: {
            mimeType: input.mimeType,
            bytes: Uint8Array.from(stored.bytesForDbPointer),
          },
        });

        return tx.aidEvidence.create({
          data: {
            targetType: input.targetType,
            needId: input.targetType === 'AID_NEED' ? input.targetId : null,
            deliveryId: input.targetType === 'AID_DELIVERY' ? input.targetId : null,
            fileName: safeName,
            mimeType: input.mimeType,
            sizeBytes: finalBytes.length,
            sha256,
            storageKey,
            evidenceType: input.evidenceType.trim(),
            description: input.description?.trim() || null,
            privacyLevel: input.privacyLevel,
            uploadedByUserId: input.uploadedByUserId,
          },
        });
      });

      return {
        ok: true,
        evidence: {
          id: created.id,
          targetType: created.targetType,
          needId: created.needId ?? undefined,
          deliveryId: created.deliveryId ?? undefined,
          fileName: created.fileName,
          mimeType: created.mimeType,
          sizeBytes: created.sizeBytes,
          sha256: created.sha256,
          evidenceType: created.evidenceType,
          description: created.description ?? undefined,
          privacyLevel: created.privacyLevel,
          uploadedAt: created.uploadedAt.toISOString(),
        },
      };
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'EVIDENCE_STORAGE_ERROR',
        message: 'Gagal mengunggah dokumen bukti ke penyimpanan aman.',
      };
    }
  }

  const parentOwner =
    input.targetType === 'AID_NEED'
      ? memNeeds.get(input.targetId)?.reportedByUserId
      : memDeliveries.get(input.targetId)?.reportedByUserId;

  if (!parentOwner) {
    return {
      ok: false,
      status: 404,
      code: 'TARGET_NOT_FOUND',
      message: 'Data kebutuhan atau bantuan tidak ditemukan.',
    };
  }

  if (
    parentOwner !== input.uploadedByUserId &&
    input.uploaderRole !== 'MODERATOR' &&
    input.uploaderRole !== 'ADMIN'
  ) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_IDOR',
      message: 'Anda hanya dapat mengunggah bukti untuk catatan milik Anda sendiri.',
    };
  }

  const evId = `aev_${crypto.randomUUID().slice(0, 12)}`;
  const record: InternalAidEvidence = {
    id: evId,
    targetType: input.targetType,
    needId: input.targetType === 'AID_NEED' ? input.targetId : undefined,
    deliveryId: input.targetType === 'AID_DELIVERY' ? input.targetId : undefined,
    fileName: safeName,
    mimeType: input.mimeType,
    sizeBytes: finalBytes.length,
    sha256,
    storageKey,
    evidenceType: input.evidenceType.trim(),
    description: input.description?.trim() || undefined,
    privacyLevel: input.privacyLevel,
    uploadedByUserId: input.uploadedByUserId,
    uploadedAt: nowIso,
  };
  memEvidences.set(evId, record);
  memEvidenceBuffers.set(storageKey, finalBytes);

  return {
    ok: true,
    evidence: {
      id: record.id,
      targetType: record.targetType,
      needId: record.needId,
      deliveryId: record.deliveryId,
      fileName: record.fileName,
      mimeType: record.mimeType,
      sizeBytes: record.sizeBytes,
      sha256: record.sha256,
      evidenceType: record.evidenceType,
      description: record.description,
      privacyLevel: record.privacyLevel,
      uploadedAt: record.uploadedAt,
    },
  };
}

export async function getAidEvidenceForDownload(
  session: SessionUser | null,
  evidenceId: string
): Promise<
  | { ok: true; record: AidEvidenceDTO; bytes: Buffer }
  | { ok: false; status: number; code: string; message: string }
> {
  if (shouldUseAidDb()) {
    try {
      const ev = await prisma.aidEvidence.findUnique({
        where: { id: evidenceId },
        include: {
          need: { select: { verificationStatus: true } },
          delivery: { select: { verificationStatus: true } },
        },
      });
      if (!ev) {
        if (!session) {
          return { ok: false, status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Autentikasi diperlukan.' };
        }
        return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Bukti tidak ditemukan.' };
      }

      const parentVerified =
        ev.need?.verificationStatus === 'VERIFIED' || ev.delivery?.verificationStatus === 'VERIFIED';
      const allowPublic = ev.privacyLevel === 'PUBLIC_REDACTED' && parentVerified;
      if (!allowPublic) {
        const authCheck = assertEvidenceAccess(session, { ownerUserId: ev.uploadedByUserId });
        if (!authCheck.ok) return authCheck;
      }

      const blob = await prisma.privateFileBlob.findUnique({
        where: { storageKey: ev.storageKey },
      });
      const bytes = await getPrivateObject(ev.storageKey, blob?.bytes ?? null);
      if (!bytes) {
        return { ok: false, status: 404, code: 'BLOB_MISSING', message: 'Konten berkas bukti tidak tersedia.' };
      }

      return {
        ok: true,
        record: {
          id: ev.id,
          targetType: ev.targetType,
          needId: ev.needId ?? undefined,
          deliveryId: ev.deliveryId ?? undefined,
          fileName: ev.fileName,
          mimeType: ev.mimeType,
          sizeBytes: ev.sizeBytes,
          sha256: ev.sha256,
          evidenceType: ev.evidenceType,
          description: ev.description ?? undefined,
          privacyLevel: ev.privacyLevel,
          uploadedAt: ev.uploadedAt.toISOString(),
        },
        bytes,
      };
    } catch {
      return { ok: false, status: 503, code: 'AID_DB_UNAVAILABLE', message: 'Gagal mengakses bukti.' };
    }
  }

  const ev = memEvidences.get(evidenceId);
  if (!ev) {
    if (!session) {
      return { ok: false, status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Autentikasi diperlukan.' };
    }
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Bukti tidak ditemukan.' };
  }

  const parentVerified =
    (ev.needId && memNeeds.get(ev.needId)?.verificationStatus === 'VERIFIED') ||
    (ev.deliveryId && memDeliveries.get(ev.deliveryId)?.verificationStatus === 'VERIFIED');
  const allowPublic = ev.privacyLevel === 'PUBLIC_REDACTED' && Boolean(parentVerified);

  if (!allowPublic) {
    const authCheck = assertEvidenceAccess(session, { ownerUserId: ev.uploadedByUserId });
    if (!authCheck.ok) return authCheck;
  }

  const bytes = memEvidenceBuffers.get(ev.storageKey);
  if (!bytes) {
    return { ok: false, status: 404, code: 'BLOB_MISSING', message: 'Berkas bukti tidak tersedia.' };
  }

  return { ok: true, record: ev, bytes };
}

export async function verifyAidRecord(input: {
  targetType: AidTargetType;
  targetId: string;
  verifierId: string;
  verifierRole: UserRole;
  nextStatus: AidVerificationStatus;
  notes: string;
}): Promise<
  | { ok: true; record: AidVerificationRecordDTO; currentStatus: AidVerificationStatus }
  | { ok: false; status: number; code: string; message: string }
> {
  if (input.verifierRole !== 'MODERATOR' && input.verifierRole !== 'ADMIN') {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_ROLE',
      message: 'Hanya verifikator atau administrator yang berwenang memverifikasi catatan.',
    };
  }

  const cleanNotes = input.notes.trim();
  if (cleanNotes.length < 5) {
    return {
      ok: false,
      status: 400,
      code: 'NOTES_REQUIRED',
      message: 'Catatan verifikasi minimal 5 karakter wajib diisi untuk jejak audit.',
    };
  }

  const now = new Date();
  const nowIso = now.toISOString();

  if (shouldUseAidDb()) {
    try {
      const result = await prisma.$transaction(async (tx) => {
        if (input.targetType === 'AID_NEED') {
          const existing = await tx.aidNeed.findUnique({ where: { id: input.targetId } });
          if (!existing) {
            return { ok: false as const, status: 404, code: 'NOT_FOUND', message: 'Catatan kebutuhan tidak ditemukan.' };
          }
          const selfCheck = assertNotSelfApproval(input.verifierId, existing.reportedByUserId);
          if (!selfCheck.ok) {
            return { ok: false as const, status: selfCheck.status, code: selfCheck.code, message: selfCheck.message };
          }

          await tx.aidNeed.update({
            where: { id: existing.id },
            data: { verificationStatus: input.nextStatus },
          });

          const audit = await tx.aidVerificationRecord.create({
            data: {
              targetType: 'AID_NEED',
              needId: existing.id,
              verifierId: input.verifierId,
              verifierRole: input.verifierRole,
              previousStatus: existing.verificationStatus,
              newStatus: input.nextStatus,
              notes: cleanNotes,
              verifiedAt: now,
            },
          });

          return { ok: true as const, audit };
        }

        const existing = await tx.aidDelivery.findUnique({ where: { id: input.targetId } });
        if (!existing) {
          return { ok: false as const, status: 404, code: 'NOT_FOUND', message: 'Catatan bantuan tidak ditemukan.' };
        }
        const selfCheck = assertNotSelfApproval(input.verifierId, existing.reportedByUserId);
        if (!selfCheck.ok) {
          return { ok: false as const, status: selfCheck.status, code: selfCheck.code, message: selfCheck.message };
        }

        await tx.aidDelivery.update({
          where: { id: existing.id },
          data: { verificationStatus: input.nextStatus },
        });

        const audit = await tx.aidVerificationRecord.create({
          data: {
            targetType: 'AID_DELIVERY',
            deliveryId: existing.id,
            verifierId: input.verifierId,
            verifierRole: input.verifierRole,
            previousStatus: existing.verificationStatus,
            newStatus: input.nextStatus,
            notes: cleanNotes,
            verifiedAt: now,
          },
        });

        return { ok: true as const, audit };
      });

      if (!result.ok) {
        return result;
      }

      return {
        ok: true,
        currentStatus: result.audit.newStatus,
        record: {
          id: result.audit.id,
          targetType: result.audit.targetType,
          needId: result.audit.needId ?? undefined,
          deliveryId: result.audit.deliveryId ?? undefined,
          verifierRole: result.audit.verifierRole,
          previousStatus: result.audit.previousStatus,
          newStatus: result.audit.newStatus,
          notes: result.audit.notes,
          verifiedAt: result.audit.verifiedAt.toISOString(),
        },
      };
    } catch {
      return {
        ok: false,
        status: 503,
        code: 'AID_DB_UNAVAILABLE',
        message: 'Gagal menyimpan keputusan verifikasi ke database.',
      };
    }
  }

  if (input.targetType === 'AID_NEED') {
    const existing = memNeeds.get(input.targetId);
    if (!existing) {
      return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Catatan kebutuhan tidak ditemukan.' };
    }
    const selfCheck = assertNotSelfApproval(input.verifierId, existing.reportedByUserId);
    if (!selfCheck.ok) return selfCheck;

    const prevStatus = existing.verificationStatus;
    existing.verificationStatus = input.nextStatus;
    existing.updatedAt = nowIso;

    const audit: InternalVerificationRecord = {
      id: `aver_${crypto.randomUUID().slice(0, 12)}`,
      targetType: 'AID_NEED',
      needId: existing.id,
      verifierId: input.verifierId,
      verifierRole: input.verifierRole,
      previousStatus: prevStatus,
      newStatus: input.nextStatus,
      notes: cleanNotes,
      verifiedAt: nowIso,
    };
    memVerifications.push(audit);

    return { ok: true, currentStatus: input.nextStatus, record: audit };
  }

  const existing = memDeliveries.get(input.targetId);
  if (!existing) {
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Catatan bantuan tidak ditemukan.' };
  }
  const selfCheck = assertNotSelfApproval(input.verifierId, existing.reportedByUserId);
  if (!selfCheck.ok) return selfCheck;

  const prevStatus = existing.verificationStatus;
  existing.verificationStatus = input.nextStatus;
  existing.updatedAt = nowIso;

  const audit: InternalVerificationRecord = {
    id: `aver_${crypto.randomUUID().slice(0, 12)}`,
    targetType: 'AID_DELIVERY',
    deliveryId: existing.id,
    verifierId: input.verifierId,
    verifierRole: input.verifierRole,
    previousStatus: prevStatus,
    newStatus: input.nextStatus,
    notes: cleanNotes,
    verifiedAt: nowIso,
  };
  memVerifications.push(audit);

  return { ok: true, currentStatus: input.nextStatus, record: audit };
}

export async function listAidNeedsPaginated(filters?: {
  eventId?: string;
  regionCode?: string;
  category?: AidCategory;
  onlyVerified?: boolean;
  reportedByUserId?: string;
  includeSimulation?: boolean;
  page?: number;
  limit?: number;
}): Promise<{
  items: AidNeedDTO[];
  pagination: { page: number; limit: number; totalCount: number; totalPages: number; hasMore: boolean };
}> {
  const { page, limit } = clampPagination(filters?.page, filters?.limit);
  const includeSim = Boolean(filters?.includeSimulation);

  if (shouldUseAidDb()) {
    try {
      const where: Prisma.AidNeedWhereInput = {
        ...(filters?.eventId ? { disasterEventId: filters.eventId } : {}),
        ...(filters?.regionCode ? { regionCode: filters.regionCode } : {}),
        ...(filters?.category ? { category: filters.category } : {}),
        ...(filters?.reportedByUserId ? { reportedByUserId: filters.reportedByUserId } : {}),
        ...(filters?.onlyVerified ? { verificationStatus: 'VERIFIED' } : {}),
        ...(includeSim ? {} : { isSimulation: false }),
      };

      const [totalCount, rows] = await Promise.all([
        prisma.aidNeed.count({ where }),
        prisma.aidNeed.findMany({
          where,
          include: { evidences: true },
          orderBy: { reportedAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      const items: AidNeedDTO[] = rows.map((n) => ({
        id: n.id,
        disasterEventId: n.disasterEventId,
        regionCode: n.regionCode,
        regionName: n.regionName,
        category: n.category,
        itemName: n.itemName,
        normalizedItemKey: n.normalizedItemKey,
        quantity: n.quantity,
        unit: n.unit,
        normalizedUnit: n.normalizedUnit,
        priority: n.priority,
        description: n.description,
        sourceName: n.sourceName,
        sourceUrl: n.sourceUrl ?? undefined,
        isSimulation: n.isSimulation,
        reportedByName: n.reportedByName,
        reportedAt: n.reportedAt.toISOString(),
        verificationStatus: n.verificationStatus,
        updatedAt: n.updatedAt.toISOString(),
        evidenceCount: n.evidences.length,
        publicEvidences:
          n.verificationStatus === 'VERIFIED'
            ? n.evidences
                .filter((e) => e.privacyLevel === 'PUBLIC_REDACTED')
                .map((e) => ({
                  id: e.id,
                  targetType: e.targetType,
                  needId: e.needId ?? undefined,
                  fileName: e.fileName,
                  mimeType: e.mimeType,
                  sizeBytes: e.sizeBytes,
                  sha256: e.sha256,
                  evidenceType: e.evidenceType,
                  description: e.description ?? undefined,
                  privacyLevel: e.privacyLevel,
                  uploadedAt: e.uploadedAt.toISOString(),
                }))
            : [],
      }));

      const totalPages = Math.max(1, Math.ceil(totalCount / limit));
      return {
        items,
        pagination: { page, limit, totalCount, totalPages, hasMore: page * limit < totalCount },
      };
    } catch {
      // Fallback cleanly to memory
    }
  }

  const allEvs = Array.from(memEvidences.values());
  const filtered = Array.from(memNeeds.values())
    .filter((n) => {
      if (!includeSim && n.isSimulation) return false;
      if (filters?.eventId && n.disasterEventId !== filters.eventId) return false;
      if (filters?.regionCode && n.regionCode !== filters.regionCode) return false;
      if (filters?.category && n.category !== filters.category) return false;
      if (filters?.reportedByUserId && n.reportedByUserId !== filters.reportedByUserId) return false;
      if (filters?.onlyVerified && n.verificationStatus !== 'VERIFIED') return false;
      return true;
    })
    .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
    .map((n) => toPublicNeedDto(n, allEvs));

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  return {
    items: filtered.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, totalCount, totalPages, hasMore: page * limit < totalCount },
  };
}

export async function listAidDeliveriesPaginated(filters?: {
  eventId?: string;
  regionCode?: string;
  category?: AidCategory;
  onlyVerified?: boolean;
  reportedByUserId?: string;
  includeSimulation?: boolean;
  page?: number;
  limit?: number;
}): Promise<{
  items: AidDeliveryDTO[];
  pagination: { page: number; limit: number; totalCount: number; totalPages: number; hasMore: boolean };
}> {
  const { page, limit } = clampPagination(filters?.page, filters?.limit);
  const includeSim = Boolean(filters?.includeSimulation);

  if (shouldUseAidDb()) {
    try {
      const where: Prisma.AidDeliveryWhereInput = {
        ...(filters?.eventId ? { disasterEventId: filters.eventId } : {}),
        ...(filters?.regionCode ? { regionCode: filters.regionCode } : {}),
        ...(filters?.category ? { category: filters.category } : {}),
        ...(filters?.reportedByUserId ? { reportedByUserId: filters.reportedByUserId } : {}),
        ...(filters?.onlyVerified ? { verificationStatus: 'VERIFIED' } : {}),
        ...(includeSim ? {} : { isSimulation: false }),
      };

      const [totalCount, rows] = await Promise.all([
        prisma.aidDelivery.count({ where }),
        prisma.aidDelivery.findMany({
          where,
          include: { evidences: true },
          orderBy: { deliveryDate: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      const items: AidDeliveryDTO[] = rows.map((d) => ({
        id: d.id,
        disasterEventId: d.disasterEventId,
        regionCode: d.regionCode,
        regionName: d.regionName,
        category: d.category,
        itemName: d.itemName,
        normalizedItemKey: d.normalizedItemKey,
        quantity: d.quantity,
        unit: d.unit,
        normalizedUnit: d.normalizedUnit,
        deliveryStage: d.deliveryStage,
        deliveryDate: d.deliveryDate.toISOString(),
        receivedDate: d.receivedDate ? d.receivedDate.toISOString() : undefined,
        recipientDescription: d.recipientDescription,
        providerName: d.providerName,
        sourceUrl: d.sourceUrl ?? undefined,
        isSimulation: d.isSimulation,
        reportedByName: d.reportedByName,
        verificationStatus: d.verificationStatus,
        updatedAt: d.updatedAt.toISOString(),
        evidenceCount: d.evidences.length,
        publicEvidences:
          d.verificationStatus === 'VERIFIED'
            ? d.evidences
                .filter((e) => e.privacyLevel === 'PUBLIC_REDACTED')
                .map((e) => ({
                  id: e.id,
                  targetType: e.targetType,
                  deliveryId: e.deliveryId ?? undefined,
                  fileName: e.fileName,
                  mimeType: e.mimeType,
                  sizeBytes: e.sizeBytes,
                  sha256: e.sha256,
                  evidenceType: e.evidenceType,
                  description: e.description ?? undefined,
                  privacyLevel: e.privacyLevel,
                  uploadedAt: e.uploadedAt.toISOString(),
                }))
            : [],
      }));

      const totalPages = Math.max(1, Math.ceil(totalCount / limit));
      return {
        items,
        pagination: { page, limit, totalCount, totalPages, hasMore: page * limit < totalCount },
      };
    } catch {
      // Fallback cleanly to memory
    }
  }

  const allEvs = Array.from(memEvidences.values());
  const filtered = Array.from(memDeliveries.values())
    .filter((d) => {
      if (!includeSim && d.isSimulation) return false;
      if (filters?.eventId && d.disasterEventId !== filters.eventId) return false;
      if (filters?.regionCode && d.regionCode !== filters.regionCode) return false;
      if (filters?.category && d.category !== filters.category) return false;
      if (filters?.reportedByUserId && d.reportedByUserId !== filters.reportedByUserId) return false;
      if (filters?.onlyVerified && d.verificationStatus !== 'VERIFIED') return false;
      return true;
    })
    .sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate))
    .map((d) => toPublicDeliveryDto(d, allEvs));

  const totalCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  return {
    items: filtered.slice((page - 1) * limit, page * limit),
    pagination: { page, limit, totalCount, totalPages, hasMore: page * limit < totalCount },
  };
}

export async function getReconciliationOverview(filters?: {
  eventId?: string;
  regionCode?: string;
  category?: AidCategory;
  includeSimulation?: boolean;
}): Promise<AidReconciliationSummaryDTO> {
  const [needsRes, deliveriesRes] = await Promise.all([
    listAidNeedsPaginated({
      eventId: filters?.eventId,
      regionCode: filters?.regionCode,
      category: filters?.category,
      includeSimulation: filters?.includeSimulation,
      page: 1,
      limit: 50,
    }),
    listAidDeliveriesPaginated({
      eventId: filters?.eventId,
      regionCode: filters?.regionCode,
      category: filters?.category,
      includeSimulation: filters?.includeSimulation,
      page: 1,
      limit: 50,
    }),
  ]);

  return reconcileAidRecords({
    needs: needsRes.items,
    deliveries: deliveriesRes.items,
    includeSimulation: filters?.includeSimulation,
  });
}

export async function getAidVerificationQueue(): Promise<{
  needs: Array<AidNeedDTO & { evidences: AidEvidenceDTO[] }>;
  deliveries: Array<AidDeliveryDTO & { evidences: AidEvidenceDTO[] }>;
  auditTrail: AidVerificationRecordDTO[];
}> {
  if (shouldUseAidDb()) {
    try {
      const [needRows, deliveryRows, audits] = await Promise.all([
        prisma.aidNeed.findMany({
          include: { evidences: true },
          orderBy: { reportedAt: 'desc' },
          take: 100,
        }),
        prisma.aidDelivery.findMany({
          include: { evidences: true },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        prisma.aidVerificationRecord.findMany({
          orderBy: { verifiedAt: 'desc' },
          take: 100,
        }),
      ]);

      return {
        needs: needRows.map((n) => ({
          id: n.id,
          disasterEventId: n.disasterEventId,
          regionCode: n.regionCode,
          regionName: n.regionName,
          category: n.category,
          itemName: n.itemName,
          normalizedItemKey: n.normalizedItemKey,
          quantity: n.quantity,
          unit: n.unit,
          normalizedUnit: n.normalizedUnit,
          priority: n.priority,
          description: n.description,
          sourceName: n.sourceName,
          sourceUrl: n.sourceUrl ?? undefined,
          isSimulation: n.isSimulation,
          reportedByName: n.reportedByName,
          reportedAt: n.reportedAt.toISOString(),
          verificationStatus: n.verificationStatus,
          updatedAt: n.updatedAt.toISOString(),
          evidenceCount: n.evidences.length,
          evidences: n.evidences.map((e) => ({
            id: e.id,
            targetType: e.targetType,
            needId: e.needId ?? undefined,
            fileName: e.fileName,
            mimeType: e.mimeType,
            sizeBytes: e.sizeBytes,
            sha256: e.sha256,
            evidenceType: e.evidenceType,
            description: e.description ?? undefined,
            privacyLevel: e.privacyLevel,
            uploadedAt: e.uploadedAt.toISOString(),
          })),
        })),
        deliveries: deliveryRows.map((d) => ({
          id: d.id,
          disasterEventId: d.disasterEventId,
          regionCode: d.regionCode,
          regionName: d.regionName,
          category: d.category,
          itemName: d.itemName,
          normalizedItemKey: d.normalizedItemKey,
          quantity: d.quantity,
          unit: d.unit,
          normalizedUnit: d.normalizedUnit,
          deliveryStage: d.deliveryStage,
          deliveryDate: d.deliveryDate.toISOString(),
          receivedDate: d.receivedDate ? d.receivedDate.toISOString() : undefined,
          recipientDescription: d.recipientDescription,
          providerName: d.providerName,
          sourceUrl: d.sourceUrl ?? undefined,
          isSimulation: d.isSimulation,
          reportedByName: d.reportedByName,
          verificationStatus: d.verificationStatus,
          updatedAt: d.updatedAt.toISOString(),
          evidenceCount: d.evidences.length,
          evidences: d.evidences.map((e) => ({
            id: e.id,
            targetType: e.targetType,
            deliveryId: e.deliveryId ?? undefined,
            fileName: e.fileName,
            mimeType: e.mimeType,
            sizeBytes: e.sizeBytes,
            sha256: e.sha256,
            evidenceType: e.evidenceType,
            description: e.description ?? undefined,
            privacyLevel: e.privacyLevel,
            uploadedAt: e.uploadedAt.toISOString(),
          })),
        })),
        auditTrail: audits.map((a) => ({
          id: a.id,
          targetType: a.targetType,
          needId: a.needId ?? undefined,
          deliveryId: a.deliveryId ?? undefined,
          verifierRole: a.verifierRole,
          previousStatus: a.previousStatus,
          newStatus: a.newStatus,
          notes: a.notes,
          verifiedAt: a.verifiedAt.toISOString(),
        })),
      };
    } catch {
      // Fallback
    }
  }

  const allEvs = Array.from(memEvidences.values());
  return {
    needs: Array.from(memNeeds.values()).map((n) => ({
      ...toPublicNeedDto(n, allEvs),
      evidences: allEvs.filter((e) => e.needId === n.id),
    })),
    deliveries: Array.from(memDeliveries.values()).map((d) => ({
      ...toPublicDeliveryDto(d, allEvs),
      evidences: allEvs.filter((e) => e.deliveryId === d.id),
    })),
    auditTrail: [...memVerifications].sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt)),
  };
}

export async function getAidMapGeoJson(options?: {
  includeSimulation?: boolean;
}): Promise<{
  type: 'FeatureCollection';
  features: Array<{
    type: 'Feature';
    geometry: { type: 'Point'; coordinates: [number, number] };
    properties: {
      layerKind: 'AID_NEED' | 'AID_DELIVERY';
      id: string;
      eventId: string;
      regionCode: string;
      regionName: string;
      category: AidCategory;
      itemName: string;
      quantity: number;
      unit: string;
      isSimulation: boolean;
    };
  }>;
}> {
  const includeSim = Boolean(options?.includeSimulation);
  const [needsRes, deliveriesRes] = await Promise.all([
    listAidNeedsPaginated({ onlyVerified: true, includeSimulation: includeSim, page: 1, limit: 50 }),
    listAidDeliveriesPaginated({ onlyVerified: true, includeSimulation: includeSim, page: 1, limit: 50 }),
  ]);

  const confirmedDeliveries = deliveriesRes.items.filter(
    (d) => d.deliveryStage === 'CONFIRMED_RECEIVED'
  );

  const regionCodes = Array.from(
    new Set([
      ...needsRes.items.map((n) => n.regionCode),
      ...confirmedDeliveries.map((d) => d.regionCode),
    ])
  );

  const coordByCode = new Map<string, [number, number]>();
  if (shouldUseAidDb() && regionCodes.length > 0) {
    try {
      const regionRows = await prisma.region.findMany({
        where: { code: { in: regionCodes } },
        select: { code: true, centroid: true },
      });
      for (const r of regionRows) {
        const pt = formatCentroidCoord(r.centroid);
        if (pt) coordByCode.set(r.code, pt);
      }
    } catch {
      // ignore
    }
  }

  const features: Array<{
    type: 'Feature';
    geometry: { type: 'Point'; coordinates: [number, number] };
    properties: {
      layerKind: 'AID_NEED' | 'AID_DELIVERY';
      id: string;
      eventId: string;
      regionCode: string;
      regionName: string;
      category: AidCategory;
      itemName: string;
      quantity: number;
      unit: string;
      isSimulation: boolean;
    };
  }> = [];

  for (const n of needsRes.items) {
    const pt = coordByCode.get(n.regionCode) ?? (getProvinceByCode(n.regionCode.slice(0, 2)) ? [122.97, -8.35] : null);
    if (!pt) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: pt },
      properties: {
        layerKind: 'AID_NEED',
        id: n.id,
        eventId: n.disasterEventId,
        regionCode: n.regionCode,
        regionName: n.regionName,
        category: n.category,
        itemName: n.itemName,
        quantity: n.quantity,
        unit: n.unit,
        isSimulation: n.isSimulation,
      },
    });
  }

  for (const d of confirmedDeliveries) {
    const pt = coordByCode.get(d.regionCode) ?? (getProvinceByCode(d.regionCode.slice(0, 2)) ? [122.99, -8.33] : null);
    if (!pt) continue;
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [pt[0] + 0.02, pt[1] + 0.02] },
      properties: {
        layerKind: 'AID_DELIVERY',
        id: d.id,
        eventId: d.disasterEventId,
        regionCode: d.regionCode,
        regionName: d.regionName,
        category: d.category,
        itemName: d.itemName,
        quantity: d.quantity,
        unit: d.unit,
        isSimulation: d.isSimulation,
      },
    });
  }

  return { type: 'FeatureCollection', features };
}
