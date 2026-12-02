import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  COMMUNITY_SAFETY_RULE_VERSION,
  runAutomatedSafetyPipeline,
  scanEvidenceBufferForSafety,
} from '@/lib/community-safety';
import { stripImageMetadataForPrivacy } from '@/lib/image-privacy';
import { getPrivateObject, putPrivateObject } from '@/lib/object-storage';
import { isDbCircuitOpen, prisma } from '@/lib/prisma';
import { isSafePublicHttpUrl } from '@/lib/security';
import type { SessionUser } from '@/lib/session-auth';
import type {
  AccountEnforcementAction,
  CommunityAbuseCategory,
  CommunityAbuseReportRecord,
  CommunityAbuseStatus,
  CommunityAccountEnforcementRecord,
  CommunityAppealRecord,
  CommunityAppealStatus,
  CommunityClaimStatus,
  CommunityEvidenceRecord,
  CommunityModerationEventRecord,
  CommunityModerationOverviewDTO,
  CommunityModerationStatus,
  CommunityQualityMetricsDTO,
  CommunityReportCategory,
  CommunityReportClaimRecord,
  CommunityReportRecord,
  CommunitySafetyCheckRecord,
  CommunityVerificationLabel,
  PublicCommunityReportDetailDTO,
  PublicCommunityReportDTO,
  SafetyRiskLevel,
} from '@/types/community';
import type { UserRole } from '@/types/auth';

interface CommunityStoreState {
  reports: CommunityReportRecord[];
  safetyChecks: CommunitySafetyCheckRecord[];
  claims: CommunityReportClaimRecord[];
  evidence: CommunityEvidenceRecord[];
  moderationEvents: CommunityModerationEventRecord[];
  abuseReports: CommunityAbuseReportRecord[];
  appeals: CommunityAppealRecord[];
  enforcements: CommunityAccountEnforcementRecord[];
}

const COMMUNITY_STATE_FILE = path.join(process.cwd(), 'data', 'community-state.json');
const COMMUNITY_EVIDENCE_DIR = path.join(process.cwd(), 'data', 'community-private-evidence');
const PROVINCES_GEOJSON_PATH = path.join(process.cwd(), 'public', 'geo', 'provinces.geojson');

const EVIDENCE_MEMORY_BUFFERS = new Map<string, Buffer>();

let memoryTestMode = false;
let inMemoryCommunityState: CommunityStoreState | null = null;
let cachedProvinceCentroids: Map<string, [number, number]> | null = null;

function createEmptyState(): CommunityStoreState {
  return {
    reports: [],
    safetyChecks: [],
    claims: [],
    evidence: [],
    moderationEvents: [],
    abuseReports: [],
    appeals: [],
    enforcements: [],
  };
}

