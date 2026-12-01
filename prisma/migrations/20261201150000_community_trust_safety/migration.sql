-- Additive migration for Community Trust & Safety System (Phases 2-8)
-- Non-destructive: adds new enums and tables only; never alters official MVP or donation tables.

CREATE TYPE "CommunityReportCategory" AS ENUM (
  'DISASTER_CONDITION',
  'INFRASTRUCTURE_DAMAGE',
  'ROAD_ACCESS',
  'EVACUATION_SHELTER',
  'COMMUNITY_NEEDS',
  'PUBLIC_FACILITY',
  'VERIFIED_FIELD_UPDATE'
);

CREATE TYPE "CommunityModerationStatus" AS ENUM (
  'PENDING',
  'UNDER_REVIEW',
  'NEEDS_MORE_INFORMATION',
  'APPROVED',
  'REJECTED',
  'FLAGGED',
  'ARCHIVED'
);

CREATE TYPE "CommunityVerificationLabel" AS ENUM (
  'AWAITING_REVIEW',
  'UNDER_VERIFICATION',
  'CONFIRMED',
  'PARTIALLY_CONFIRMED',
  'UNCONFIRMED',
  'REJECTED'
);

CREATE TYPE "SafetyRiskLevel" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

CREATE TYPE "CommunityClaimStatus" AS ENUM ('UNVERIFIED', 'CONFIRMED', 'DISPUTED', 'FALSE');

CREATE TYPE "CommunityAppealStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED');

CREATE TYPE "CommunityAbuseCategory" AS ENUM (
  'PERSONAL_FUNDRAISING',
  'FRAUDULENT_CLAIM',
  'DELIBERATE_MISINFORMATION',
  'HARASSMENT',
  'VICTIM_IDENTITY_EXPOSURE',
  'REPEATED_SPAM',
  'MALICIOUS_LINK'
);

CREATE TYPE "CommunityAbuseStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED_VALID', 'DISMISSED');

CREATE TYPE "AccountEnforcementAction" AS ENUM (
  'WARNING',
  'TEMPORARY_SUSPENSION',
  'PERMANENT_SUSPENSION',
  'REINSTATED'
);

