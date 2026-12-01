-- Additive migration for Community Trust & Safety — External Donation Ecosystem
-- Non-destructive: creates new enums and tables only; never alters or drops existing MVP tables.

CREATE TYPE "UserRole" AS ENUM ('APPLICANT', 'MODERATOR', 'ADMIN');

CREATE TYPE "ApplicantType" AS ENUM ('OFFICIAL_ORGANIZATION', 'COMMUNITY_GROUP', 'INDIVIDUAL');

CREATE TYPE "PlatformLegalReviewStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'CLEARED', 'BLOCKED');

CREATE TYPE "PlatformApprovalStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'SUSPENDED', 'REJECTED', 'EXPIRED');

CREATE TYPE "PlatformApiAvailability" AS ENUM ('NONE', 'PRIVATE_B2B_ONLY', 'DOCUMENTED_SANDBOX', 'DOCUMENTED_PUBLIC');

CREATE TYPE "ApiAuthorizationStatus" AS ENUM ('NOT_AUTHORIZED', 'SANDBOX_AUTHORIZED', 'PRODUCTION_AUTHORIZED', 'REVOKED');

CREATE TYPE "CampaignApplicationStatus" AS ENUM (
  'DRAFT',
  'SUBMITTED',
  'IDENTITY_REVIEW',
  'BENEFICIARY_REVIEW',
  'LEGAL_REVIEW',
  'PLATFORM_REVIEW',
  'NEEDS_MORE_INFORMATION',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
  'EXPIRED'
);

CREATE TYPE "CampaignIntegrationMethod" AS ENUM ('EXTERNAL_LINK', 'AUTHORIZED_API');

CREATE TYPE "CampaignPublicStatus" AS ENUM ('ACTIVE', 'PAUSED', 'SUSPENDED', 'EXPIRED', 'ARCHIVED');

CREATE TYPE "VerificationCategory" AS ENUM (
  'APPLICANT_IDENTITY',
  'ORGANIZATION_LEGITIMACY',
  'APPLICANT_AUTHORIZATION',
  'BENEFICIARY_RELATIONSHIP',
  'BENEFICIARY_CONSENT',
  'CAMPAIGN_PURPOSE',
  'NEED_EVIDENCE',
  'GEO_DISASTER_RELEVANCE',
  'LEGAL_ELIGIBILITY',
  'EXTERNAL_PLATFORM',
  'DESTINATION_URL_SAFETY',
  'STATUS_AND_EXPIRY',
  'FRAUD_IMPERSONATION',
  'PRIVACY_EXPLOITATION'
);

CREATE TYPE "VerificationDecision" AS ENUM ('PENDING', 'PASSED', 'NEEDS_INFO', 'FAILED');

CREATE TYPE "ComplaintCategory" AS ENUM (
  'SUSPECTED_FRAUD',
  'IMPERSONATION',
  'MISLEADING_CLAIMS',
  'UNAUTHORIZED_FUNDRAISING',
  'INCORRECT_DESTINATION',
  'PRIVACY_VIOLATION'
);

CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED_VALID', 'DISMISSED');

CREATE TABLE "ExternalFundraisingPlatform" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "officialDomain" TEXT NOT NULL,
  "officialWebsite" TEXT NOT NULL,
  "legalOperator" TEXT NOT NULL,
  "legalReviewStatus" "PlatformLegalReviewStatus" NOT NULL DEFAULT 'PENDING',
  "verificationStatus" "PlatformApprovalStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "termsUrl" TEXT,
  "privacyPolicyUrl" TEXT,
  "verificationProcedures" TEXT,
  "paymentResponsibility" TEXT NOT NULL,
  "refundComplaintUrl" TEXT,
  "fraudReportUrl" TEXT,
  "apiAvailability" "PlatformApiAvailability" NOT NULL DEFAULT 'NONE',
  "apiDocsUrl" TEXT,
  "apiAuthorizationStatus" "ApiAuthorizationStatus" NOT NULL DEFAULT 'NOT_AUTHORIZED',
  "partnershipStatus" TEXT NOT NULL DEFAULT 'NOT_PARTNERED',
  "reviewedAt" TIMESTAMP(3),
  "reviewedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ExternalFundraisingPlatform_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ExternalFundraisingPlatform_officialDomain_key" ON "ExternalFundraisingPlatform"("officialDomain");