function loadCommunityState(): CommunityStoreState {
  if (inMemoryCommunityState) return inMemoryCommunityState;

  if (!memoryTestMode && fs.existsSync(COMMUNITY_STATE_FILE)) {
    try {
      const raw = fs.readFileSync(COMMUNITY_STATE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as CommunityStoreState;
      if (parsed && Array.isArray(parsed.reports)) {
        inMemoryCommunityState = parsed;
        return inMemoryCommunityState;
      }
    } catch {
      // Fallback to empty state
    }
  }

  inMemoryCommunityState = createEmptyState();
  return inMemoryCommunityState;
}

function saveCommunityState(state: CommunityStoreState): void {
  inMemoryCommunityState = state;
  if (memoryTestMode) return;
  if (process.env.VERCEL === '1' || Boolean(process.env.DATABASE_URL?.trim())) {
    return;
  }

  try {
    fs.mkdirSync(path.dirname(COMMUNITY_STATE_FILE), { recursive: true });
    fs.writeFileSync(COMMUNITY_STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Non-fatal on read-only FS
  }
}

export function resetCommunityStoreForTests(): void {
  memoryTestMode = true;
  EVIDENCE_MEMORY_BUFFERS.clear();
  inMemoryCommunityState = createEmptyState();
}

/* ---------- Neon PostgreSQL Persistence & Hydration Layer ---------- */

function shouldUseCommunityDb(): boolean {
  return !memoryTestMode && Boolean(process.env.DATABASE_URL?.trim()) && !isDbCircuitOpen();
}

export async function hydrateCommunityStoreFromDb(): Promise<void> {
  if (!shouldUseCommunityDb()) return;

  try {
    const [
      reports,
      safetyChecks,
      claims,
      evidence,
      moderationEvents,
      abuseReports,
      appeals,
      enforcements,
    ] = await Promise.all([
      prisma.communityReport.findMany(),
      prisma.communitySafetyCheck.findMany(),
      prisma.communityReportClaim.findMany(),
      prisma.communityEvidence.findMany(),
      prisma.communityModerationEvent.findMany(),
      prisma.communityAbuseReport.findMany(),
      prisma.communityAppeal.findMany(),
      prisma.communityAccountEnforcement.findMany(),
    ]);

    inMemoryCommunityState = {
      reports: reports.map((r) => ({
        id: r.id,
        submitterUserId: r.submitterUserId,
        category: r.category,
        title: r.title,
        description: r.description,
        provinceCode: r.provinceCode,
        provinceName: r.provinceName,
        regencyName: r.regencyName,
        districtName: r.districtName ?? undefined,
        villageName: r.villageName ?? undefined,
        observedAt: r.observedAt ? r.observedAt.toISOString() : undefined,
        submittedAt: r.submittedAt.toISOString(),
        publishedAt: r.publishedAt ? r.publishedAt.toISOString() : undefined,
        updatedAt: r.updatedAt.toISOString(),
        optionalReferenceUrl: r.optionalReferenceUrl ?? undefined,
        moderationStatus: r.moderationStatus,
        verificationLabel: r.verificationLabel,
        overallRiskLevel: r.overallRiskLevel,
        restrictedQueue: r.restrictedQueue,
        privacyRedactionApplied: r.privacyRedactionApplied,
        contentHash: r.contentHash,
        verificationSummary: r.verificationSummary ?? undefined,
        correctionNotice: r.correctionNotice ?? undefined,
        honestyConfirmed: r.honestyConfirmed,
      })),
      safetyChecks: safetyChecks.map((ch) => ({
        id: ch.id,
        reportId: ch.reportId,
        checkName: ch.checkName as CommunitySafetyCheckRecord['checkName'],
        result: ch.result as CommunitySafetyCheckRecord['result'],
        riskLevel: ch.riskLevel,
        reasonSummary: ch.reasonSummary,
        evidenceReferences: ch.evidenceReferences ?? undefined,
        ruleVersion: ch.ruleVersion,
        createdAt: ch.createdAt.toISOString(),
      })),
      claims: claims.map((cl) => ({
        id: cl.id,
        reportId: cl.reportId,
        claimText: cl.claimText,
        status: cl.status,
        evidenceReference: cl.evidenceReference ?? undefined,
        moderatorId: cl.moderatorId ?? undefined,
        updatedAt: cl.updatedAt.toISOString(),
      })),
      evidence: evidence.map((ev) => ({
        id: ev.id,
        reportId: ev.reportId,
        submitterUserId: ev.submitterUserId,
        originalFilename: ev.originalFilename,
        mimeType: ev.mimeType,
        sizeBytes: ev.sizeBytes,
        sha256: ev.sha256,
        storageKey: ev.storageKey,
        hasQrisMarker: ev.hasQrisMarker,
        isDuplicateImage: ev.isDuplicateImage,
        privacyRedactionRequired: ev.privacyRedactionRequired,
        isPublicApproved: ev.isPublicApproved,
        safetySummary: ev.safetySummary,
        retentionUntil: ev.retentionUntil.toISOString(),
        createdAt: ev.createdAt.toISOString(),
      })),
      moderationEvents: moderationEvents.map((m) => ({
        id: m.id,
        reportId: m.reportId,
        moderatorId: m.moderatorId,
        moderatorRole: m.moderatorRole,
        action: m.action,
        previousStatus: m.previousStatus ?? undefined,
        newStatus: m.newStatus ?? undefined,
        reason: m.reason,
        internalNotes: m.internalNotes ?? undefined,
        externalSourceReferences: m.externalSourceReferences ?? undefined,
        evidenceReferences: m.evidenceReferences ?? undefined,
        createdAt: m.createdAt.toISOString(),
      })),
      abuseReports: abuseReports.map((ab) => ({
        id: ab.id,
        reportId: ab.reportId,
        reporterUserId: ab.reporterUserId,
        category: ab.category,
        description: ab.description,
        status: ab.status,
        resolutionNotes: ab.resolutionNotes ?? undefined,
        resolvedBy: ab.resolvedBy ?? undefined,
        resolvedAt: ab.resolvedAt ? ab.resolvedAt.toISOString() : undefined,
        createdAt: ab.createdAt.toISOString(),
      })),
      appeals: appeals.map((ap) => ({
        id: ap.id,
        reportId: ap.reportId,
        appellantUserId: ap.appellantUserId,
        reason: ap.reason,
        status: ap.status,
        decisionNotes: ap.decisionNotes ?? undefined,
        decidedBy: ap.decidedBy ?? undefined,
        decidedAt: ap.decidedAt ? ap.decidedAt.toISOString() : undefined,
        createdAt: ap.createdAt.toISOString(),
      })),
      enforcements: enforcements.map((enf) => ({
        id: enf.id,
        targetUserId: enf.targetUserId,
        action: enf.action,
        reason: enf.reason,
        violationCategory: enf.violationCategory,
        moderatorId: enf.moderatorId,
        expiresAt: enf.expiresAt ? enf.expiresAt.toISOString() : undefined,
        createdAt: enf.createdAt.toISOString(),
      })),
    };
  } catch (err) {
    console.warn(
      '[community-db] Hydration fallback:',
      err instanceof Error ? err.message.split('\n')[0].slice(0, 140) : 'Unknown error'
    );
  }
}

export async function persistCommunityStateToDb(): Promise<void> {
  if (!shouldUseCommunityDb()) return;
  const state = loadCommunityState();

  try {
    for (const r of state.reports) {
      await prisma.communityReport.upsert({
        where: { id: r.id },
        create: {
          id: r.id,
          submitterUserId: r.submitterUserId,
          category: r.category,
          title: r.title,
          description: r.description,
          provinceCode: r.provinceCode,
          provinceName: r.provinceName,
          regencyName: r.regencyName,
          districtName: r.districtName ?? null,
          villageName: r.villageName ?? null,
          observedAt: r.observedAt ? new Date(r.observedAt) : null,
          submittedAt: new Date(r.submittedAt),
          publishedAt: r.publishedAt ? new Date(r.publishedAt) : null,
          updatedAt: new Date(r.updatedAt),
          optionalReferenceUrl: r.optionalReferenceUrl ?? null,
          moderationStatus: r.moderationStatus,
          verificationLabel: r.verificationLabel,
          overallRiskLevel: r.overallRiskLevel,
          restrictedQueue: r.restrictedQueue,
          privacyRedactionApplied: r.privacyRedactionApplied,
          contentHash: r.contentHash,
          verificationSummary: r.verificationSummary ?? null,
          correctionNotice: r.correctionNotice ?? null,
          honestyConfirmed: r.honestyConfirmed,
        },
        update: {
          title: r.title,
          description: r.description,
          moderationStatus: r.moderationStatus,
          verificationLabel: r.verificationLabel,
          overallRiskLevel: r.overallRiskLevel,
          restrictedQueue: r.restrictedQueue,
          privacyRedactionApplied: r.privacyRedactionApplied,
          publishedAt: r.publishedAt ? new Date(r.publishedAt) : null,
          updatedAt: new Date(r.updatedAt),
          verificationSummary: r.verificationSummary ?? null,
          correctionNotice: r.correctionNotice ?? null,
        },
      });
    }

    if (state.safetyChecks.length > 0) {
      await prisma.communitySafetyCheck.createMany({
        data: state.safetyChecks.map((ch) => ({
          id: ch.id,
          reportId: ch.reportId,
          checkName: ch.checkName,
          result: ch.result,
          riskLevel: ch.riskLevel,
          reasonSummary: ch.reasonSummary,
          evidenceReferences: ch.evidenceReferences ?? null,
          ruleVersion: ch.ruleVersion,
          createdAt: new Date(ch.createdAt),
        })),
        skipDuplicates: true,
      });
    }

    for (const cl of state.claims) {
      await prisma.communityReportClaim.upsert({
        where: { id: cl.id },
        create: {
          id: cl.id,
          reportId: cl.reportId,
          claimText: cl.claimText,
          status: cl.status,
          evidenceReference: cl.evidenceReference ?? null,
          moderatorId: cl.moderatorId ?? null,
          updatedAt: new Date(cl.updatedAt),
        },
        update: {
          claimText: cl.claimText,
          status: cl.status,
          evidenceReference: cl.evidenceReference ?? null,
          moderatorId: cl.moderatorId ?? null,
          updatedAt: new Date(cl.updatedAt),
        },
      });
    }

    for (const ev of state.evidence) {
      await prisma.communityEvidence.upsert({
        where: { id: ev.id },
        create: {
          id: ev.id,
          reportId: ev.reportId,
          submitterUserId: ev.submitterUserId,
          originalFilename: ev.originalFilename,
          mimeType: ev.mimeType,
          sizeBytes: ev.sizeBytes,
          sha256: ev.sha256,
          storageKey: ev.storageKey,
          hasQrisMarker: ev.hasQrisMarker,
          isDuplicateImage: ev.isDuplicateImage,
          privacyRedactionRequired: ev.privacyRedactionRequired,
          isPublicApproved: ev.isPublicApproved,
          safetySummary: ev.safetySummary,
          retentionUntil: new Date(ev.retentionUntil),
          createdAt: new Date(ev.createdAt),
        },
        update: {
          isPublicApproved: ev.isPublicApproved,
          hasQrisMarker: ev.hasQrisMarker,
          isDuplicateImage: ev.isDuplicateImage,
          privacyRedactionRequired: ev.privacyRedactionRequired,
          safetySummary: ev.safetySummary,
        },
      });

      const buf = EVIDENCE_MEMORY_BUFFERS.get(ev.storageKey);
      if (buf) {
        const stored = await putPrivateObject({
          storageKey: ev.storageKey,
          mimeType: ev.mimeType,
          bytes: buf,
        });
        await prisma.privateFileBlob.upsert({
          where: { storageKey: ev.storageKey },
          create: {
            storageKey: ev.storageKey,
            mimeType: ev.mimeType,
            bytes: Uint8Array.from(stored.bytesForDbPointer),
          },
          update: {
            mimeType: ev.mimeType,
            bytes: Uint8Array.from(stored.bytesForDbPointer),
          },
        });
      }
    }

    if (state.moderationEvents.length > 0) {
      await prisma.communityModerationEvent.createMany({
        data: state.moderationEvents.map((m) => ({
          id: m.id,
          reportId: m.reportId,
          moderatorId: m.moderatorId,
          moderatorRole: m.moderatorRole,
          action: m.action,
          previousStatus: m.previousStatus ?? null,
          newStatus: m.newStatus ?? null,
          reason: m.reason,
          internalNotes: m.internalNotes ?? null,
          externalSourceReferences: m.externalSourceReferences ?? null,
          evidenceReferences: m.evidenceReferences ?? null,
          createdAt: new Date(m.createdAt),
        })),
        skipDuplicates: true,
      });
    }

    for (const ab of state.abuseReports) {
      await prisma.communityAbuseReport.upsert({
        where: { id: ab.id },
        create: {
          id: ab.id,
          reportId: ab.reportId,
          reporterUserId: ab.reporterUserId,
          category: ab.category,
          description: ab.description,
          status: ab.status,
          resolutionNotes: ab.resolutionNotes ?? null,
          resolvedBy: ab.resolvedBy ?? null,
          resolvedAt: ab.resolvedAt ? new Date(ab.resolvedAt) : null,
          createdAt: new Date(ab.createdAt),
        },
        update: {
          status: ab.status,
          resolutionNotes: ab.resolutionNotes ?? null,
          resolvedBy: ab.resolvedBy ?? null,
          resolvedAt: ab.resolvedAt ? new Date(ab.resolvedAt) : null,
        },
      });
    }

    for (const ap of state.appeals) {
      await prisma.communityAppeal.upsert({
        where: { id: ap.id },
        create: {
          id: ap.id,
          reportId: ap.reportId,
          appellantUserId: ap.appellantUserId,
          reason: ap.reason,
          status: ap.status,
          decisionNotes: ap.decisionNotes ?? null,
          decidedBy: ap.decidedBy ?? null,
          decidedAt: ap.decidedAt ? new Date(ap.decidedAt) : null,
          createdAt: new Date(ap.createdAt),
        },
        update: {
          status: ap.status,
          decisionNotes: ap.decisionNotes ?? null,
          decidedBy: ap.decidedBy ?? null,
          decidedAt: ap.decidedAt ? new Date(ap.decidedAt) : null,
        },
      });
    }

    if (state.enforcements.length > 0) {
      await prisma.communityAccountEnforcement.createMany({
        data: state.enforcements.map((enf) => ({
          id: enf.id,
          targetUserId: enf.targetUserId,
          action: enf.action,
          reason: enf.reason,
          violationCategory: enf.violationCategory,
          moderatorId: enf.moderatorId,
          expiresAt: enf.expiresAt ? new Date(enf.expiresAt) : null,
          createdAt: new Date(enf.createdAt),
        })),
        skipDuplicates: true,
      });
    }
  } catch (err) {
    console.warn(
      '[community-db] Persist warning:',
      err instanceof Error ? err.message.split('\n')[0].slice(0, 140) : 'Unknown error'
    );
  }
}

export async function loadCommunityEvidenceBytesFromDb(storageKey: string): Promise<Buffer | null> {
  const mem = EVIDENCE_MEMORY_BUFFERS.get(storageKey);
  if (mem) return mem;

  const fullPath = path.join(COMMUNITY_EVIDENCE_DIR, path.basename(storageKey));
  if (fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath);
  }

  if (!shouldUseCommunityDb()) return null;

  try {
    const blob = await prisma.privateFileBlob.findUnique({ where: { storageKey } });
    const buf = await getPrivateObject(storageKey, blob?.bytes ?? null);
    if (!buf) return null;
    EVIDENCE_MEMORY_BUFFERS.set(storageKey, buf);
    return buf;
  } catch {
    return null;
  }
}

export async function getCommunityEvidenceForDownloadWithDb(
  session: SessionUser | null,
  evidenceId: string
): Promise<
  | { ok: true; record: CommunityEvidenceRecord; bytes: Buffer }
  | { ok: false; status: number; code: string; message: string }
> {
  await hydrateCommunityStoreFromDb();
  const state = loadCommunityState();
  const record = state.evidence.find((e) => e.id === evidenceId);
  if (!record) {
    if (!session) {
      return { ok: false, status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Autentikasi diperlukan.' };
    }
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Bukti tidak ditemukan.' };
  }

  const report = state.reports.find((r) => r.id === record.reportId);
  const canViewPublicly =
    Boolean(report && report.moderationStatus === 'APPROVED') &&
    record.isPublicApproved &&
    !record.privacyRedactionRequired &&
    !record.hasQrisMarker;

  if (!canViewPublicly) {
    if (!session) {
      return {
        ok: false,
        status: 401,
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Bukti belum disetujui untuk publik dan hanya dapat diakses pemohon atau moderator.',
      };
    }
    if (
      session.role !== 'MODERATOR' &&
      session.role !== 'ADMIN' &&
      session.userId !== record.submitterUserId
    ) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN_IDOR',
        message: 'Akses ditolak: bukti laporan lain bersifat privat.',
      };
    }
  }

  const bytes = await loadCommunityEvidenceBytesFromDb(record.storageKey);
  if (!bytes) {
    return { ok: false, status: 404, code: 'EVIDENCE_BYTES_MISSING', message: 'Berkas fisik tidak ditemukan.' };
  }

  return { ok: true, record, bytes };
}

