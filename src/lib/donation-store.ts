import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import { isDbCircuitOpen, prisma } from '@/lib/prisma';
import {
  buildPublicVerificationLabels,
  evaluatePublishEligibility,
  getRequiredVerificationCategories,
  scanCampaignContentForAbuse,
  validateEvidenceUpload,
  validateExternalCampaignUrl,
} from '@/lib/donation-policy';
import { stripImageMetadataForPrivacy } from '@/lib/image-privacy';
import type {
  ApiAuthorizationStatus,
  ApplicantType,
  CampaignApplicationStatus,
  CampaignAuditEventRecord,
  CampaignComplaintRecord,
  CampaignPublicStatus,
  CampaignVerificationRecord,
  ComplaintCategory,
  ComplaintStatus,
  ExternalFundraisingPlatformRecord,
  FundraisingCampaignApplicationRecord,
  FundraisingCampaignRecord,
  FundraisingPlatformSyncLogRecord,
  ModerationQueueOverviewDTO,
  PlatformApiAvailability,
  PlatformApprovalStatus,
  PlatformLegalReviewStatus,
  PrivateEvidenceRecord,
  PublicCampaignDTO,
  PublicPlatformDTO,
  SyncedFinancialsDTO,
  UserRole,
  VerificationCategory,
  VerificationDecision,
} from '@/types/donation';

interface DonationStoreState {
  platforms: ExternalFundraisingPlatformRecord[];
  applications: FundraisingCampaignApplicationRecord[];
  campaigns: FundraisingCampaignRecord[];
  verifications: CampaignVerificationRecord[];
  auditEvents: CampaignAuditEventRecord[];
  syncLogs: FundraisingPlatformSyncLogRecord[];
  complaints: CampaignComplaintRecord[];
  evidence: PrivateEvidenceRecord[];
}

const STATE_FILE_PATH = path.join(process.cwd(), 'data', 'donation-state.json');
const PRIVATE_EVIDENCE_DIR = path.join(process.cwd(), 'data', 'private-evidence');
const PRIVATE_EVIDENCE_BUFFERS = new Map<string, Buffer>();

let memoryOnlyTestMode = false;