CREATE TABLE "CommunityReport" (
  "id" TEXT NOT NULL,
  "submitterUserId" TEXT NOT NULL,
  "category" "CommunityReportCategory" NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "provinceCode" TEXT NOT NULL,
  "provinceName" TEXT NOT NULL,
  "regencyName" TEXT NOT NULL,
  "districtName" TEXT,
  "villageName" TEXT,
  "observedAt" TIMESTAMP(3),
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "publishedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "optionalReferenceUrl" TEXT,
  "moderationStatus" "CommunityModerationStatus" NOT NULL DEFAULT 'PENDING',
  "verificationLabel" "CommunityVerificationLabel" NOT NULL DEFAULT 'AWAITING_REVIEW',
  "overallRiskLevel" "SafetyRiskLevel" NOT NULL DEFAULT 'LOW',
  "restrictedQueue" BOOLEAN NOT NULL DEFAULT false,
  "privacyRedactionApplied" BOOLEAN NOT NULL DEFAULT false,
  "contentHash" TEXT NOT NULL,
  "verificationSummary" TEXT,
  "correctionNotice" TEXT,
  "honestyConfirmed" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "CommunityReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CommunityReport_moderationStatus_idx" ON "CommunityReport"("moderationStatus");
CREATE INDEX "CommunityReport_category_idx" ON "CommunityReport"("category");
CREATE INDEX "CommunityReport_provinceCode_idx" ON "CommunityReport"("provinceCode");
CREATE INDEX "CommunityReport_submitterUserId_idx" ON "CommunityReport"("submitterUserId");
CREATE INDEX "CommunityReport_contentHash_idx" ON "CommunityReport"("contentHash");

CREATE TABLE "CommunitySafetyCheck" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "checkName" TEXT NOT NULL,
  "result" TEXT NOT NULL,
  "riskLevel" "SafetyRiskLevel" NOT NULL,
  "reasonSummary" TEXT NOT NULL,
  "evidenceReferences" TEXT,
  "ruleVersion" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunitySafetyCheck_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunitySafetyCheck_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "CommunityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CommunitySafetyCheck_reportId_idx" ON "CommunitySafetyCheck"("reportId");
CREATE INDEX "CommunitySafetyCheck_checkName_idx" ON "CommunitySafetyCheck"("checkName");

CREATE TABLE "CommunityReportClaim" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "claimText" TEXT NOT NULL,
  "status" "CommunityClaimStatus" NOT NULL DEFAULT 'UNVERIFIED',
  "evidenceReference" TEXT,
  "moderatorId" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommunityReportClaim_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityReportClaim_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "CommunityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CommunityReportClaim_reportId_idx" ON "CommunityReportClaim"("reportId");

CREATE TABLE "CommunityEvidence" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "submitterUserId" TEXT NOT NULL,
  "originalFilename" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "hasQrisMarker" BOOLEAN NOT NULL DEFAULT false,
  "isDuplicateImage" BOOLEAN NOT NULL DEFAULT false,
  "privacyRedactionRequired" BOOLEAN NOT NULL DEFAULT false,
  "isPublicApproved" BOOLEAN NOT NULL DEFAULT false,
  "safetySummary" TEXT NOT NULL,
  "retentionUntil" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityEvidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityEvidence_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "CommunityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CommunityEvidence_storageKey_key" ON "CommunityEvidence"("storageKey");
CREATE INDEX "CommunityEvidence_reportId_idx" ON "CommunityEvidence"("reportId");
CREATE INDEX "CommunityEvidence_sha256_idx" ON "CommunityEvidence"("sha256");

CREATE TABLE "CommunityModerationEvent" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "moderatorId" TEXT NOT NULL,
  "moderatorRole" "UserRole" NOT NULL,
  "action" TEXT NOT NULL,
  "previousStatus" "CommunityModerationStatus",
  "newStatus" "CommunityModerationStatus",
  "reason" TEXT NOT NULL,
  "internalNotes" TEXT,
  "externalSourceReferences" TEXT,
  "evidenceReferences" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityModerationEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityModerationEvent_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "CommunityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CommunityModerationEvent_reportId_idx" ON "CommunityModerationEvent"("reportId");
CREATE INDEX "CommunityModerationEvent_createdAt_idx" ON "CommunityModerationEvent"("createdAt");

CREATE TABLE "CommunityAbuseReport" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "reporterUserId" TEXT NOT NULL,
  "category" "CommunityAbuseCategory" NOT NULL,
  "description" TEXT NOT NULL,
  "status" "CommunityAbuseStatus" NOT NULL DEFAULT 'OPEN',
  "resolutionNotes" TEXT,
  "resolvedBy" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityAbuseReport_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityAbuseReport_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "CommunityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CommunityAbuseReport_reportId_idx" ON "CommunityAbuseReport"("reportId");
CREATE INDEX "CommunityAbuseReport_status_idx" ON "CommunityAbuseReport"("status");

CREATE TABLE "CommunityAppeal" (
  "id" TEXT NOT NULL,
  "reportId" TEXT NOT NULL,
  "appellantUserId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "CommunityAppealStatus" NOT NULL DEFAULT 'OPEN',
  "decisionNotes" TEXT,
  "decidedBy" TEXT,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityAppeal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CommunityAppeal_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "CommunityReport"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CommunityAppeal_reportId_idx" ON "CommunityAppeal"("reportId");
CREATE INDEX "CommunityAppeal_status_idx" ON "CommunityAppeal"("status");

CREATE TABLE "CommunityAccountEnforcement" (
  "id" TEXT NOT NULL,
  "targetUserId" TEXT NOT NULL,
  "action" "AccountEnforcementAction" NOT NULL,
  "reason" TEXT NOT NULL,
  "violationCategory" "CommunityAbuseCategory" NOT NULL,
  "moderatorId" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CommunityAccountEnforcement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CommunityAccountEnforcement_targetUserId_idx" ON "CommunityAccountEnforcement"("targetUserId");
CREATE INDEX "CommunityAccountEnforcement_createdAt_idx" ON "CommunityAccountEnforcement"("createdAt");