function appendModerationAuditEvent(
  state: CommunityStoreState,
  event: Omit<CommunityModerationEventRecord, 'id' | 'createdAt'>
): CommunityModerationEventRecord {
  const created: CommunityModerationEventRecord = {
    id: `cmod_${crypto.randomUUID().slice(0, 12)}`,
    createdAt: new Date().toISOString(),
    ...event,
  };
  state.moderationEvents.push(created);
  return created;
}

/**
 * Audit trail is strictly append-only. Any mutation or deletion attempt is rejected.
 */
export function attemptCommunityAuditMutation(): never {
  throw new Error(
    'COMMUNITY_AUDIT_IMMUTABLE: Riwayat moderasi komunitas bersifat append-only dan tidak dapat diubah atau dihapus.'
  );
}

/* ---------- Account Enforcement Status ---------- */

export function getActiveAccountSuspension(
  userId: string,
  nowMs = Date.now()
): CommunityAccountEnforcementRecord | null {
  const state = loadCommunityState();
  const userEvents = state.enforcements
    .filter((e) => e.targetUserId === userId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  let activeSuspension: CommunityAccountEnforcementRecord | null = null;
  for (const ev of userEvents) {
    if (ev.action === 'REINSTATED') {
      activeSuspension = null;
    } else if (ev.action === 'PERMANENT_SUSPENSION') {
      activeSuspension = ev;
    } else if (ev.action === 'TEMPORARY_SUSPENSION') {
      const expMs = ev.expiresAt ? new Date(ev.expiresAt).getTime() : Infinity;
      if (expMs > nowMs) {
        activeSuspension = ev;
      } else {
        activeSuspension = null;
      }
    }
  }
  return activeSuspension;
}

export function getUserViolationHistory(
  requester: SessionUser | null,
  targetUserId: string
):
  | { ok: true; enforcements: CommunityAccountEnforcementRecord[]; flaggedCount: number }
  | { ok: false; status: number; code: string; message: string } {
  if (!requester) {
    return { ok: false, status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Autentikasi diperlukan.' };
  }
  if (
    requester.role !== 'MODERATOR' &&
    requester.role !== 'ADMIN' &&
    requester.userId !== targetUserId
  ) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_VIOLATION_HISTORY',
      message: 'Riwayat pelanggaran pengguna bersifat privat dan hanya dapat diakses moderator/admin.',
    };
  }
  const state = loadCommunityState();
  const enforcements = state.enforcements.filter((e) => e.targetUserId === targetUserId);
  const flaggedCount = state.reports.filter(
    (r) =>
      r.submitterUserId === targetUserId &&
      (r.moderationStatus === 'FLAGGED' || r.moderationStatus === 'REJECTED')
  ).length;
  return { ok: true, enforcements, flaggedCount };
}

/* ---------- Phase 2 & 3: Structured Submission + Automated Safety Pipeline ---------- */

export interface SubmitCommunityReportInput {
  submitterUserId: string;
  submitterRole: UserRole;
  category: CommunityReportCategory;
  title: string;
  description: string;
  provinceCode: string;
  provinceName: string;
  regencyName: string;
  districtName?: string;
  villageName?: string;
  observedAt?: string;
  optionalReferenceUrl?: string;
  claims?: string[];
  honestyConfirmed: boolean;
}

export function submitCommunityReport(input: SubmitCommunityReportInput):
  | {
      ok: true;
      report: CommunityReportRecord;
      safetyChecks: CommunitySafetyCheckRecord[];
    }
  | { ok: false; status: number; code: string; message: string } {
  if (!input.honestyConfirmed) {
    return {
      ok: false,
      status: 400,
      code: 'HONESTY_CONFIRMATION_REQUIRED',
      message: 'Konfirmasi kejujuran informasi dan kepatuhan larangan penggalangan dana wajib dicentang.',
    };
  }

  const suspension = getActiveAccountSuspension(input.submitterUserId);
  if (suspension) {
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_SUSPENDED',
      message: `Akun Anda sedang ditangguhkan sementara/permanen (${suspension.action}): ${suspension.reason}`,
    };
  }

  const refUrl = input.optionalReferenceUrl?.trim() || undefined;
  if (refUrl && !isSafePublicHttpUrl(refUrl)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_REFERENCE_URL',
      message: 'Tautan referensi eksternal tidak valid atau memakai skema berbahaya.',
    };
  }

  const state = loadCommunityState();
  const existingHashes = new Set(state.reports.map((r) => r.contentHash));
  const oneHourAgoMs = Date.now() - 60 * 60 * 1000;
  const recentUserCount = state.reports.filter(
    (r) => r.submitterUserId === input.submitterUserId && new Date(r.submittedAt).getTime() >= oneHourAgoMs
  ).length;

  const pipeline = runAutomatedSafetyPipeline({
    title: input.title,
    description: input.description,
    optionalReferenceUrl: refUrl,
    evidenceCount: 0,
    existingContentHashes: existingHashes,
    recentUserSubmissionsCount: recentUserCount,
  });

  const nowIso = new Date().toISOString();
  const reportId = `crep_${crypto.randomUUID().slice(0, 12)}`;

  // Never auto-publish: starts as PENDING or FLAGGED
  const initialStatus: CommunityModerationStatus = pipeline.flagForHumanReview ? 'FLAGGED' : 'PENDING';

  const report: CommunityReportRecord = {
    id: reportId,
    submitterUserId: input.submitterUserId,
    category: input.category,
    title: input.title.trim(),
    description: pipeline.redactedDescription.trim(),
    provinceCode: input.provinceCode.trim(),
    provinceName: input.provinceName.trim(),
    regencyName: input.regencyName.trim(),
    districtName: input.districtName?.trim() || undefined,
    villageName: input.villageName?.trim() || undefined,
    observedAt: input.observedAt?.trim() || undefined,
    submittedAt: nowIso,
    updatedAt: nowIso,
    optionalReferenceUrl: refUrl,
    moderationStatus: initialStatus,
    verificationLabel: 'AWAITING_REVIEW',
    overallRiskLevel: pipeline.overallRiskLevel,
    restrictedQueue: pipeline.restrictedQueue,
    privacyRedactionApplied: pipeline.privacyRedactionRequired,
    contentHash: pipeline.contentHash,
    honestyConfirmed: true,
  };

  const safetyChecks: CommunitySafetyCheckRecord[] = pipeline.checks.map((c) => ({
    id: `cchk_${crypto.randomUUID().slice(0, 12)}`,
    reportId,
    checkName: c.checkName,
    result: c.result,
    riskLevel: c.riskLevel,
    reasonSummary: c.reasonSummary,
    evidenceReferences: c.evidenceReferences,
    ruleVersion: c.ruleVersion,
    createdAt: nowIso,
  }));

  const claimTexts =
    input.claims && input.claims.length > 0
      ? input.claims.map((c) => c.trim()).filter(Boolean).slice(0, 5)
      : [input.title.trim()];

  for (const text of claimTexts) {
    state.claims.push({
      id: `cclm_${crypto.randomUUID().slice(0, 12)}`,
      reportId,
      claimText: text,
      status: 'UNVERIFIED',
      updatedAt: nowIso,
    });
  }

  state.reports.push(report);
  state.safetyChecks.push(...safetyChecks);

  appendModerationAuditEvent(state, {
    reportId,
    moderatorId: input.submitterUserId,
    moderatorRole: input.submitterRole,
    action: pipeline.restrictedQueue ? 'SUBMITTED_RESTRICTED_QUEUE' : 'SUBMITTED_FOR_MODERATION',
    newStatus: initialStatus,
    reason: pipeline.restrictedQueue
      ? 'Laporan ditahan di antrean terbatas akibat indikasi penggalangan dana/finansial.'
      : pipeline.flagForHumanReview
        ? 'Laporan ditandai untuk tinjauan manusia akibat temuan pemeriksaan keamanan otomatis.'
        : 'Laporan terstruktur diterima dalam antrean tinjauan moderator.',
  });

  saveCommunityState(state);
  return { ok: true, report, safetyChecks };
}