CREATE INDEX "ExternalFundraisingPlatform_verificationStatus_idx" ON "ExternalFundraisingPlatform"("verificationStatus");
CREATE INDEX "ExternalFundraisingPlatform_apiAuthorizationStatus_idx" ON "ExternalFundraisingPlatform"("apiAuthorizationStatus");

CREATE TABLE "FundraisingCampaignApplication" (
  "id" TEXT NOT NULL,
  "applicantUserId" TEXT NOT NULL,
  "applicantType" "ApplicantType" NOT NULL,
  "organizationId" TEXT,
  "organizationLegalName" TEXT,
  "organizationRegNumber" TEXT,
  "groupName" TEXT,
  "authorizedRepresentative" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "disasterContext" TEXT NOT NULL,
  "beneficiaryDescription" TEXT NOT NULL,
  "relationshipToBeneficiaries" TEXT NOT NULL,
  "provinceCode" TEXT,
  "regencyCode" TEXT,
  "externalPlatformId" TEXT NOT NULL,
  "externalCampaignUrl" TEXT NOT NULL,
  "campaignExpiresAt" TIMESTAMP(3) NOT NULL,
  "accountabilityPlan" TEXT NOT NULL,
  "legalBasisNotes" TEXT,
  "applicationStatus" "CampaignApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
  "submittedAt" TIMESTAMP(3),
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FundraisingCampaignApplication_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FundraisingCampaignApplication_externalPlatformId_fkey" FOREIGN KEY ("externalPlatformId") REFERENCES "ExternalFundraisingPlatform"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "FundraisingCampaignApplication_applicantUserId_idx" ON "FundraisingCampaignApplication"("applicantUserId");
CREATE INDEX "FundraisingCampaignApplication_applicantType_idx" ON "FundraisingCampaignApplication"("applicantType");
CREATE INDEX "FundraisingCampaignApplication_applicationStatus_idx" ON "FundraisingCampaignApplication"("applicationStatus");
CREATE INDEX "FundraisingCampaignApplication_externalPlatformId_idx" ON "FundraisingCampaignApplication"("externalPlatformId");

CREATE TABLE "FundraisingCampaign" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "publicDescription" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "organizerDisplayName" TEXT NOT NULL,
  "applicantType" "ApplicantType" NOT NULL,
  "disasterContext" TEXT NOT NULL,
  "provinceCode" TEXT,
  "regencyCode" TEXT,
  "externalPlatformId" TEXT NOT NULL,
  "externalCampaignId" TEXT,
  "externalCampaignUrl" TEXT NOT NULL,
  "integrationMethod" "CampaignIntegrationMethod" NOT NULL DEFAULT 'EXTERNAL_LINK',
  "publicStatus" "CampaignPublicStatus" NOT NULL DEFAULT 'ACTIVE',
  "verificationSummary" TEXT NOT NULL,
  "verificationBadges" JSONB NOT NULL,
  "syncedFinancials" JSONB,
  "verifiedAt" TIMESTAMP(3) NOT NULL,
  "lastCheckedAt" TIMESTAMP(3) NOT NULL,
  "lastSyncedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "FundraisingCampaign_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FundraisingCampaign_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "FundraisingCampaignApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FundraisingCampaign_externalPlatformId_fkey" FOREIGN KEY ("externalPlatformId") REFERENCES "ExternalFundraisingPlatform"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "FundraisingCampaign_applicationId_key" ON "FundraisingCampaign"("applicationId");
CREATE INDEX "FundraisingCampaign_publicStatus_idx" ON "FundraisingCampaign"("publicStatus");
CREATE INDEX "FundraisingCampaign_provinceCode_idx" ON "FundraisingCampaign"("provinceCode");
CREATE INDEX "FundraisingCampaign_applicantType_idx" ON "FundraisingCampaign"("applicantType");
CREATE INDEX "FundraisingCampaign_externalPlatformId_idx" ON "FundraisingCampaign"("externalPlatformId");
CREATE INDEX "FundraisingCampaign_expiresAt_idx" ON "FundraisingCampaign"("expiresAt");

CREATE TABLE "CampaignVerification" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "campaignId" TEXT,
  "reviewerId" TEXT NOT NULL,
  "verificationCategory" "VerificationCategory" NOT NULL,
  "decision" "VerificationDecision" NOT NULL,
  "evidenceReferences" TEXT,
  "internalNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CampaignVerification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CampaignVerification_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "FundraisingCampaignApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CampaignVerification_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "FundraisingCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "CampaignVerification_applicationId_idx" ON "CampaignVerification"("applicationId");
CREATE INDEX "CampaignVerification_campaignId_idx" ON "CampaignVerification"("campaignId");
CREATE INDEX "CampaignVerification_verificationCategory_idx" ON "CampaignVerification"("verificationCategory");

CREATE TABLE "CampaignAuditEvent" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT,
  "applicationId" TEXT,
  "platformId" TEXT,
  "actorId" TEXT NOT NULL,
  "actorRole" "UserRole" NOT NULL,
  "action" TEXT NOT NULL,
  "previousValue" TEXT,
  "newValue" TEXT,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CampaignAuditEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CampaignAuditEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "FundraisingCampaign"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "CampaignAuditEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "FundraisingCampaignApplication"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "CampaignAuditEvent_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "ExternalFundraisingPlatform"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "CampaignAuditEvent_campaignId_idx" ON "CampaignAuditEvent"("campaignId");
CREATE INDEX "CampaignAuditEvent_applicationId_idx" ON "CampaignAuditEvent"("applicationId");
CREATE INDEX "CampaignAuditEvent_platformId_idx" ON "CampaignAuditEvent"("platformId");
CREATE INDEX "CampaignAuditEvent_createdAt_idx" ON "CampaignAuditEvent"("createdAt");

CREATE TABLE "FundraisingPlatformSyncLog" (
  "id" TEXT NOT NULL,
  "platformId" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "syncStatus" TEXT NOT NULL,
  "syncTimestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "errorCode" TEXT,
  "errorSummary" TEXT,
  CONSTRAINT "FundraisingPlatformSyncLog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "FundraisingPlatformSyncLog_platformId_fkey" FOREIGN KEY ("platformId") REFERENCES "ExternalFundraisingPlatform"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FundraisingPlatformSyncLog_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "FundraisingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "FundraisingPlatformSyncLog_platformId_idx" ON "FundraisingPlatformSyncLog"("platformId");
CREATE INDEX "FundraisingPlatformSyncLog_campaignId_idx" ON "FundraisingPlatformSyncLog"("campaignId");
CREATE INDEX "FundraisingPlatformSyncLog_syncTimestamp_idx" ON "FundraisingPlatformSyncLog"("syncTimestamp");

CREATE TABLE "CampaignComplaint" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "reporterType" TEXT NOT NULL DEFAULT 'PUBLIC',
  "category" "ComplaintCategory" NOT NULL,
  "description" TEXT NOT NULL,
  "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
  "resolutionNotes" TEXT,
  "resolvedBy" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CampaignComplaint_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CampaignComplaint_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "FundraisingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "CampaignComplaint_campaignId_idx" ON "CampaignComplaint"("campaignId");
CREATE INDEX "CampaignComplaint_status_idx" ON "CampaignComplaint"("status");

CREATE TABLE "PrivateEvidenceRecord" (
  "id" TEXT NOT NULL,
  "applicationId" TEXT NOT NULL,
  "applicantUserId" TEXT NOT NULL,
  "documentType" TEXT NOT NULL,
  "originalFilename" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "retentionUntil" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PrivateEvidenceRecord_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PrivateEvidenceRecord_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "FundraisingCampaignApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PrivateEvidenceRecord_storageKey_key" ON "PrivateEvidenceRecord"("storageKey");
CREATE INDEX "PrivateEvidenceRecord_applicationId_idx" ON "PrivateEvidenceRecord"("applicationId");
CREATE INDEX "PrivateEvidenceRecord_applicantUserId_idx" ON "PrivateEvidenceRecord"("applicantUserId");