function buildSeedPlatforms(nowIso: string): ExternalFundraisingPlatformRecord[] {
  return [
    {
      id: 'plat_kitabisa',
      name: 'Kitabisa',
      officialDomain: 'kitabisa.com',
      officialWebsite: 'https://kitabisa.com',
      legalOperator: 'Ekosistem Yayasan & Entitas Kitabisa Indonesia',
      legalReviewStatus: 'IN_REVIEW',
      verificationStatus: 'PENDING_REVIEW',
      termsUrl: 'https://kitabisa.com/about-us',
      privacyPolicyUrl: 'https://kitabisa.com/privacy-policy',
      verificationProcedures: 'Verifikasi internal penggalang dana & dokumen oleh tim platform.',
      paymentResponsibility: 'Diproses sepenuhnya oleh platform eksternal Kitabisa (bukan Bismillah Menang).',
      refundComplaintUrl: 'https://kitabisa.com',
      fraudReportUrl: 'https://kitabisa.com',
      apiAvailability: 'PRIVATE_B2B_ONLY',
      apiAuthorizationStatus: 'NOT_AUTHORIZED',
      partnershipStatus: 'NOT_PARTNERED',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'plat_benihbaik',
      name: 'BenihBaik',
      officialDomain: 'benihbaik.com',
      officialWebsite: 'https://benihbaik.com',
      legalOperator: 'Yayasan Benih Baik Indonesia (SK Kemenkumham AHU-0011166.AH.01.04.Tahun 2019)',
      legalReviewStatus: 'IN_REVIEW',
      verificationStatus: 'PENDING_REVIEW',
      termsUrl: 'https://benihbaik.com',
      privacyPolicyUrl: 'https://benihbaik.com',
      verificationProcedures: 'Kurasi program & kepatuhan PUB di bawah Yayasan Benih Baik Indonesia.',
      paymentResponsibility: 'Diproses sepenuhnya oleh platform eksternal BenihBaik (bukan Bismillah Menang).',
      refundComplaintUrl: 'https://benihbaik.com',
      fraudReportUrl: 'https://benihbaik.com',
      apiAvailability: 'PRIVATE_B2B_ONLY',
      apiAuthorizationStatus: 'NOT_AUTHORIZED',
      partnershipStatus: 'NOT_PARTNERED',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'plat_pmi',
      name: 'Palang Merah Indonesia (PMI)',
      officialDomain: 'pmi.or.id',
      officialWebsite: 'https://pmi.or.id',
      legalOperator: 'Palang Merah Indonesia (UU No. 1 Tahun 2018 tentang Kepalangmerahan)',
      legalReviewStatus: 'CLEARED',
      verificationStatus: 'APPROVED',
      termsUrl: 'https://pmi.or.id',
      privacyPolicyUrl: 'https://pmi.or.id',
      verificationProcedures: 'Organisasi kemanusiaan nasional berstatus hukum khusus.',
      paymentResponsibility: 'Dikelola langsung oleh Palang Merah Indonesia melalui situs resmi pmi.or.id.',
      refundComplaintUrl: 'https://pmi.or.id',
      fraudReportUrl: 'https://pmi.or.id',
      apiAvailability: 'NONE',
      apiAuthorizationStatus: 'NOT_AUTHORIZED',
      partnershipStatus: 'PUBLIC_OFFICIAL_CHANNEL_ONLY',
      reviewedAt: nowIso,
      reviewedBy: 'system_initial_review',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'plat_baznas',
      name: 'BAZNAS RI',
      officialDomain: 'baznas.go.id',
      officialWebsite: 'https://baznas.go.id',
      legalOperator: 'Badan Amil Zakat Nasional (UU No. 23 Tahun 2011)',
      legalReviewStatus: 'CLEARED',
      verificationStatus: 'APPROVED',
      termsUrl: 'https://baznas.go.id',
      privacyPolicyUrl: 'https://baznas.go.id',
      verificationProcedures: 'Lembaga pemerintah nonstruktural resmi pengelola ZIS dan Tanggap Bencana.',
      paymentResponsibility: 'Dikelola langsung oleh BAZNAS RI melalui situs resmi baznas.go.id.',
      refundComplaintUrl: 'https://baznas.go.id',
      fraudReportUrl: 'https://baznas.go.id',
      apiAvailability: 'NONE',
      apiAuthorizationStatus: 'NOT_AUTHORIZED',
      partnershipStatus: 'PUBLIC_OFFICIAL_CHANNEL_ONLY',
      reviewedAt: nowIso,
      reviewedBy: 'system_initial_review',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

function createInitialState(): DonationStoreState {
  const nowIso = new Date().toISOString();
  return {
    platforms: buildSeedPlatforms(nowIso),
    applications: [],
    campaigns: [],
    verifications: [],
    auditEvents: [],
    syncLogs: [],
    complaints: [],
    evidence: [],
  };
}

let inMemoryState: DonationStoreState | null = null;

function loadState(): DonationStoreState {
  if (inMemoryState) return inMemoryState;

  if (!memoryOnlyTestMode && fs.existsSync(STATE_FILE_PATH)) {
    try {
      const raw = fs.readFileSync(STATE_FILE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as DonationStoreState;
      if (parsed && Array.isArray(parsed.platforms)) {
        inMemoryState = parsed;
        return inMemoryState;
      }
    } catch {
      // Fallback to fresh seed if corrupted
    }
  }

  inMemoryState = createInitialState();
  return inMemoryState;
}

function saveState(state: DonationStoreState): void {
  inMemoryState = state;
  if (memoryOnlyTestMode) return;

  try {
    fs.mkdirSync(path.dirname(STATE_FILE_PATH), { recursive: true });
    fs.writeFileSync(STATE_FILE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch {
    // Non-fatal in read-only serverless runtime
  }
}

export function resetDonationStoreForTests(): void {
  memoryOnlyTestMode = true;
  PRIVATE_EVIDENCE_BUFFERS.clear();
  inMemoryState = createInitialState();
}

/* ---------- Neon PostgreSQL Persistence & Hydration Layer ---------- */

function shouldUseDonationDb(): boolean {
  return !memoryOnlyTestMode && Boolean(process.env.DATABASE_URL?.trim()) && !isDbCircuitOpen();
}

export async function hydrateDonationStoreFromDb(): Promise<void> {
  if (!shouldUseDonationDb()) return;

  try {
    let platforms = await prisma.externalFundraisingPlatform.findMany();
    if (platforms.length === 0) {
      const seeds = buildSeedPlatforms(new Date().toISOString());
      await prisma.externalFundraisingPlatform.createMany({
        data: seeds.map((p) => ({
          id: p.id,
          name: p.name,
          officialDomain: p.officialDomain,
          officialWebsite: p.officialWebsite,
          legalOperator: p.legalOperator,
          legalReviewStatus: p.legalReviewStatus,
          verificationStatus: p.verificationStatus,
          termsUrl: p.termsUrl ?? null,
          privacyPolicyUrl: p.privacyPolicyUrl ?? null,
          verificationProcedures: p.verificationProcedures ?? null,
          paymentResponsibility: p.paymentResponsibility,
          refundComplaintUrl: p.refundComplaintUrl ?? null,
          fraudReportUrl: p.fraudReportUrl ?? null,
          apiAvailability: p.apiAvailability,
          apiDocsUrl: p.apiDocsUrl ?? null,
          apiAuthorizationStatus: p.apiAuthorizationStatus,
          partnershipStatus: p.partnershipStatus,
          reviewedAt: p.reviewedAt ? new Date(p.reviewedAt) : null,
          reviewedBy: p.reviewedBy ?? null,
          createdAt: new Date(p.createdAt),
          updatedAt: new Date(p.updatedAt),
        })),
        skipDuplicates: true,
      });
      platforms = await prisma.externalFundraisingPlatform.findMany();
    }

    const [
      applications,
      campaigns,
      verifications,
      auditEvents,
      syncLogs,
      complaints,
      evidence,
    ] = await Promise.all([
      prisma.fundraisingCampaignApplication.findMany(),
      prisma.fundraisingCampaign.findMany(),
      prisma.campaignVerification.findMany(),
      prisma.campaignAuditEvent.findMany(),
      prisma.fundraisingPlatformSyncLog.findMany(),
      prisma.campaignComplaint.findMany(),
      prisma.privateEvidenceRecord.findMany(),
    ]);

    inMemoryState = {
      platforms: platforms.map((p) => ({
        id: p.id,
        name: p.name,
        officialDomain: p.officialDomain,
        officialWebsite: p.officialWebsite,
        legalOperator: p.legalOperator,
        legalReviewStatus: p.legalReviewStatus,
        verificationStatus: p.verificationStatus,
        termsUrl: p.termsUrl ?? undefined,
        privacyPolicyUrl: p.privacyPolicyUrl ?? undefined,
        verificationProcedures: p.verificationProcedures ?? undefined,
        paymentResponsibility: p.paymentResponsibility,
        refundComplaintUrl: p.refundComplaintUrl ?? undefined,
        fraudReportUrl: p.fraudReportUrl ?? undefined,
        apiAvailability: p.apiAvailability,
        apiDocsUrl: p.apiDocsUrl ?? undefined,
        apiAuthorizationStatus: p.apiAuthorizationStatus,
        partnershipStatus: p.partnershipStatus,
        reviewedAt: p.reviewedAt ? p.reviewedAt.toISOString() : undefined,
        reviewedBy: p.reviewedBy ?? undefined,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
      applications: applications.map((a) => ({
        id: a.id,
        applicantUserId: a.applicantUserId,
        applicantType: a.applicantType,
        organizationId: a.organizationId ?? undefined,
        organizationLegalName: a.organizationLegalName ?? undefined,
        organizationRegNumber: a.organizationRegNumber ?? undefined,
        groupName: a.groupName ?? undefined,
        authorizedRepresentative: a.authorizedRepresentative,
        title: a.title,
        description: a.description,
        purpose: a.purpose,
        disasterContext: a.disasterContext,
        beneficiaryDescription: a.beneficiaryDescription,
        relationshipToBeneficiaries: a.relationshipToBeneficiaries,
        provinceCode: a.provinceCode ?? undefined,
        regencyCode: a.regencyCode ?? undefined,
        externalPlatformId: a.externalPlatformId,
        externalCampaignUrl: a.externalCampaignUrl,
        campaignExpiresAt: a.campaignExpiresAt.toISOString(),
        accountabilityPlan: a.accountabilityPlan,
        legalBasisNotes: a.legalBasisNotes ?? undefined,
        applicationStatus: a.applicationStatus,
        submittedAt: (a.submittedAt ?? a.createdAt).toISOString(),
        reviewedAt: a.reviewedAt ? a.reviewedAt.toISOString() : undefined,
        createdAt: a.createdAt.toISOString(),
        updatedAt: a.updatedAt.toISOString(),
      })),
      campaigns: campaigns.map((c) => ({
        id: c.id,
        applicationId: c.applicationId,
        title: c.title,
        publicDescription: c.publicDescription,
        purpose: c.purpose,
        organizerDisplayName: c.organizerDisplayName,
        applicantType: c.applicantType,
        disasterContext: c.disasterContext,
        provinceCode: c.provinceCode ?? undefined,
        regencyCode: c.regencyCode ?? undefined,
        externalPlatformId: c.externalPlatformId,
        externalCampaignId: c.externalCampaignId ?? undefined,
        externalCampaignUrl: c.externalCampaignUrl,
        integrationMethod: c.integrationMethod,
        publicStatus: c.publicStatus,
        verificationSummary: c.verificationSummary,
        verificationLabels: Array.isArray(c.verificationBadges)
          ? (c.verificationBadges as string[])
          : [],
        syncedFinancials: (c.syncedFinancials as SyncedFinancialsDTO | null) ?? null,
        verifiedAt: c.verifiedAt.toISOString(),
        lastCheckedAt: c.lastCheckedAt.toISOString(),
        lastSyncedAt: c.lastSyncedAt ? c.lastSyncedAt.toISOString() : undefined,
        expiresAt: c.expiresAt.toISOString(),
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      verifications: verifications.map((v) => ({
        id: v.id,
        applicationId: v.applicationId,
        campaignId: v.campaignId ?? undefined,
        reviewerId: v.reviewerId,
        verificationCategory: v.verificationCategory,
        decision: v.decision,
        evidenceReferences: v.evidenceReferences ?? undefined,
        internalNotes: v.internalNotes ?? undefined,
        createdAt: v.createdAt.toISOString(),
      })),
      auditEvents: auditEvents.map((au) => ({
        id: au.id,
        campaignId: au.campaignId ?? undefined,
        applicationId: au.applicationId ?? undefined,
        platformId: au.platformId ?? undefined,
        actorId: au.actorId,
        actorRole: au.actorRole,
        action: au.action,
        previousValue: au.previousValue ?? undefined,
        newValue: au.newValue ?? undefined,
        reason: au.reason,
        createdAt: au.createdAt.toISOString(),
      })),
      syncLogs: syncLogs.map((s) => ({
        id: s.id,
        platformId: s.platformId,
        campaignId: s.campaignId,
        syncStatus: s.syncStatus as FundraisingPlatformSyncLogRecord['syncStatus'],
        syncTimestamp: s.syncTimestamp.toISOString(),
        errorCode: s.errorCode ?? undefined,
        errorSummary: s.errorSummary ?? undefined,
      })),
      complaints: complaints.map((cm) => ({
        id: cm.id,
        campaignId: cm.campaignId,
        reporterType: cm.reporterType,
        category: cm.category,
        description: cm.description,
        status: cm.status,
        resolutionNotes: cm.resolutionNotes ?? undefined,
        resolvedBy: cm.resolvedBy ?? undefined,
        resolvedAt: cm.resolvedAt ? cm.resolvedAt.toISOString() : undefined,
        createdAt: cm.createdAt.toISOString(),
      })),
      evidence: evidence.map((ev) => ({
        id: ev.id,
        applicationId: ev.applicationId,
        applicantUserId: ev.applicantUserId,
        documentType: ev.documentType as PrivateEvidenceRecord['documentType'],
        originalFilename: ev.originalFilename,
        mimeType: ev.mimeType,
        sizeBytes: ev.sizeBytes,
        sha256: ev.sha256,
        storageKey: ev.storageKey,
        retentionUntil: ev.retentionUntil.toISOString(),
        createdAt: ev.createdAt.toISOString(),
      })),
    };
  } catch (err) {
    console.warn(
      '[donation-db] Hydration fallback:',
      err instanceof Error ? err.message.split('\n')[0].slice(0, 140) : 'Unknown error'
    );
  }
}

export async function persistDonationStateToDb(): Promise<void> {
  if (!shouldUseDonationDb()) return;
  const state = loadState();

  try {
    for (const p of state.platforms) {
      await prisma.externalFundraisingPlatform.upsert({
        where: { id: p.id },
        create: {
          id: p.id,
          name: p.name,
          officialDomain: p.officialDomain,
          officialWebsite: p.officialWebsite,
          legalOperator: p.legalOperator,
          legalReviewStatus: p.legalReviewStatus,
          verificationStatus: p.verificationStatus,
          termsUrl: p.termsUrl ?? null,
          privacyPolicyUrl: p.privacyPolicyUrl ?? null,
          verificationProcedures: p.verificationProcedures ?? null,
          paymentResponsibility: p.paymentResponsibility,
          refundComplaintUrl: p.refundComplaintUrl ?? null,
          fraudReportUrl: p.fraudReportUrl ?? null,
          apiAvailability: p.apiAvailability,
          apiDocsUrl: p.apiDocsUrl ?? null,
          apiAuthorizationStatus: p.apiAuthorizationStatus,
          partnershipStatus: p.partnershipStatus,
          reviewedAt: p.reviewedAt ? new Date(p.reviewedAt) : null,
          reviewedBy: p.reviewedBy ?? null,
          createdAt: new Date(p.createdAt),
          updatedAt: new Date(p.updatedAt),
        },
        update: {
          legalReviewStatus: p.legalReviewStatus,
          verificationStatus: p.verificationStatus,
          apiAvailability: p.apiAvailability,
          apiAuthorizationStatus: p.apiAuthorizationStatus,
          partnershipStatus: p.partnershipStatus,
          reviewedAt: p.reviewedAt ? new Date(p.reviewedAt) : null,
          reviewedBy: p.reviewedBy ?? null,
          updatedAt: new Date(p.updatedAt),
        },
      });
    }

    for (const a of state.applications) {
      await prisma.fundraisingCampaignApplication.upsert({
        where: { id: a.id },
        create: {
          id: a.id,
          applicantUserId: a.applicantUserId,
          applicantType: a.applicantType,
          organizationId: a.organizationId ?? null,
          organizationLegalName: a.organizationLegalName ?? null,
          organizationRegNumber: a.organizationRegNumber ?? null,
          groupName: a.groupName ?? null,
          authorizedRepresentative: a.authorizedRepresentative,
          title: a.title,
          description: a.description,
          purpose: a.purpose,
          disasterContext: a.disasterContext,
          beneficiaryDescription: a.beneficiaryDescription,
          relationshipToBeneficiaries: a.relationshipToBeneficiaries,
          provinceCode: a.provinceCode ?? null,
          regencyCode: a.regencyCode ?? null,
          externalPlatformId: a.externalPlatformId,
          externalCampaignUrl: a.externalCampaignUrl,
          campaignExpiresAt: new Date(a.campaignExpiresAt),
          accountabilityPlan: a.accountabilityPlan,
          legalBasisNotes: a.legalBasisNotes ?? null,
          applicationStatus: a.applicationStatus,
          submittedAt: a.submittedAt ? new Date(a.submittedAt) : null,
          reviewedAt: a.reviewedAt ? new Date(a.reviewedAt) : null,
          createdAt: new Date(a.createdAt),
          updatedAt: new Date(a.updatedAt),
        },
        update: {
          applicationStatus: a.applicationStatus,
          reviewedAt: a.reviewedAt ? new Date(a.reviewedAt) : null,
          updatedAt: new Date(a.updatedAt),
        },
      });
    }

    for (const c of state.campaigns) {
      const syncedJson = c.syncedFinancials
        ? (c.syncedFinancials as unknown as Prisma.InputJsonValue)
        : Prisma.JsonNull;
      const badgesJson = c.verificationLabels as unknown as Prisma.InputJsonValue;

      await prisma.fundraisingCampaign.upsert({
        where: { id: c.id },
        create: {
          id: c.id,
          applicationId: c.applicationId,
          title: c.title,
          publicDescription: c.publicDescription,
          purpose: c.purpose,
          organizerDisplayName: c.organizerDisplayName,
          applicantType: c.applicantType,
          disasterContext: c.disasterContext,
          provinceCode: c.provinceCode ?? null,
          regencyCode: c.regencyCode ?? null,
          externalPlatformId: c.externalPlatformId,
          externalCampaignId: c.externalCampaignId ?? null,
          externalCampaignUrl: c.externalCampaignUrl,
          integrationMethod: c.integrationMethod,
          publicStatus: c.publicStatus,
          verificationSummary: c.verificationSummary,
          verificationBadges: badgesJson,
          syncedFinancials: syncedJson,
          verifiedAt: new Date(c.verifiedAt),
          lastCheckedAt: new Date(c.lastCheckedAt),
          lastSyncedAt: c.lastSyncedAt ? new Date(c.lastSyncedAt) : null,
          expiresAt: new Date(c.expiresAt),
          createdAt: new Date(c.createdAt),
          updatedAt: new Date(c.updatedAt),
        },
        update: {
          externalCampaignUrl: c.externalCampaignUrl,
          integrationMethod: c.integrationMethod,
          publicStatus: c.publicStatus,
          verificationSummary: c.verificationSummary,
          verificationBadges: badgesJson,
          syncedFinancials: syncedJson,
          lastCheckedAt: new Date(c.lastCheckedAt),
          lastSyncedAt: c.lastSyncedAt ? new Date(c.lastSyncedAt) : null,
          updatedAt: new Date(c.updatedAt),
        },
      });
    }

    if (state.verifications.length > 0) {
      await prisma.campaignVerification.createMany({
        data: state.verifications.map((v) => ({
          id: v.id,
          applicationId: v.applicationId,
          campaignId: v.campaignId ?? null,
          reviewerId: v.reviewerId,
          verificationCategory: v.verificationCategory,
          decision: v.decision,
          evidenceReferences: v.evidenceReferences ?? null,
          internalNotes: v.internalNotes ?? null,
          createdAt: new Date(v.createdAt),
        })),
        skipDuplicates: true,
      });
    }

    for (const cm of state.complaints) {
      await prisma.campaignComplaint.upsert({
        where: { id: cm.id },
        create: {
          id: cm.id,
          campaignId: cm.campaignId,
          reporterType: cm.reporterType,
          category: cm.category,
          description: cm.description,
          status: cm.status,
          resolutionNotes: cm.resolutionNotes ?? null,
          resolvedBy: cm.resolvedBy ?? null,
          resolvedAt: cm.resolvedAt ? new Date(cm.resolvedAt) : null,
          createdAt: new Date(cm.createdAt),
        },
        update: {
          status: cm.status,
          resolutionNotes: cm.resolutionNotes ?? null,
          resolvedBy: cm.resolvedBy ?? null,
          resolvedAt: cm.resolvedAt ? new Date(cm.resolvedAt) : null,
        },
      });
    }

    for (const ev of state.evidence) {
      await prisma.privateEvidenceRecord.upsert({
        where: { id: ev.id },
        create: {
          id: ev.id,
          applicationId: ev.applicationId,
          applicantUserId: ev.applicantUserId,
          documentType: ev.documentType,
          originalFilename: ev.originalFilename,
          mimeType: ev.mimeType,
          sizeBytes: ev.sizeBytes,
          sha256: ev.sha256,
          storageKey: ev.storageKey,
          retentionUntil: new Date(ev.retentionUntil),
          createdAt: new Date(ev.createdAt),
        },
        update: {
          sizeBytes: ev.sizeBytes,
        },
      });

      const buf = PRIVATE_EVIDENCE_BUFFERS.get(ev.storageKey);
      if (buf) {
        await prisma.privateFileBlob.upsert({
          where: { storageKey: ev.storageKey },
          create: {
            storageKey: ev.storageKey,
            mimeType: ev.mimeType,
            bytes: Uint8Array.from(buf),
          },
          update: {
            mimeType: ev.mimeType,
            bytes: Uint8Array.from(buf),
          },
        });
      }
    }

    if (state.auditEvents.length > 0) {
      await prisma.campaignAuditEvent.createMany({
        data: state.auditEvents.map((au) => ({
          id: au.id,
          campaignId: au.campaignId ?? null,
          applicationId: au.applicationId ?? null,
          platformId: au.platformId ?? null,
          actorId: au.actorId,
          actorRole: au.actorRole,
          action: au.action,
          previousValue: au.previousValue ?? null,
          newValue: au.newValue ?? null,
          reason: au.reason,
          createdAt: new Date(au.createdAt),
        })),
        skipDuplicates: true,
      });
    }

    if (state.syncLogs.length > 0) {
      await prisma.fundraisingPlatformSyncLog.createMany({
        data: state.syncLogs.map((s) => ({
          id: s.id,
          platformId: s.platformId,
          campaignId: s.campaignId,
          syncStatus: s.syncStatus,
          syncTimestamp: new Date(s.syncTimestamp),
          errorCode: s.errorCode ?? null,
          errorSummary: s.errorSummary ?? null,
        })),
        skipDuplicates: true,
      });
    }
  } catch (err) {
    console.warn(
      '[donation-db] Persist warning:',
      err instanceof Error ? err.message.split('\n')[0].slice(0, 140) : 'Unknown error'
    );
  }
}

export async function readPrivateEvidenceBytesWithDb(record: PrivateEvidenceRecord): Promise<Buffer | null> {
  const local = readPrivateEvidenceBytes(record);
  if (local) return local;

  if (!shouldUseDonationDb()) return null;

  try {
    const blob = await prisma.privateFileBlob.findUnique({
      where: { storageKey: record.storageKey },
    });
    if (!blob) return null;
    const buf = Buffer.from(blob.bytes);
    PRIVATE_EVIDENCE_BUFFERS.set(record.storageKey, buf);
    return buf;
  } catch {
    return null;
  }
}

function appendAuditEvent(
  state: DonationStoreState,
  event: Omit<CampaignAuditEventRecord, 'id' | 'createdAt'>
): CampaignAuditEventRecord {
  const created: CampaignAuditEventRecord = {
    id: `aud_${crypto.randomUUID().slice(0, 12)}`,
    createdAt: new Date().toISOString(),
    ...event,
  };
  state.auditEvents.push(created);
  return created;
}

/**
 * Audit trail is strictly append-only. Any attempt to edit or delete existing audit rows is rejected.
 */
export function attemptAuditMutation(): never {
  throw new Error('AUDIT_LOG_IMMUTABLE: Log audit bersifat append-only dan tidak boleh diubah atau dihapus.');
}

/* ---------- Platform Queries & Admin Approval ---------- */

export function listPlatformsPublic(): PublicPlatformDTO[] {
  const state = loadState();
  return state.platforms.map((p) => ({
    id: p.id,
    name: p.name,
    officialDomain: p.officialDomain,
    officialWebsite: p.officialWebsite,
    legalOperator: p.legalOperator,
    legalReviewStatus: p.legalReviewStatus,
    verificationStatus: p.verificationStatus,
    termsUrl: p.termsUrl,
    privacyPolicyUrl: p.privacyPolicyUrl,
    verificationProcedures: p.verificationProcedures,
    paymentResponsibility: p.paymentResponsibility,
    refundComplaintUrl: p.refundComplaintUrl,
    fraudReportUrl: p.fraudReportUrl,
    apiAvailability: p.apiAvailability,
    apiDocsUrl: p.apiDocsUrl,
    apiAuthorizationStatus: p.apiAuthorizationStatus,
    partnershipStatus: p.partnershipStatus,
    reviewedAt: p.reviewedAt,
  }));
}

export function getPlatformById(id: string): ExternalFundraisingPlatformRecord | undefined {
  return loadState().platforms.find((p) => p.id === id);
}

export function adminUpdatePlatform(input: {
  platformId: string;
  actorId: string;
  actorRole: UserRole;
  verificationStatus?: PlatformApprovalStatus;
  legalReviewStatus?: PlatformLegalReviewStatus;
  apiAvailability?: PlatformApiAvailability;
  apiAuthorizationStatus?: ApiAuthorizationStatus;
  partnershipStatus?: string;
  reason: string;
}): ExternalFundraisingPlatformRecord {
  if (input.actorRole !== 'ADMIN') {
    throw new Error('FORBIDDEN_ADMIN_ONLY: Hanya administrator yang berwenang mengubah status platform eksternal.');
  }
  const state = loadState();
  const idx = state.platforms.findIndex((p) => p.id === input.platformId);
  if (idx === -1) throw new Error('PLATFORM_NOT_FOUND');

  const existing = state.platforms[idx];
  const prevStatus = existing.verificationStatus;
  const nowIso = new Date().toISOString();

  const updated: ExternalFundraisingPlatformRecord = {
    ...existing,
    verificationStatus: input.verificationStatus ?? existing.verificationStatus,
    legalReviewStatus: input.legalReviewStatus ?? existing.legalReviewStatus,
    apiAvailability: input.apiAvailability ?? existing.apiAvailability,
    apiAuthorizationStatus: input.apiAuthorizationStatus ?? existing.apiAuthorizationStatus,
    partnershipStatus: input.partnershipStatus ?? existing.partnershipStatus,
    reviewedAt: nowIso,
    reviewedBy: input.actorId,
    updatedAt: nowIso,
  };

  state.platforms[idx] = updated;
  appendAuditEvent(state, {
    platformId: updated.id,
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: 'PLATFORM_STATUS_UPDATED',
    previousValue: prevStatus,
    newValue: updated.verificationStatus,
    reason: input.reason,
  });

  // If platform is suspended/rejected/expired, automatically suspend active campaigns on that platform
  if (
    updated.verificationStatus === 'SUSPENDED' ||
    updated.verificationStatus === 'REJECTED' ||
    updated.verificationStatus === 'EXPIRED'
  ) {
    for (let i = 0; i < state.campaigns.length; i++) {
      if (state.campaigns[i].externalPlatformId === updated.id && state.campaigns[i].publicStatus === 'ACTIVE') {
        const oldStatus = state.campaigns[i].publicStatus;
        state.campaigns[i] = {
          ...state.campaigns[i],
          publicStatus: 'SUSPENDED',
          updatedAt: nowIso,
        };
        appendAuditEvent(state, {
          campaignId: state.campaigns[i].id,
          platformId: updated.id,
          actorId: input.actorId,
          actorRole: input.actorRole,
          action: 'CAMPAIGN_AUTO_SUSPENDED_PLATFORM',
          previousValue: oldStatus,
          newValue: 'SUSPENDED',
          reason: `Platform ${updated.name} berstatus ${updated.verificationStatus}: ${input.reason}`,
        });
      }
    }
  }

  saveState(state);
  return updated;
}

/* ---------- Campaign Application & Private Evidence ---------- */

export interface SubmitApplicationInput {
  applicantUserId: string;
  applicantType: ApplicantType;
  organizationId?: string;
  organizationLegalName?: string;
  organizationRegNumber?: string;
  groupName?: string;
  authorizedRepresentative: string;
  title: string;
  description: string;
  purpose: string;
  disasterContext: string;
  beneficiaryDescription: string;
  relationshipToBeneficiaries: string;
  provinceCode?: string;
  regencyCode?: string;
  externalPlatformId: string;
  externalCampaignUrl: string;
  campaignExpiresAt: string;
  accountabilityPlan: string;
  legalBasisNotes?: string;
}

export function submitCampaignApplication(
  input: SubmitApplicationInput
): { ok: true; application: FundraisingCampaignApplicationRecord } | { ok: false; code: string; message: string } {
  const state = loadState();
  const platform = state.platforms.find((p) => p.id === input.externalPlatformId);
  if (!platform) {
    return { ok: false, code: 'PLATFORM_NOT_FOUND', message: 'Platform penggalangan dana tidak ditemukan.' };
  }

  const urlCheck = validateExternalCampaignUrl(input.externalCampaignUrl, platform);
  if (!urlCheck.valid) {
    return {
      ok: false,
      code: urlCheck.code ?? 'INVALID_CAMPAIGN_URL',
      message: urlCheck.reason ?? 'URL kampanye eksternal ditolak kebijakan keamanan.',
    };
  }

  const abuse = scanCampaignContentForAbuse({
    title: input.title,
    description: input.description,
    purpose: input.purpose,
    beneficiaryDescription: input.beneficiaryDescription,
  });
  if (abuse.flagged) {
    return {
      ok: false,
      code: 'PROHIBITED_CONTENT',
      message: abuse.flags.map((f) => f.message).join(' '),
    };
  }

  const expiresMs = new Date(input.campaignExpiresAt).getTime();
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    return {
      ok: false,
      code: 'INVALID_EXPIRY_DATE',
      message: 'Tanggal berakhir kampanye harus di masa mendatang.',
    };
  }

  const nowIso = new Date().toISOString();
  const application: FundraisingCampaignApplicationRecord = {
    id: `app_${crypto.randomUUID().slice(0, 12)}`,
    applicantUserId: input.applicantUserId,
    applicantType: input.applicantType,
    organizationId: input.organizationId?.trim() || undefined,
    organizationLegalName: input.organizationLegalName?.trim() || undefined,
    organizationRegNumber: input.organizationRegNumber?.trim() || undefined,
    groupName: input.groupName?.trim() || undefined,
    authorizedRepresentative: input.authorizedRepresentative.trim(),
    title: input.title.trim(),
    description: input.description.trim(),
    purpose: input.purpose.trim(),
    disasterContext: input.disasterContext.trim(),
    beneficiaryDescription: input.beneficiaryDescription.trim(),
    relationshipToBeneficiaries: input.relationshipToBeneficiaries.trim(),
    provinceCode: input.provinceCode?.trim() || undefined,
    regencyCode: input.regencyCode?.trim() || undefined,
    externalPlatformId: platform.id,
    externalCampaignUrl: urlCheck.normalizedUrl ?? input.externalCampaignUrl.trim(),
    campaignExpiresAt: new Date(expiresMs).toISOString(),
    accountabilityPlan: input.accountabilityPlan.trim(),
    legalBasisNotes: input.legalBasisNotes?.trim() || undefined,
    applicationStatus: 'SUBMITTED',
    submittedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  state.applications.push(application);
  appendAuditEvent(state, {
    applicationId: application.id,
    platformId: platform.id,
    actorId: input.applicantUserId,
    actorRole: 'APPLICANT',
    action: 'APPLICATION_SUBMITTED',
    newValue: 'SUBMITTED',
    reason: `Pengajuan baru (${input.applicantType}) diterima untuk ditinjau.`,
  });

  saveState(state);
  return { ok: true, application };
}

export function listApplicationsForApplicant(applicantUserId: string): FundraisingCampaignApplicationRecord[] {
  const state = loadState();
  return state.applications
    .filter((a) => a.applicantUserId === applicantUserId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function storePrivateEvidence(input: {
  applicationId: string;
  applicantUserId: string;
  documentType: PrivateEvidenceRecord['documentType'];
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): { ok: true; record: PrivateEvidenceRecord } | { ok: false; status: number; code: string; message: string } {
  const state = loadState();
  const app = state.applications.find((a) => a.id === input.applicationId);
  if (!app) {
    return { ok: false, status: 404, code: 'APPLICATION_NOT_FOUND', message: 'Pengajuan tidak ditemukan.' };
  }
  if (app.applicantUserId !== input.applicantUserId) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_IDOR',
      message: 'Anda tidak berwenang mengunggah bukti untuk pengajuan pihak lain.',
    };
  }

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
      message: fileCheck.reason ?? 'Berkas tidak memenuhi standar keamanan.',
    };
  }

  const sanitized = stripImageMetadataForPrivacy(input.buffer, input.mimeType);
  const storedBytes = sanitized.buffer;
  const sha256 = crypto.createHash('sha256').update(input.buffer).digest('hex');
  const id = `ev_${crypto.randomUUID().slice(0, 12)}`;
  const ext =
    input.mimeType === 'application/pdf'
      ? '.pdf'
      : input.mimeType === 'image/png'
        ? '.png'
        : input.mimeType === 'image/webp'
          ? '.webp'
          : '.jpg';
  const storageKey = `${app.id}_${id}${ext}`;

  PRIVATE_EVIDENCE_BUFFERS.set(storageKey, Buffer.from(storedBytes));
  if (!memoryOnlyTestMode) {
    try {
      fs.mkdirSync(PRIVATE_EVIDENCE_DIR, { recursive: true });
      fs.writeFileSync(path.join(PRIVATE_EVIDENCE_DIR, storageKey), storedBytes);
    } catch {
      // Kept in memory if FS is read-only
    }
  }

  const now = new Date();
  const retentionUntil = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000).toISOString();
  const sanitizedName = path.basename(input.filename).replace(/[^a-zA-Z0-9._-]/g, '_');

  const record: PrivateEvidenceRecord = {
    id,
    applicationId: app.id,
    applicantUserId: input.applicantUserId,
    documentType: input.documentType,
    originalFilename: sanitizedName,
    mimeType: input.mimeType,
    sizeBytes: storedBytes.length,
    sha256,
    storageKey,
    retentionUntil,
    createdAt: now.toISOString(),
  };

  state.evidence.push(record);
  appendAuditEvent(state, {
    applicationId: app.id,
    actorId: input.applicantUserId,
    actorRole: 'APPLICANT',
    action: 'PRIVATE_EVIDENCE_UPLOADED',
    newValue: `${input.documentType}:${id}`,
    reason: 'Bukti verifikasi privat diunggah (terbatas, non-publik).',
  });

  saveState(state);
  return { ok: true, record };
}

export function getPrivateEvidenceRecord(id: string): PrivateEvidenceRecord | undefined {
  return loadState().evidence.find((e) => e.id === id);
}

export function readPrivateEvidenceBytes(record: PrivateEvidenceRecord): Buffer | null {
  const mem = PRIVATE_EVIDENCE_BUFFERS.get(record.storageKey);
  if (mem) return mem;
  const fullPath = path.join(PRIVATE_EVIDENCE_DIR, path.basename(record.storageKey));
  if (fs.existsSync(fullPath)) {
    return fs.readFileSync(fullPath);
  }
  return null;
}

/* ---------- Verification & Moderation Actions ---------- */

export function recordVerificationCheck(input: {
  applicationId: string;
  reviewerId: string;
  reviewerRole: UserRole;
  verificationCategory: VerificationCategory;
  decision: VerificationDecision;
  evidenceReferences?: string;
  internalNotes?: string;
}): { ok: true; record: CampaignVerificationRecord } | { ok: false; status: number; code: string; message: string } {
  if (input.reviewerRole !== 'MODERATOR' && input.reviewerRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang dapat memverifikasi.' };
  }
  const state = loadState();
  const app = state.applications.find((a) => a.id === input.applicationId);
  if (!app) {
    return { ok: false, status: 404, code: 'APPLICATION_NOT_FOUND', message: 'Pengajuan tidak ditemukan.' };
  }
  if (app.applicantUserId === input.reviewerId) {
    return {
      ok: false,
      status: 403,
      code: 'SELF_APPROVAL_FORBIDDEN',
      message: 'Pemohon dilarang memverifikasi pengajuannya sendiri.',
    };
  }

  const record: CampaignVerificationRecord = {
    id: `ver_${crypto.randomUUID().slice(0, 12)}`,
    applicationId: app.id,
    reviewerId: input.reviewerId,
    verificationCategory: input.verificationCategory,
    decision: input.decision,
    evidenceReferences: input.evidenceReferences?.trim() || undefined,
    internalNotes: input.internalNotes?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };

  state.verifications.push(record);
  appendAuditEvent(state, {
    applicationId: app.id,
    actorId: input.reviewerId,
    actorRole: input.reviewerRole,
    action: `VERIFICATION_${input.verificationCategory}`,
    newValue: input.decision,
    reason: input.internalNotes?.trim() || `Pemeriksaan ${input.verificationCategory}: ${input.decision}`,
  });

  saveState(state);
  return { ok: true, record };
}

export function transitionApplicationStatus(input: {
  applicationId: string;
  reviewerId: string;
  reviewerRole: UserRole;
  nextStatus: CampaignApplicationStatus;
  reason: string;
}): { ok: true; application: FundraisingCampaignApplicationRecord; campaign?: FundraisingCampaignRecord } | { ok: false; status: number; code: string; message: string } {
  if (input.reviewerRole !== 'MODERATOR' && input.reviewerRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang berwenang.' };
  }
  const state = loadState();
  const idx = state.applications.findIndex((a) => a.id === input.applicationId);
  if (idx === -1) {
    return { ok: false, status: 404, code: 'APPLICATION_NOT_FOUND', message: 'Pengajuan tidak ditemukan.' };
  }
  const app = state.applications[idx];

  if (app.applicantUserId === input.reviewerId) {
    return {
      ok: false,
      status: 403,
      code: 'SELF_APPROVAL_FORBIDDEN',
      message: 'Pemohon tidak diperbolehkan menyetujui atau mengubah status moderasi pengajuannya sendiri.',
    };
  }

  const platform = state.platforms.find((p) => p.id === app.externalPlatformId);
  if (!platform) {
    return { ok: false, status: 400, code: 'PLATFORM_NOT_FOUND', message: 'Platform eksternal tidak ditemukan.' };
  }

  const nowIso = new Date().toISOString();

  if (input.nextStatus === 'APPROVED') {
    const verifications = state.verifications.filter((v) => v.applicationId === app.id);
    const evidence = state.evidence.filter((e) => e.applicationId === app.id);
    const eligibility = evaluatePublishEligibility({
      application: app,
      platform,
      verifications,
      evidence,
      reviewerId: input.reviewerId,
    });
    if (!eligibility.eligible) {
      return {
        ok: false,
        status: 422,
        code: 'VERIFICATION_INCOMPLETE',
        message: eligibility.blockingReasons.join(' '),
      };
    }

    const prevStatus = app.applicationStatus;
    state.applications[idx] = {
      ...app,
      applicationStatus: 'APPROVED',
      reviewedAt: nowIso,
      updatedAt: nowIso,
    };

    const organizerDisplayName =
      app.applicantType === 'OFFICIAL_ORGANIZATION'
        ? app.organizationLegalName || app.authorizedRepresentative
        : app.applicantType === 'COMMUNITY_GROUP'
          ? app.groupName || app.authorizedRepresentative
          : app.authorizedRepresentative;

    const integrationMethod =
      platform.apiAuthorizationStatus === 'PRODUCTION_AUTHORIZED' ||
      platform.apiAuthorizationStatus === 'SANDBOX_AUTHORIZED'
        ? 'AUTHORIZED_API'
        : 'EXTERNAL_LINK';

    const labels = buildPublicVerificationLabels(
      eligibility.completedCategories,
      app.applicantType,
      integrationMethod
    );

    const existingCampIdx = state.campaigns.findIndex((c) => c.applicationId === app.id);
    const campaign: FundraisingCampaignRecord = {
      id: existingCampIdx >= 0 ? state.campaigns[existingCampIdx].id : `cmp_${crypto.randomUUID().slice(0, 12)}`,
      applicationId: app.id,
      title: app.title,
      publicDescription: app.description,
      purpose: app.purpose,
      organizerDisplayName,
      applicantType: app.applicantType,
      disasterContext: app.disasterContext,
      provinceCode: app.provinceCode,
      regencyCode: app.regencyCode,
      externalPlatformId: platform.id,
      externalCampaignUrl: app.externalCampaignUrl,
      integrationMethod,
      publicStatus: 'ACTIVE',
      verificationSummary: `Ditinjau melalui ${eligibility.completedCategories.length} pos pemeriksaan (${app.applicantType}).`,
      verificationLabels: labels,
      syncedFinancials: null,
      verifiedAt: nowIso,
      lastCheckedAt: nowIso,
      expiresAt: app.campaignExpiresAt,
      createdAt: existingCampIdx >= 0 ? state.campaigns[existingCampIdx].createdAt : nowIso,
      updatedAt: nowIso,
    };

    if (existingCampIdx >= 0) {
      state.campaigns[existingCampIdx] = campaign;
    } else {
      state.campaigns.push(campaign);
    }

    appendAuditEvent(state, {
      applicationId: app.id,
      campaignId: campaign.id,
      platformId: platform.id,
      actorId: input.reviewerId,
      actorRole: input.reviewerRole,
      action: 'APPLICATION_APPROVED_AND_PUBLISHED',
      previousValue: prevStatus,
      newValue: 'APPROVED',
      reason: input.reason,
    });

    saveState(state);
    return { ok: true, application: state.applications[idx], campaign };
  }

  const prevStatus = app.applicationStatus;
  state.applications[idx] = {
    ...app,
    applicationStatus: input.nextStatus,
    reviewedAt: nowIso,
    updatedAt: nowIso,
  };
  appendAuditEvent(state, {
    applicationId: app.id,
    actorId: input.reviewerId,
    actorRole: input.reviewerRole,
    action: 'APPLICATION_STATUS_CHANGED',
    previousValue: prevStatus,
    newValue: input.nextStatus,
    reason: input.reason,
  });

  saveState(state);
  return { ok: true, application: state.applications[idx] };
}

/* ---------- Public Campaigns, Monitoring & Complaints ---------- */

export function listPublicCampaigns(filters?: {
  province?: string;
  applicantType?: ApplicantType;
  platformId?: string;
  status?: CampaignPublicStatus;
  context?: string;
  nowMs?: number;
}): PublicCampaignDTO[] {
  const state = loadState();
  const nowMs = filters?.nowMs ?? Date.now();
  let mutated = false;

  // Enforce automatic expiry & platform-status checks on read
  for (let i = 0; i < state.campaigns.length; i++) {
    const camp = state.campaigns[i];
    const expMs = new Date(camp.expiresAt).getTime();
    if (camp.publicStatus === 'ACTIVE' && !Number.isNaN(expMs) && expMs <= nowMs) {
      state.campaigns[i] = { ...camp, publicStatus: 'EXPIRED', updatedAt: new Date(nowMs).toISOString() };
      appendAuditEvent(state, {
        campaignId: camp.id,
        actorId: 'system_monitor',
        actorRole: 'ADMIN',
        action: 'CAMPAIGN_AUTO_EXPIRED',
        previousValue: 'ACTIVE',
        newValue: 'EXPIRED',
        reason: 'Kampanye melewati batas waktu tayang yang disetujui.',
      });
      mutated = true;
    }
  }
  if (mutated) saveState(state);

  const platformById = new Map(state.platforms.map((p) => [p.id, p]));

  return state.campaigns
    .filter((c) => {
      if (filters?.province && c.provinceCode !== filters.province) return false;
      if (filters?.applicantType && c.applicantType !== filters.applicantType) return false;
      if (filters?.platformId && c.externalPlatformId !== filters.platformId) return false;
      if (filters?.status && c.publicStatus !== filters.status) return false;
      if (
        filters?.context &&
        !c.disasterContext.toLowerCase().includes(filters.context.toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .map((c) => {
      const platform = platformById.get(c.externalPlatformId);
      const urlCheck = platform
        ? validateExternalCampaignUrl(c.externalCampaignUrl, platform)
        : { valid: false };
      const actionEnabled =
        c.publicStatus === 'ACTIVE' &&
        Boolean(platform && platform.verificationStatus === 'APPROVED') &&
        urlCheck.valid;

      return {
        id: c.id,
        title: c.title,
        publicDescription: c.publicDescription,
        purpose: c.purpose,
        organizerDisplayName: c.organizerDisplayName,
        applicantType: c.applicantType,
        disasterContext: c.disasterContext,
        provinceCode: c.provinceCode,
        regencyCode: c.regencyCode,
        externalPlatformId: c.externalPlatformId,
        externalPlatformName: platform?.name ?? 'Platform Eksternal',
        externalPlatformDomain: platform?.officialDomain ?? '',
        externalCampaignUrl: c.externalCampaignUrl,
        integrationMethod: c.integrationMethod,
        publicStatus: c.publicStatus,
        verificationSummary: c.verificationSummary,
        verificationLabels: c.verificationLabels,
        syncedFinancials: c.syncedFinancials ?? null,
        verifiedAt: c.verifiedAt,
        lastCheckedAt: c.lastCheckedAt,
        lastSyncedAt: c.lastSyncedAt,
        expiresAt: c.expiresAt,
        actionEnabled,
      };
    })
    .sort((a, b) => b.verifiedAt.localeCompare(a.verifiedAt));
}

export function getCampaignById(id: string): FundraisingCampaignRecord | undefined {
  return loadState().campaigns.find((c) => c.id === id);
}

export function updateCampaignStateFromModeration(input: {
  campaignId: string;
  actorId: string;
  actorRole: UserRole;
  publicStatus?: CampaignPublicStatus;
  externalCampaignUrl?: string;
  reason: string;
}): { ok: true; campaign: FundraisingCampaignRecord } | { ok: false; status: number; code: string; message: string } {
  if (input.actorRole !== 'MODERATOR' && input.actorRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang berwenang.' };
  }
  const state = loadState();
  const idx = state.campaigns.findIndex((c) => c.id === input.campaignId);
  if (idx === -1) {
    return { ok: false, status: 404, code: 'CAMPAIGN_NOT_FOUND', message: 'Kampanye tidak ditemukan.' };
  }
  const existing = state.campaigns[idx];
  const platform = state.platforms.find((p) => p.id === existing.externalPlatformId);
  if (!platform) {
    return { ok: false, status: 400, code: 'PLATFORM_NOT_FOUND', message: 'Platform eksternal tidak ditemukan.' };
  }

  let nextUrl = existing.externalCampaignUrl;
  if (input.externalCampaignUrl && input.externalCampaignUrl !== existing.externalCampaignUrl) {
    const check = validateExternalCampaignUrl(input.externalCampaignUrl, platform);
    if (!check.valid) {
      return {
        ok: false,
        status: 400,
        code: check.code ?? 'INVALID_URL',
        message: check.reason ?? 'URL tujuan baru tidak valid.',
      };
    }
    nextUrl = check.normalizedUrl ?? input.externalCampaignUrl;
    appendAuditEvent(state, {
      campaignId: existing.id,
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'CAMPAIGN_DESTINATION_URL_CHANGED',
      previousValue: existing.externalCampaignUrl,
      newValue: nextUrl,
      reason: input.reason,
    });
  }

  const nowIso = new Date().toISOString();
  const prevStatus = existing.publicStatus;
  const nextStatus = input.publicStatus ?? existing.publicStatus;

  state.campaigns[idx] = {
    ...existing,
    publicStatus: nextStatus,
    externalCampaignUrl: nextUrl,
    lastCheckedAt: nowIso,
    updatedAt: nowIso,
  };

  if (prevStatus !== nextStatus) {
    appendAuditEvent(state, {
      campaignId: existing.id,
      actorId: input.actorId,
      actorRole: input.actorRole,
      action: 'CAMPAIGN_STATUS_UPDATED',
      previousValue: prevStatus,
      newValue: nextStatus,
      reason: input.reason,
    });
  }

  saveState(state);
  return { ok: true, campaign: state.campaigns[idx] };
}

export function applyProviderSyncUpdate(input: {
  campaignId: string;
  platformId: string;
  syncStatus: FundraisingPlatformSyncLogRecord['syncStatus'];
  nextPublicStatus?: CampaignPublicStatus;
  syncedFinancials?: SyncedFinancialsDTO | null;
  lastSyncedAt?: string;
  markStale?: boolean;
  fallbackToExternalLink?: boolean;
  errorCode?: string;
  errorSummary?: string;
  actorId: string;
  actorRole: UserRole;
}): FundraisingPlatformSyncLogRecord {
  const state = loadState();
  const nowIso = new Date().toISOString();

  const log: FundraisingPlatformSyncLogRecord = {
    id: `sync_${crypto.randomUUID().slice(0, 12)}`,
    platformId: input.platformId,
    campaignId: input.campaignId,
    syncStatus: input.syncStatus,
    syncTimestamp: nowIso,
    errorCode: input.errorCode,
    errorSummary: input.errorSummary,
  };
  state.syncLogs.push(log);

  const idx = state.campaigns.findIndex((c) => c.id === input.campaignId);
  if (idx !== -1) {
    const existing = state.campaigns[idx];
    const prevStatus = existing.publicStatus;
    const nextStatus = input.nextPublicStatus ?? existing.publicStatus;

    let nextFinancials = existing.syncedFinancials ?? null;
    if (input.syncedFinancials !== undefined) {
      nextFinancials = input.syncedFinancials;
    } else if (input.markStale && nextFinancials) {
      nextFinancials = { ...nextFinancials, isStale: true };
    }

    const updatedLabels = existing.verificationLabels.filter(
      (l) => l !== 'Status kampanye tersinkronisasi'
    );
    if (input.syncStatus === 'SUCCESS') {
      updatedLabels.push('Status kampanye tersinkronisasi');
    }

    state.campaigns[idx] = {
      ...existing,
      publicStatus: nextStatus,
      integrationMethod: input.fallbackToExternalLink ? 'EXTERNAL_LINK' : existing.integrationMethod,
      syncedFinancials: nextFinancials,
      lastSyncedAt: input.lastSyncedAt ?? existing.lastSyncedAt,
      lastCheckedAt: nowIso,
      verificationLabels: updatedLabels,
      updatedAt: nowIso,
    };

    if (prevStatus !== nextStatus) {
      appendAuditEvent(state, {
        campaignId: existing.id,
        platformId: input.platformId,
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'PROVIDER_SYNC_STATUS_CHANGE',
        previousValue: prevStatus,
        newValue: nextStatus,
        reason: input.errorSummary || `Sinkronisasi provider memperbarui status menjadi ${nextStatus}.`,
      });
    }
  }

  saveState(state);
  return log;
}

export function submitCampaignComplaint(input: {
  campaignId: string;
  category: ComplaintCategory;
  description: string;
  reporterType?: string;
}): { ok: true; complaint: CampaignComplaintRecord } | { ok: false; status: number; code: string; message: string } {
  const state = loadState();
  const camp = state.campaigns.find((c) => c.id === input.campaignId);
  if (!camp) {
    return { ok: false, status: 404, code: 'CAMPAIGN_NOT_FOUND', message: 'Kampanye tidak ditemukan.' };
  }

  const complaint: CampaignComplaintRecord = {
    id: `cmp_rep_${crypto.randomUUID().slice(0, 10)}`,
    campaignId: camp.id,
    reporterType: input.reporterType ?? 'PUBLIC',
    category: input.category,
    description: input.description.trim(),
    status: 'OPEN',
    createdAt: new Date().toISOString(),
  };

  state.complaints.push(complaint);
  appendAuditEvent(state, {
    campaignId: camp.id,
    actorId: 'public_reporter',
    actorRole: 'APPLICANT',
    action: 'COMPLAINT_FILED',
    newValue: input.category,
    reason: `Laporan masyarakat diterima (${input.category}).`,
  });

  saveState(state);
  return { ok: true, complaint };
}

export function resolveCampaignComplaint(input: {
  complaintId: string;
  actorId: string;
  actorRole: UserRole;
  status: Extract<ComplaintStatus, 'UNDER_REVIEW' | 'RESOLVED_VALID' | 'DISMISSED'>;
  resolutionNotes: string;
  suspendCampaign?: boolean;
}): { ok: true; complaint: CampaignComplaintRecord } | { ok: false; status: number; code: string; message: string } {
  if (input.actorRole !== 'MODERATOR' && input.actorRole !== 'ADMIN') {
    return { ok: false, status: 403, code: 'FORBIDDEN_ROLE', message: 'Hanya moderator/admin yang berwenang.' };
  }
  const state = loadState();
  const idx = state.complaints.findIndex((c) => c.id === input.complaintId);
  if (idx === -1) {
    return { ok: false, status: 404, code: 'COMPLAINT_NOT_FOUND', message: 'Laporan tidak ditemukan.' };
  }

  const nowIso = new Date().toISOString();
  const existing = state.complaints[idx];
  state.complaints[idx] = {
    ...existing,
    status: input.status,
    resolutionNotes: input.resolutionNotes.trim(),
    resolvedBy: input.actorId,
    resolvedAt: nowIso,
  };

  if (input.suspendCampaign) {
    const campIdx = state.campaigns.findIndex((c) => c.id === existing.campaignId);
    if (campIdx !== -1) {
      const prev = state.campaigns[campIdx].publicStatus;
      state.campaigns[campIdx] = {
        ...state.campaigns[campIdx],
        publicStatus: 'SUSPENDED',
        updatedAt: nowIso,
      };
      appendAuditEvent(state, {
        campaignId: existing.campaignId,
        actorId: input.actorId,
        actorRole: input.actorRole,
        action: 'CAMPAIGN_SUSPENDED_FROM_COMPLAINT',
        previousValue: prev,
        newValue: 'SUSPENDED',
        reason: input.resolutionNotes.trim(),
      });
    }
  }

  appendAuditEvent(state, {
    campaignId: existing.campaignId,
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: 'COMPLAINT_RESOLVED',
    previousValue: existing.status,
    newValue: input.status,
    reason: input.resolutionNotes.trim(),
  });

  saveState(state);
  return { ok: true, complaint: state.complaints[idx] };
}

export function getModerationOverview(): ModerationQueueOverviewDTO {
  const state = loadState();
  listPublicCampaigns(); // Trigger expiry check

  const officialOrganizationApplications = state.applications.filter(
    (a) => a.applicantType === 'OFFICIAL_ORGANIZATION'
  );
  const communityGroupApplications = state.applications.filter(
    (a) => a.applicantType === 'COMMUNITY_GROUP'
  );
  const individualApplications = state.applications.filter(
    (a) => a.applicantType === 'INDIVIDUAL'
  );

  const campaignVerifications = state.applications
    .filter((a) => a.applicationStatus !== 'REJECTED')
    .map((application) => ({
      application,
      checks: state.verifications.filter((v) => v.applicationId === application.id),
      requiredCategories: getRequiredVerificationCategories(application.applicantType),
      evidence: state.evidence.filter((e) => e.applicationId === application.id),
    }));

  const suspendedAndExpiredCampaigns = state.campaigns.filter(
    (c) => c.publicStatus === 'SUSPENDED' || c.publicStatus === 'EXPIRED'
  );
  const activeCampaigns = state.campaigns.filter((c) => c.publicStatus === 'ACTIVE');
  const apiSyncFailures = state.syncLogs.filter(
    (s) => s.syncStatus !== 'SUCCESS'
  );

  return {
    officialOrganizationApplications,
    communityGroupApplications,
    individualApplications,
    externalPlatforms: state.platforms,
    campaignVerifications,
    complaints: [...state.complaints].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    suspendedAndExpiredCampaigns,
    activeCampaigns,
    apiSyncFailures: [...apiSyncFailures].sort((a, b) => b.syncTimestamp.localeCompare(a.syncTimestamp)),
    auditTrail: [...state.auditEvents].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}