/* ---------- Private Community Evidence Storage & Safety Scan ---------- */

export function uploadCommunityEvidence(input: {
  reportId: string;
  submitterUserId: string;
  filename: string;
  mimeType: string;
  buffer: Buffer;
}):
  | { ok: true; evidence: CommunityEvidenceRecord }
  | { ok: false; status: number; code: string; message: string } {
  const state = loadCommunityState();
  const reportIdx = state.reports.findIndex((r) => r.id === input.reportId);
  if (reportIdx === -1) {
    return { ok: false, status: 404, code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' };
  }
  const report = state.reports[reportIdx];
  if (report.submitterUserId !== input.submitterUserId) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_IDOR',
      message: 'Anda tidak berwenang mengunggah bukti untuk laporan pengguna lain.',
    };
  }

  const existingEvidenceForReport = state.evidence.filter((e) => e.reportId === report.id);
  if (existingEvidenceForReport.length >= 4) {
    return {
      ok: false,
      status: 429,
      code: 'UPLOAD_LIMIT_EXCEEDED',
      message: 'Batas maksimum 4 berkas bukti per laporan tercapai.',
    };
  }

  const existingImageHashes = new Set(state.evidence.map((e) => e.sha256));
  const scan = scanEvidenceBufferForSafety({
    filename: input.filename,
    mimeType: input.mimeType,
    buffer: input.buffer,
    existingHashes: existingImageHashes,
  });

  if (!scan.validFile) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_EVIDENCE_FILE',
      message: scan.invalidReason ?? 'Berkas ditolak validasi signature & MIME.',
    };
  }

  const sanitized = stripImageMetadataForPrivacy(input.buffer, input.mimeType);
  const storedBytes = sanitized.buffer;

  const evId = `cev_${crypto.randomUUID().slice(0, 12)}`;
  const ext =
    input.mimeType === 'application/pdf'
      ? '.pdf'
      : input.mimeType === 'image/png'
        ? '.png'
        : input.mimeType === 'image/webp'
          ? '.webp'
          : '.jpg';
  const storageKey = `${report.id}_${evId}${ext}`;

  EVIDENCE_MEMORY_BUFFERS.set(storageKey, Buffer.from(storedBytes));
  if (
    !memoryTestMode &&
    process.env.VERCEL !== '1' &&
    !process.env.DATABASE_URL?.trim()
  ) {
    try {
      fs.mkdirSync(COMMUNITY_EVIDENCE_DIR, { recursive: true });
      fs.writeFileSync(path.join(COMMUNITY_EVIDENCE_DIR, storageKey), storedBytes);
    } catch {
      // Kept in memory if read-only FS
    }
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const retentionUntil = new Date(now.getTime() + 180 * 24 * 60 * 60 * 1000).toISOString();
  const safeName = path.basename(input.filename).replace(/[^a-zA-Z0-9._-]/g, '_');
  const finalSafetySummary = sanitized.metadataStripped
    ? `${scan.safetySummary} Metadata EXIF/GPS dihapus otomatis (UU PDP).`
    : scan.safetySummary;

  const record: CommunityEvidenceRecord = {
    id: evId,
    reportId: report.id,
    submitterUserId: input.submitterUserId,
    originalFilename: safeName,
    mimeType: input.mimeType,
    sizeBytes: storedBytes.length,
    sha256: scan.sha256,
    storageKey,
    hasQrisMarker: scan.hasQrisMarker,
    isDuplicateImage: scan.isDuplicateImage,
    privacyRedactionRequired: scan.privacyRedactionRequired,
    isPublicApproved: false, // Never public until human moderator explicitly approves
    safetySummary: finalSafetySummary,
    retentionUntil,
    createdAt: nowIso,
  };

  state.evidence.push(record);

  if (scan.hasQrisMarker || scan.isDuplicateImage || scan.privacyRedactionRequired) {
    let nextStatus = report.moderationStatus;
    let nextRestricted = report.restrictedQueue;
    let nextRisk: SafetyRiskLevel = report.overallRiskLevel;

    if (scan.hasQrisMarker) {
      nextStatus = 'FLAGGED';
      nextRestricted = true;
      nextRisk = 'CRITICAL';
      state.safetyChecks.push({
        id: `cchk_${crypto.randomUUID().slice(0, 12)}`,
        reportId: report.id,
        checkName: 'FUNDRAISING_CHECK',
        result: 'FUNDRAISING_RESTRICTED',
        riskLevel: 'CRITICAL',
        reasonSummary: 'Berkas gambar terindikasi mengandung penanda QRIS dan dikarantina dari publikasi.',
        evidenceReferences: evId,
        ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
        createdAt: nowIso,
      });
    }

    if (scan.isDuplicateImage) {
      if (nextStatus === 'PENDING') nextStatus = 'FLAGGED';
      if (nextRisk === 'LOW') nextRisk = 'MEDIUM';
      state.safetyChecks.push({
        id: `cchk_${crypto.randomUUID().slice(0, 12)}`,
        reportId: report.id,
        checkName: 'MISINFORMATION_CHECK',
        result: 'DUPLICATE_REPORT',
        riskLevel: 'MEDIUM',
        reasonSummary: 'Foto/berkas dengan hash SHA-256 identik terdeteksi pada laporan lain.',
        evidenceReferences: evId,
        ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
        createdAt: nowIso,
      });
    }

    if (scan.privacyRedactionRequired) {
      if (nextStatus === 'PENDING') nextStatus = 'FLAGGED';
      if (nextRisk === 'LOW' || nextRisk === 'MEDIUM') nextRisk = 'HIGH';
      state.safetyChecks.push({
        id: `cchk_${crypto.randomUUID().slice(0, 12)}`,
        reportId: report.id,
        checkName: 'PRIVACY_CHECK',
        result: 'PRIVACY_REDACTION_REQUIRED',
        riskLevel: 'HIGH',
        reasonSummary: 'Berkas terindikasi memuat wajah korban/anak, KTP, atau pelat kendaraan.',
        evidenceReferences: evId,
        ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
        createdAt: nowIso,
      });
    }

    state.reports[reportIdx] = {
      ...report,
      moderationStatus: nextStatus,
      restrictedQueue: nextRestricted,
      overallRiskLevel: nextRisk,
      privacyRedactionApplied: report.privacyRedactionApplied || scan.privacyRedactionRequired,
      updatedAt: nowIso,
    };
  }

  appendModerationAuditEvent(state, {
    reportId: report.id,
    moderatorId: input.submitterUserId,
    moderatorRole: 'APPLICANT',
    action: 'EVIDENCE_UPLOADED_PRIVATE',
    reason: `Bukti privat diunggah (${evId}). ${scan.safetySummary}`,
    evidenceReferences: evId,
  });

  saveCommunityState(state);
  return { ok: true, evidence: record };
}

export function getCommunityEvidenceForDownload(
  session: SessionUser | null,
  evidenceId: string
):
  | { ok: true; record: CommunityEvidenceRecord; bytes: Buffer }
  | { ok: false; status: number; code: string; message: string } {
  const state = loadCommunityState();
  const record = state.evidence.find((e) => e.id === evidenceId);
  if (!record) {
    if (!session) {
      return { ok: false, status: 401, code: 'AUTHENTICATION_REQUIRED', message: 'Autentikasi diperlukan.' };
    }
    return { ok: false, status: 404, code: 'NOT_FOUND', message: 'Bukti tidak ditemukan.' };
  }

  const report = state.reports.find((r) => r.id === record.reportId);
  const canViewPublicly =
    Boolean(report && report.moderationStatus === 'APPROVED') &&
    record.isPublicApproved &&
    !record.privacyRedactionRequired &&
    !record.hasQrisMarker;

  if (!canViewPublicly) {
    if (!session) {
      return {
        ok: false,
        status: 401,
        code: 'AUTHENTICATION_REQUIRED',
        message: 'Bukti belum disetujui untuk publik dan hanya dapat diakses pemohon atau moderator.',
      };
    }
    if (
      session.role !== 'MODERATOR' &&
      session.role !== 'ADMIN' &&
      session.userId !== record.submitterUserId
    ) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN_IDOR',
        message: 'Akses ditolak: bukti laporan lain bersifat privat.',
      };
    }
  }

  const mem = EVIDENCE_MEMORY_BUFFERS.get(record.storageKey);
  const fullPath = path.join(COMMUNITY_EVIDENCE_DIR, path.basename(record.storageKey));
  const bytes = mem ?? (fs.existsSync(fullPath) ? fs.readFileSync(fullPath) : null);
  if (!bytes) {
    return { ok: false, status: 404, code: 'EVIDENCE_BYTES_MISSING', message: 'Berkas fisik tidak ditemukan.' };
  }

  return { ok: true, record, bytes };
}

/* ---------- Phase 4: Claim-by-Claim Verification & Human Moderation Engine ---------- */

export function verifyReportClaim(input: {
  reportId: string;
  claimId?: string;
  claimText?: string;
  status: CommunityClaimStatus;
  evidenceReference?: string;
  moderatorId: string;
  moderatorRole: UserRole;
}):
  | { ok: true; claim: CommunityReportClaimRecord }
  | { ok: false; status: number; code: string; message: string } {
  if (input.moderatorRole !== 'MODERATOR' && input.moderatorRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang berwenang.' };
  }
  const state = loadCommunityState();
  const report = state.reports.find((r) => r.id === input.reportId);
  if (!report) {
    return { ok: false, status: 404, code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' };
  }
  if (report.submitterUserId === input.moderatorId) {
    return {
      ok: false,
      status: 403,
      code: 'SELF_APPROVAL_FORBIDDEN',
      message: 'Pelapor dilarang memverifikasi klaim laporannya sendiri.',
    };
  }

  const nowIso = new Date().toISOString();
  let claim: CommunityReportClaimRecord;
  if (input.claimId) {
    const idx = state.claims.findIndex((c) => c.id === input.claimId && c.reportId === report.id);
    if (idx === -1) {
      return { ok: false, status: 404, code: 'CLAIM_NOT_FOUND', message: 'Klaim tidak ditemukan.' };
    }
    claim = {
      ...state.claims[idx],
      status: input.status,
      evidenceReference: input.evidenceReference?.trim() || state.claims[idx].evidenceReference,
      moderatorId: input.moderatorId,
      updatedAt: nowIso,
    };
    state.claims[idx] = claim;
  } else {
    claim = {
      id: `cclm_${crypto.randomUUID().slice(0, 12)}`,
      reportId: report.id,
      claimText: (input.claimText ?? 'Klaim lapangan').trim(),
      status: input.status,
      evidenceReference: input.evidenceReference?.trim() || undefined,
      moderatorId: input.moderatorId,
      updatedAt: nowIso,
    };
    state.claims.push(claim);
  }

  appendModerationAuditEvent(state, {
    reportId: report.id,
    moderatorId: input.moderatorId,
    moderatorRole: input.moderatorRole,
    action: 'CLAIM_VERIFIED',
    reason: `Klaim "${claim.claimText.slice(0, 80)}" ditetapkan ${input.status}.`,
    evidenceReferences: input.evidenceReference,
  });

  saveCommunityState(state);
  return { ok: true, claim };
}

export function moderateCommunityReport(input: {
  reportId: string;
  moderatorId: string;
  moderatorRole: UserRole;
  nextStatus: CommunityModerationStatus;
  verificationLabel?: CommunityVerificationLabel;
  reason: string;
  internalNotes?: string;
  externalSourceReferences?: string;
  verificationSummary?: string;
  correctionNotice?: string;
  approveEvidenceIds?: string[];
}):
  | { ok: true; report: CommunityReportRecord }
  | { ok: false; status: number; code: string; message: string } {
  if (input.moderatorRole !== 'MODERATOR' && input.moderatorRole !== 'ADMIN') {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_ROLE',
      message: 'Hanya moderator atau administrator yang berwenang melakukan moderasi.',
    };
  }

  const state = loadCommunityState();
  const idx = state.reports.findIndex((r) => r.id === input.reportId);
  if (idx === -1) {
    return { ok: false, status: 404, code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' };
  }

  const existing = state.reports[idx];
  if (existing.submitterUserId === input.moderatorId) {
    return {
      ok: false,
      status: 403,
      code: 'SELF_APPROVAL_FORBIDDEN',
      message: 'Pelapor tidak diperbolehkan memoderasi atau menyetujui laporannya sendiri.',
    };
  }

  if (!input.reason || input.reason.trim().length < 5) {
    return {
      ok: false,
      status: 400,
      code: 'MANDATORY_REASON_REQUIRED',
      message: 'Alasan keputusan moderasi wajib diisi (minimal 5 karakter).',
    };
  }

  // Fundraising-restricted queue cannot be published directly without explicit override/clearance
  if (input.nextStatus === 'APPROVED' && existing.restrictedQueue) {
    return {
      ok: false,
      status: 422,
      code: 'FUNDRAISING_RESTRICTED_CANNOT_PUBLISH',
      message: 'Laporan dengan indikasi penggalangan dana pribadi di antrean terbatas tidak boleh dipublikasikan.',
    };
  }

  const nowIso = new Date().toISOString();
  const prevStatus = existing.moderationStatus;

  let nextLabel = input.verificationLabel ?? existing.verificationLabel;
  if (input.nextStatus === 'UNDER_REVIEW' && !input.verificationLabel) {
    nextLabel = 'UNDER_VERIFICATION';
  } else if (input.nextStatus === 'APPROVED' && !input.verificationLabel) {
    const claims = state.claims.filter((c) => c.reportId === existing.id);
    const confirmedCount = claims.filter((c) => c.status === 'CONFIRMED').length;
    if (claims.length > 0 && confirmedCount === claims.length) {
      nextLabel = 'CONFIRMED';
    } else if (confirmedCount > 0) {
      nextLabel = 'PARTIALLY_CONFIRMED';
    } else {
      nextLabel = 'PARTIALLY_CONFIRMED';
    }
  } else if (input.nextStatus === 'REJECTED') {
    nextLabel = 'REJECTED';
  }

  if (input.approveEvidenceIds && input.approveEvidenceIds.length > 0 && input.nextStatus === 'APPROVED') {
    const approveSet = new Set(input.approveEvidenceIds);
    for (let i = 0; i < state.evidence.length; i++) {
      const ev = state.evidence[i];
      if (
        ev.reportId === existing.id &&
        approveSet.has(ev.id) &&
        !ev.hasQrisMarker &&
        !ev.privacyRedactionRequired
      ) {
        state.evidence[i] = { ...ev, isPublicApproved: true };
      }
    }
  }

  const updated: CommunityReportRecord = {
    ...existing,
    moderationStatus: input.nextStatus,
    verificationLabel: nextLabel,
    publishedAt:
      input.nextStatus === 'APPROVED'
        ? existing.publishedAt ?? nowIso
        : existing.publishedAt,
    updatedAt: nowIso,
    verificationSummary:
      input.verificationSummary?.trim() || existing.verificationSummary || input.reason.trim(),
    correctionNotice:
      input.correctionNotice?.trim() || existing.correctionNotice,
  };

  state.reports[idx] = updated;

  const isPostPubCorrection =
    prevStatus === 'APPROVED' &&
    (Boolean(input.correctionNotice) || input.nextStatus !== 'APPROVED' || nextLabel !== existing.verificationLabel);

  appendModerationAuditEvent(state, {
    reportId: existing.id,
    moderatorId: input.moderatorId,
    moderatorRole: input.moderatorRole,
    action: isPostPubCorrection ? 'POST_PUBLICATION_CORRECTION' : `MODERATE_${input.nextStatus}`,
    previousStatus: prevStatus,
    newStatus: input.nextStatus,
    reason: input.reason.trim(),
    internalNotes: input.internalNotes?.trim() || undefined,
    externalSourceReferences: input.externalSourceReferences?.trim() || undefined,
  });

  saveCommunityState(state);
  return { ok: true, report: updated };
}

/* ---------- Phase 7: Abuse Reporting, Appeals & Proportional Account Safety ---------- */

export function submitCommunityAbuseReport(input: {
  reportId: string;
  reporterUserId: string;
  category: CommunityAbuseCategory;
  description: string;
}):
  | { ok: true; abuseReport: CommunityAbuseReportRecord }
  | { ok: false; status: number; code: string; message: string } {
  const state = loadCommunityState();
  const report = state.reports.find((r) => r.id === input.reportId);
  if (!report) {
    return { ok: false, status: 404, code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' };
  }

  // Prevent repeat abuse of the reporting button by the same user on the same report
  const existingOpen = state.abuseReports.find(
    (a) =>
      a.reportId === input.reportId &&
      a.reporterUserId === input.reporterUserId &&
      (a.status === 'OPEN' || a.status === 'UNDER_REVIEW')
  );
  if (existingOpen) {
    return {
      ok: false,
      status: 429,
      code: 'DUPLICATE_ABUSE_REPORT',
      message: 'Anda sudah memiliki laporan pelanggaran aktif untuk konten ini yang sedang ditinjau.',
    };
  }

  const record: CommunityAbuseReportRecord = {
    id: `cabu_${crypto.randomUUID().slice(0, 12)}`,
    reportId: input.reportId,
    reporterUserId: input.reporterUserId,
    category: input.category,
    description: input.description.trim(),
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };
  state.abuseReports.push(record);

  appendModerationAuditEvent(state, {
    reportId: input.reportId,
    moderatorId: input.reporterUserId,
    moderatorRole: 'APPLICANT',
    action: 'ABUSE_REPORT_FILED',
    reason: `Laporan penyalahgunaan diterima (${input.category}).`,
  });

  saveCommunityState(state);
  return { ok: true, abuseReport: record };
}

export function resolveCommunityAbuseReport(input: {
  abuseReportId: string;
  moderatorId: string;
  moderatorRole: UserRole;
  status: Extract<CommunityAbuseStatus, 'UNDER_REVIEW' | 'RESOLVED_VALID' | 'DISMISSED'>;
  resolutionNotes: string;
  flagOrArchiveReport?: boolean;
}):
  | { ok: true; abuseReport: CommunityAbuseReportRecord }
  | { ok: false; status: number; code: string; message: string } {
  if (input.moderatorRole !== 'MODERATOR' && input.moderatorRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang berwenang.' };
  }
  const state = loadCommunityState();
  const idx = state.abuseReports.findIndex((a) => a.id === input.abuseReportId);
  if (idx === -1) {
    return { ok: false, status: 404, code: 'ABUSE_REPORT_NOT_FOUND', message: 'Laporan penyalahgunaan tidak ditemukan.' };
  }

  const existing = state.abuseReports[idx];
  const nowIso = new Date().toISOString();
  const updated: CommunityAbuseReportRecord = {
    ...existing,
    status: input.status,
    resolutionNotes: input.resolutionNotes.trim(),
    resolvedBy: input.moderatorId,
    resolvedAt: nowIso,
  };
  state.abuseReports[idx] = updated;

  if (input.flagOrArchiveReport && input.status === 'RESOLVED_VALID') {
    const rIdx = state.reports.findIndex((r) => r.id === existing.reportId);
    if (rIdx !== -1) {
      const prev = state.reports[rIdx].moderationStatus;
      state.reports[rIdx] = {
        ...state.reports[rIdx],
        moderationStatus: 'FLAGGED',
        verificationLabel: 'UNCONFIRMED',
        correctionNotice: `Ditangguhkan setelah tinjauan laporan pelanggaran: ${input.resolutionNotes.trim()}`,
        updatedAt: nowIso,
      };
      appendModerationAuditEvent(state, {
        reportId: existing.reportId,
        moderatorId: input.moderatorId,
        moderatorRole: input.moderatorRole,
        action: 'REPORT_FLAGGED_FROM_ABUSE',
        previousStatus: prev,
        newStatus: 'FLAGGED',
        reason: input.resolutionNotes.trim(),
      });
    }
  }

  saveCommunityState(state);
  return { ok: true, abuseReport: updated };
}

export function submitCommunityAppeal(input: {
  reportId: string;
  appellantUserId: string;
  reason: string;
}):
  | { ok: true; appeal: CommunityAppealRecord }
  | { ok: false; status: number; code: string; message: string } {
  const state = loadCommunityState();
  const report = state.reports.find((r) => r.id === input.reportId);
  if (!report) {
    return { ok: false, status: 404, code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' };
  }
  if (report.submitterUserId !== input.appellantUserId) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_APPEAL_OWNER',
      message: 'Hanya pemilik laporan yang berhak mengajukan banding.',
    };
  }

  const openAppeal = state.appeals.find(
    (a) => a.reportId === report.id && (a.status === 'OPEN' || a.status === 'UNDER_REVIEW')
  );
  if (openAppeal) {
    return {
      ok: false,
      status: 429,
      code: 'APPEAL_ALREADY_OPEN',
      message: 'Sudah ada pengajuan banding yang sedang ditinjau untuk laporan ini.',
    };
  }

  const appeal: CommunityAppealRecord = {
    id: `capl_${crypto.randomUUID().slice(0, 12)}`,
    reportId: report.id,
    appellantUserId: input.appellantUserId,
    reason: input.reason.trim(),
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };
  state.appeals.push(appeal);

  appendModerationAuditEvent(state, {
    reportId: report.id,
    moderatorId: input.appellantUserId,
    moderatorRole: 'APPLICANT',
    action: 'APPEAL_SUBMITTED',
    reason: `Banding diajukan oleh pemohon: ${input.reason.trim().slice(0, 140)}`,
  });

  saveCommunityState(state);
  return { ok: true, appeal };
}

export function decideCommunityAppeal(input: {
  appealId: string;
  moderatorId: string;
  moderatorRole: UserRole;
  status: Extract<CommunityAppealStatus, 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED'>;
  decisionNotes: string;
}):
  | { ok: true; appeal: CommunityAppealRecord }
  | { ok: false; status: number; code: string; message: string } {
  if (input.moderatorRole !== 'MODERATOR' && input.moderatorRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang berwenang.' };
  }
  const state = loadCommunityState();
  const idx = state.appeals.findIndex((a) => a.id === input.appealId);
  if (idx === -1) {
    return { ok: false, status: 404, code: 'APPEAL_NOT_FOUND', message: 'Banding tidak ditemukan.' };
  }
  const existing = state.appeals[idx];
  if (existing.appellantUserId === input.moderatorId) {
    return {
      ok: false,
      status: 403,
      code: 'SELF_APPROVAL_FORBIDDEN',
      message: 'Pemohon dilarang memutus bandingnya sendiri.',
    };
  }

  const nowIso = new Date().toISOString();
  const updated: CommunityAppealRecord = {
    ...existing,
    status: input.status,
    decisionNotes: input.decisionNotes.trim(),
    decidedBy: input.moderatorId,
    decidedAt: nowIso,
  };
  state.appeals[idx] = updated;

  const rIdx = state.reports.findIndex((r) => r.id === existing.reportId);
  if (rIdx !== -1 && input.status === 'ACCEPTED') {
    const prev = state.reports[rIdx].moderationStatus;
    state.reports[rIdx] = {
      ...state.reports[rIdx],
      moderationStatus: 'UNDER_REVIEW',
      verificationLabel: 'UNDER_VERIFICATION',
      updatedAt: nowIso,
    };
    appendModerationAuditEvent(state, {
      reportId: existing.reportId,
      moderatorId: input.moderatorId,
      moderatorRole: input.moderatorRole,
      action: 'APPEAL_ACCEPTED_REOPENED',
      previousStatus: prev,
      newStatus: 'UNDER_REVIEW',
      reason: input.decisionNotes.trim(),
    });
  } else {
    appendModerationAuditEvent(state, {
      reportId: existing.reportId,
      moderatorId: input.moderatorId,
      moderatorRole: input.moderatorRole,
      action: `APPEAL_${input.status}`,
      reason: input.decisionNotes.trim(),
    });
  }

  saveCommunityState(state);
  return { ok: true, appeal: updated };
}

export function applyAccountEnforcement(input: {
  targetUserId: string;
  action: AccountEnforcementAction;
  violationCategory: CommunityAbuseCategory;
  reason: string;
  moderatorId: string;
  moderatorRole: UserRole;
  durationHours?: number;
}):
  | { ok: true; enforcement: CommunityAccountEnforcementRecord }
  | { ok: false; status: number; code: string; message: string } {
  if (input.moderatorRole !== 'MODERATOR' && input.moderatorRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang berwenang.' };
  }
  if (input.action === 'PERMANENT_SUSPENSION' && input.moderatorRole !== 'ADMIN') {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_ADMIN_ONLY',
      message: 'Penangguhan akun permanen memerlukan keputusan Administrator.',
    };
  }
  if (!input.reason || input.reason.trim().length < 5) {
    return {
      ok: false,
      status: 400,
      code: 'MANDATORY_REASON_REQUIRED',
      message: 'Alasan penindakan proporsional wajib diisi.',
    };
  }

  const state = loadCommunityState();
  const now = new Date();
  const expiresAt =
    input.action === 'TEMPORARY_SUSPENSION'
      ? new Date(now.getTime() + (input.durationHours ?? 72) * 60 * 60 * 1000).toISOString()
      : undefined;

  const enforcement: CommunityAccountEnforcementRecord = {
    id: `cenf_${crypto.randomUUID().slice(0, 12)}`,
    targetUserId: input.targetUserId,
    action: input.action,
    reason: input.reason.trim(),
    violationCategory: input.violationCategory,
    moderatorId: input.moderatorId,
    expiresAt,
    createdAt: now.toISOString(),
  };

  state.enforcements.push(enforcement);
  saveCommunityState(state);
  return { ok: true, enforcement };
}

/* ---------- Phase 6 & 8: Public Feed, Detail, General Map Layer & Quality Metrics ---------- */

function buildGeneralLocation(report: CommunityReportRecord): string {
  // Public location precision is never finer than village/kelurahan
  const parts = [report.villageName, report.regencyName, report.provinceName].filter(Boolean);
  return parts.join(', ');
}

export function listPublicCommunityReports(filters?: {
  category?: CommunityReportCategory;
  provinceCode?: string;
}): PublicCommunityReportDTO[] {
  const state = loadCommunityState();
  return state.reports
    .filter((r) => {
      if (r.moderationStatus !== 'APPROVED') return false;
      if (filters?.category && r.category !== filters.category) return false;
      if (filters?.provinceCode && r.provinceCode !== filters.provinceCode) return false;
      return true;
    })
    .map((r) => {
      const approvedEv = state.evidence.filter(
        (e) =>
          e.reportId === r.id &&
          e.isPublicApproved &&
          !e.privacyRedactionRequired &&
          !e.hasQrisMarker
      );
      return {
        id: r.id,
        sourceKind: 'COMMUNITY_SUBMITTED' as const,
        sourceBadgeLabel: 'Laporan Komunitas (Terverifikasi Moderator)',
        category: r.category,
        title: r.title,
        description: r.description,
        generalLocation: buildGeneralLocation(r),
        provinceCode: r.provinceCode,
        provinceName: r.provinceName,
        observedAt: r.observedAt,
        publishedAt: r.publishedAt ?? r.updatedAt,
        updatedAt: r.updatedAt,
        verificationLabel: r.verificationLabel,
        hasApprovedEvidence: approvedEv.length > 0,
        approvedEvidenceCount: approvedEv.length,
        verificationSummary: r.verificationSummary,
        correctionNotice: r.correctionNotice,
      };
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export function getPublicCommunityReportDetail(
  reportId: string,
  session?: SessionUser | null
):
  | {
      ok: true;
      detail: PublicCommunityReportDetailDTO;
      moderationStatus: CommunityModerationStatus;
      isOwnerOrStaffPreview: boolean;
    }
  | { ok: false; status: number; code: string; message: string } {
  const state = loadCommunityState();
  const report = state.reports.find((r) => r.id === reportId);
  if (!report) {
    return { ok: false, status: 404, code: 'REPORT_NOT_FOUND', message: 'Laporan tidak ditemukan.' };
  }

  const isStaff = Boolean(session && (session.role === 'MODERATOR' || session.role === 'ADMIN'));
  const isOwner = Boolean(session && session.userId === report.submitterUserId);

  if (report.moderationStatus !== 'APPROVED' && !isStaff && !isOwner) {
    return {
      ok: false,
      status: 404,
      code: 'REPORT_NOT_PUBLIC',
      message: 'Laporan belum dipublikasikan atau bersifat privat dalam antrean moderasi.',
    };
  }

  const claims = state.claims
    .filter((c) => c.reportId === report.id)
    .map((c) => ({
      id: c.id,
      claimText: c.claimText,
      status: c.status,
      evidenceReference: c.evidenceReference,
      updatedAt: c.updatedAt,
    }));

  const approvedEvidence = state.evidence
    .filter(
      (e) =>
        e.reportId === report.id &&
        e.isPublicApproved &&
        !e.privacyRedactionRequired &&
        !e.hasQrisMarker
    )
    .map((e) => ({
      id: e.id,
      originalFilename: e.originalFilename,
      mimeType: e.mimeType,
      createdAt: e.createdAt,
    }));

  // Public timeline NEVER leaks internal moderation comments or staff user IDs
  const timeline = state.moderationEvents
    .filter((ev) => ev.reportId === report.id)
    .map((ev) => ({
      action: ev.action,
      previousStatus: ev.previousStatus,
      newStatus: ev.newStatus,
      publicReason: ev.reason,
      externalSourceReferences: ev.externalSourceReferences,
      createdAt: ev.createdAt,
    }));

  return {
    ok: true,
    moderationStatus: report.moderationStatus,
    isOwnerOrStaffPreview: report.moderationStatus !== 'APPROVED',
    detail: {
      id: report.id,
      sourceKind: 'COMMUNITY_SUBMITTED',
      sourceBadgeLabel: 'Laporan Komunitas (Terverifikasi Moderator)',
      category: report.category,
      title: report.title,
      description: report.description,
      generalLocation: buildGeneralLocation(report),
      provinceCode: report.provinceCode,
      provinceName: report.provinceName,
      observedAt: report.observedAt,
      publishedAt: report.publishedAt ?? report.updatedAt,
      updatedAt: report.updatedAt,
      verificationLabel: report.verificationLabel,
      hasApprovedEvidence: approvedEvidence.length > 0,
      approvedEvidenceCount: approvedEvidence.length,
      verificationSummary: report.verificationSummary,
      correctionNotice: report.correctionNotice,
      claims,
      approvedEvidence,
      optionalReferenceUrl: report.optionalReferenceUrl,
      timeline,
    },
  };
}

function getProvinceCentroids(): Map<string, [number, number]> {
  if (cachedProvinceCentroids) return cachedProvinceCentroids;
  const map = new Map<string, [number, number]>();
  try {
    const raw = fs.readFileSync(PROVINCES_GEOJSON_PATH, 'utf-8');
    const fc = JSON.parse(raw) as {
      features?: Array<{
        properties?: { code?: string };
        geometry?: { type?: string; coordinates?: unknown };
      }>;
    };
    for (const ft of fc.features ?? []) {
      const code = String(ft.properties?.code ?? '').trim();
      const geom = ft.geometry;
      if (!code || !geom?.coordinates) continue;
      const rings =
        geom.type === 'Polygon'
          ? (geom.coordinates as number[][][])[0]
          : geom.type === 'MultiPolygon'
            ? (geom.coordinates as number[][][][])[0]?.[0]
            : undefined;
      if (!rings || rings.length === 0) continue;
      let minLng = Infinity;
      let maxLng = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (const pt of rings) {
        if (pt[0] < minLng) minLng = pt[0];
        if (pt[0] > maxLng) maxLng = pt[0];
        if (pt[1] < minLat) minLat = pt[1];
        if (pt[1] > maxLat) maxLat = pt[1];
      }
      map.set(code, [(minLng + maxLng) / 2, (minLat + maxLat) / 2]);
    }
  } catch {
    // Fallback centroid if geojson absent in isolated test
  }
  cachedProvinceCentroids = map;
  return map;
}

export function getApprovedCommunityMapGeoJson(): GeoJSON.FeatureCollection {
  const approved = listPublicCommunityReports();
  const centroids = getProvinceCentroids();

  const features: GeoJSON.Feature[] = [];
  for (const r of approved) {
    const center = centroids.get(r.provinceCode);
    if (!center) continue;
    features.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: center,
      },
      properties: {
        id: r.id,
        title: r.title,
        category: r.category,
        generalLocation: r.generalLocation,
        verificationLabel: r.verificationLabel,
        sourceKind: 'COMMUNITY_SUBMITTED',
        publishedAt: r.publishedAt,
      },
    });
  }

  return {
    type: 'FeatureCollection',
    features,
  };
}

export function computeCommunityQualityMetrics(): CommunityQualityMetricsDTO {
  const state = loadCommunityState();
  const totalReports = state.reports.length;
  const approvedReports = state.reports.filter((r) => r.moderationStatus === 'APPROVED').length;

  const reportsWithEvidenceOrRef = state.reports.filter(
    (r) =>
      Boolean(r.optionalReferenceUrl) ||
      state.evidence.some((e) => e.reportId === r.id)
  ).length;

  const evidenceCoveragePct =
    totalReports > 0 ? Math.round((reportsWithEvidenceOrRef / totalReports) * 100) : 0;

  // Average response time between submission and first human moderator decision
  const responseMinutes: number[] = [];
  for (const r of state.reports) {
    const firstMod = state.moderationEvents.find(
      (ev) =>
        ev.reportId === r.id &&
        (ev.moderatorRole === 'MODERATOR' || ev.moderatorRole === 'ADMIN') &&
        ev.action.startsWith('MODERATE_')
    );
    if (firstMod) {
      const diffMs = new Date(firstMod.createdAt).getTime() - new Date(r.submittedAt).getTime();
      if (diffMs >= 0) responseMinutes.push(diffMs / 60_000);
    }
  }
  const avgModerationResponseMinutes =
    responseMinutes.length > 0
      ? Math.round((responseMinutes.reduce((a, b) => a + b, 0) / responseMinutes.length) * 10) / 10
      : null;

  const fundraisingRejectionsOrFlags = state.reports.filter(
    (r) =>
      r.restrictedQueue ||
      state.safetyChecks.some(
        (c) => c.reportId === r.id && c.result === 'FUNDRAISING_RESTRICTED'
      )
  ).length;

  const privacyViolationFlags = state.safetyChecks.filter(
    (c) => c.result === 'PRIVACY_REDACTION_REQUIRED'
  ).length;

  const duplicateCount = state.safetyChecks.filter(
    (c) => c.result === 'DUPLICATE_REPORT'
  ).length;
  const duplicateReportRatePct =
    totalReports > 0 ? Math.round((duplicateCount / totalReports) * 100) : 0;

  const postPublicationCorrections = state.moderationEvents.filter(
    (ev) => ev.action === 'POST_PUBLICATION_CORRECTION'
  ).length;

  const decidedAppeals = state.appeals.filter(
    (a) => a.status === 'ACCEPTED' || a.status === 'REJECTED'
  );
  const acceptedAppeals = decidedAppeals.filter((a) => a.status === 'ACCEPTED').length;
  const appealAcceptanceRatePct =
    decidedAppeals.length > 0
      ? Math.round((acceptedAppeals / decidedAppeals.length) * 100)
      : null;

  const violationsByUser = new Map<string, number>();
  for (const enf of state.enforcements) {
    if (enf.action !== 'REINSTATED') {
      violationsByUser.set(enf.targetUserId, (violationsByUser.get(enf.targetUserId) ?? 0) + 1);
    }
  }
  const repeatViolationUsers = Array.from(violationsByUser.values()).filter((n) => n >= 2).length;

  const pendingModerationWorkload = state.reports.filter(
    (r) =>
      r.moderationStatus === 'PENDING' ||
      r.moderationStatus === 'FLAGGED' ||
      r.moderationStatus === 'UNDER_REVIEW' ||
      r.moderationStatus === 'NEEDS_MORE_INFORMATION'
  ).length;

  return {
    totalReports,
    approvedReports,
    evidenceCoveragePct,
    avgModerationResponseMinutes,
    fundraisingRejectionsOrFlags,
    privacyViolationFlags,
    duplicateReportRatePct,
    postPublicationCorrections,
    appealAcceptanceRatePct,
    repeatViolationUsers,
    pendingModerationWorkload,
  };
}

export function listCommunityAppealsForUser(userId: string): CommunityAppealRecord[] {
  return loadCommunityState()
    .appeals.filter((a) => a.appellantUserId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function listCommunityReportsForUser(userId: string): CommunityReportRecord[] {
  return loadCommunityState()
    .reports.filter((r) => r.submitterUserId === userId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export interface CommunityPaginationMeta {
  page: number;
  limit: number;
  totalCount: number;
  totalPages: number;
  hasMore: boolean;
}

export interface PaginatedCommunityResult<T> {
  items: T[];
  pagination: CommunityPaginationMeta;
}

function clampCommunityPagination(page?: number, limit?: number): { page: number; limit: number } {
  const safePage = typeof page === 'number' && Number.isFinite(page) ? Math.max(1, Math.floor(page)) : 1;
  const safeLimit =
    typeof limit === 'number' && Number.isFinite(limit)
      ? Math.min(50, Math.max(1, Math.floor(limit)))
      : 20;
  return { page: safePage, limit: safeLimit };
}

function buildPaginationMeta(page: number, limit: number, totalCount: number): CommunityPaginationMeta {
  const totalPages = Math.max(1, Math.ceil(totalCount / limit));
  return {
    page,
    limit,
    totalCount,
    totalPages,
    hasMore: page * limit < totalCount,
  };
}

export async function queryPublicCommunityReportsPaginated(filters?: {
  category?: CommunityReportCategory;
  provinceCode?: string;
  page?: number;
  limit?: number;
}): Promise<PaginatedCommunityResult<PublicCommunityReportDTO>> {
  const { page, limit } = clampCommunityPagination(filters?.page, filters?.limit);

  if (shouldUseCommunityDb() && !isDbCircuitOpen()) {
    try {
      const where = {
        moderationStatus: 'APPROVED' as const,
        ...(filters?.category ? { category: filters.category } : {}),
        ...(filters?.provinceCode ? { provinceCode: filters.provinceCode } : {}),
      };
      const [totalCount, rows] = await Promise.all([
        prisma.communityReport.count({ where }),
        prisma.communityReport.findMany({
          where,
          orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
          skip: (page - 1) * limit,
          take: limit,
          include: {
            _count: {
              select: {
                evidence: {
                  where: {
                    isPublicApproved: true,
                    privacyRedactionRequired: false,
                    hasQrisMarker: false,
                  },
                },
              },
            },
          },
        }),
      ]);

      const items: PublicCommunityReportDTO[] = rows.map((r) => ({
        id: r.id,
        sourceKind: 'COMMUNITY_SUBMITTED' as const,
        sourceBadgeLabel: 'Laporan Komunitas (Terverifikasi Moderator)',
        category: r.category,
        title: r.title,
        description: r.description,
        generalLocation: [r.villageName, r.regencyName, r.provinceName].filter(Boolean).join(', '),
        provinceCode: r.provinceCode,
        provinceName: r.provinceName,
        observedAt: r.observedAt ? r.observedAt.toISOString() : undefined,
        publishedAt: (r.publishedAt ?? r.updatedAt).toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        verificationLabel: r.verificationLabel,
        hasApprovedEvidence: r._count.evidence > 0,
        approvedEvidenceCount: r._count.evidence,
        verificationSummary: r.verificationSummary ?? undefined,
        correctionNotice: r.correctionNotice ?? undefined,
      }));

      return { items, pagination: buildPaginationMeta(page, limit, totalCount) };
    } catch {
      await hydrateCommunityStoreFromDb();
    }
  }

  const all = listPublicCommunityReports({
    category: filters?.category,
    provinceCode: filters?.provinceCode,
  });
  const start = (page - 1) * limit;
  return {
    items: all.slice(start, start + limit),
    pagination: buildPaginationMeta(page, limit, all.length),
  };
}

export async function queryUserCommunityReportsPaginated(
  userId: string,
  options?: { page?: number; limit?: number }
): Promise<PaginatedCommunityResult<CommunityReportRecord>> {
  const { page, limit } = clampCommunityPagination(options?.page, options?.limit);

  if (shouldUseCommunityDb() && !isDbCircuitOpen()) {
    try {
      const where = { submitterUserId: userId };
      const [totalCount, rows] = await Promise.all([
        prisma.communityReport.count({ where }),
        prisma.communityReport.findMany({
          where,
          orderBy: { submittedAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);
      const items: CommunityReportRecord[] = rows.map((r) => ({
        id: r.id,
        submitterUserId: r.submitterUserId,
        category: r.category,
        title: r.title,
        description: r.description,
        provinceCode: r.provinceCode,
        provinceName: r.provinceName,
        regencyName: r.regencyName,
        districtName: r.districtName ?? undefined,
        villageName: r.villageName ?? undefined,
        observedAt: r.observedAt ? r.observedAt.toISOString() : undefined,
        submittedAt: r.submittedAt.toISOString(),
        publishedAt: r.publishedAt ? r.publishedAt.toISOString() : undefined,
        updatedAt: r.updatedAt.toISOString(),
        optionalReferenceUrl: r.optionalReferenceUrl ?? undefined,
        moderationStatus: r.moderationStatus,
        verificationLabel: r.verificationLabel,
        overallRiskLevel: r.overallRiskLevel,
        restrictedQueue: r.restrictedQueue,
        privacyRedactionApplied: r.privacyRedactionApplied,
        contentHash: r.contentHash,
        verificationSummary: r.verificationSummary ?? undefined,
        correctionNotice: r.correctionNotice ?? undefined,
        honestyConfirmed: r.honestyConfirmed,
      }));
      return { items, pagination: buildPaginationMeta(page, limit, totalCount) };
    } catch {
      await hydrateCommunityStoreFromDb();
    }
  }

  const all = listCommunityReportsForUser(userId);
  const start = (page - 1) * limit;
  return {
    items: all.slice(start, start + limit),
    pagination: buildPaginationMeta(page, limit, all.length),
  };
}

export function getCommunityModerationOverview(filters?: {
  category?: CommunityReportCategory;
  provinceCode?: string;
  riskLevel?: SafetyRiskLevel;
}): CommunityModerationOverviewDTO {
  const state = loadCommunityState();

  const matchFilter = (r: CommunityReportRecord) => {
    if (filters?.category && r.category !== filters.category) return false;
    if (filters?.provinceCode && r.provinceCode !== filters.provinceCode) return false;
    if (filters?.riskLevel && r.overallRiskLevel !== filters.riskLevel) return false;
    return true;
  };

  const pendingQueue = state.reports.filter(
    (r) => r.moderationStatus === 'PENDING' && !r.restrictedQueue && matchFilter(r)
  );
  const restrictedFundraisingQueue = state.reports.filter(
    (r) => r.restrictedQueue && matchFilter(r)
  );
  const underReviewQueue = state.reports.filter(
    (r) =>
      (r.moderationStatus === 'UNDER_REVIEW' || (r.moderationStatus === 'FLAGGED' && !r.restrictedQueue)) &&
      matchFilter(r)
  );
  const needsMoreInfoQueue = state.reports.filter(
    (r) => r.moderationStatus === 'NEEDS_MORE_INFORMATION' && matchFilter(r)
  );
  const publishedAndCorrectedQueue = state.reports.filter(
    (r) => (r.moderationStatus === 'APPROVED' || Boolean(r.correctionNotice)) && matchFilter(r)
  );

  const safetyChecksByReport: Record<string, CommunitySafetyCheckRecord[]> = {};
  for (const ch of state.safetyChecks) {
    if (!safetyChecksByReport[ch.reportId]) safetyChecksByReport[ch.reportId] = [];
    safetyChecksByReport[ch.reportId].push(ch);
  }

  const claimsByReport: Record<string, CommunityReportClaimRecord[]> = {};
  for (const cl of state.claims) {
    if (!claimsByReport[cl.reportId]) claimsByReport[cl.reportId] = [];
    claimsByReport[cl.reportId].push(cl);
  }

  const evidenceByReport: Record<string, CommunityEvidenceRecord[]> = {};
  for (const ev of state.evidence) {
    if (!evidenceByReport[ev.reportId]) evidenceByReport[ev.reportId] = [];
    evidenceByReport[ev.reportId].push(ev);
  }

  return {
    pendingQueue,
    restrictedFundraisingQueue,
    underReviewQueue,
    needsMoreInfoQueue,
    publishedAndCorrectedQueue,
    safetyChecksByReport,
    claimsByReport,
    evidenceByReport,
    appeals: [...state.appeals].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    abuseReports: [...state.abuseReports].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    enforcements: [...state.enforcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    auditTrail: [...state.moderationEvents].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    metrics: computeCommunityQualityMetrics(),
  };
}
