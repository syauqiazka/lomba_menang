-- Drop prohibited fundraising/donation tables safely (verified 0 user records; 4 seed platform rows only)
DROP TABLE IF EXISTS "PrivateEvidenceRecord" CASCADE;
DROP TABLE IF EXISTS "CampaignComplaint" CASCADE;
DROP TABLE IF EXISTS "FundraisingPlatformSyncLog" CASCADE;
DROP TABLE IF EXISTS "CampaignAuditEvent" CASCADE;
DROP TABLE IF EXISTS "CampaignVerification" CASCADE;
DROP TABLE IF EXISTS "FundraisingCampaign" CASCADE;
DROP TABLE IF EXISTS "FundraisingCampaignApplication" CASCADE;
DROP TABLE IF EXISTS "ExternalFundraisingPlatform" CASCADE;

-- Drop fundraising enums
DROP TYPE IF EXISTS "ComplaintStatus";
DROP TYPE IF EXISTS "ComplaintCategory";
DROP TYPE IF EXISTS "VerificationDecision";
DROP TYPE IF EXISTS "VerificationCategory";
DROP TYPE IF EXISTS "CampaignPublicStatus";
DROP TYPE IF EXISTS "CampaignIntegrationMethod";
DROP TYPE IF EXISTS "CampaignApplicationStatus";
DROP TYPE IF EXISTS "ApiAuthorizationStatus";
DROP TYPE IF EXISTS "PlatformApiAvailability";
DROP TYPE IF EXISTS "PlatformApprovalStatus";
DROP TYPE IF EXISTS "PlatformLegalReviewStatus";
DROP TYPE IF EXISTS "ApplicantType";

-- Create ResQMap Core Needs, Confirmed Assistance & Verification enums
DO $$ BEGIN
    CREATE TYPE "AidCategory" AS ENUM ('FOOD', 'CLEAN_WATER', 'SHELTER', 'MEDICAL', 'SANITATION', 'CLOTHING', 'LOGISTICS', 'ACCESS_EQUIPMENT', 'OTHER');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "AidPriority" AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "AidVerificationStatus" AS ENUM ('UNVERIFIED', 'VERIFIED', 'NEEDS_REVISION', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "AidDeliveryStage" AS ENUM ('PLEDGED', 'IN_TRANSIT', 'CONFIRMED_RECEIVED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "AidTargetType" AS ENUM ('AID_NEED', 'AID_DELIVERY');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
    CREATE TYPE "AidEvidencePrivacy" AS ENUM ('PUBLIC_REDACTED', 'RESTRICTED_VERIFIER');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateTable AidNeed
CREATE TABLE IF NOT EXISTS "AidNeed" (
    "id" TEXT NOT NULL,
    "disasterEventId" TEXT NOT NULL,
    "regionId" TEXT,
    "regionCode" TEXT NOT NULL,
    "regionName" TEXT NOT NULL,
    "category" "AidCategory" NOT NULL,
    "itemName" TEXT NOT NULL,
    "normalizedItemKey" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "normalizedUnit" TEXT NOT NULL,
    "priority" "AidPriority" NOT NULL DEFAULT 'HIGH',
    "description" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "isSimulation" BOOLEAN NOT NULL DEFAULT false,
    "reportedByUserId" TEXT NOT NULL,
    "reportedByName" TEXT NOT NULL,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verificationStatus" "AidVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AidNeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable AidDelivery
CREATE TABLE IF NOT EXISTS "AidDelivery" (
    "id" TEXT NOT NULL,
    "disasterEventId" TEXT NOT NULL,
    "regionId" TEXT,
    "regionCode" TEXT NOT NULL,
    "regionName" TEXT NOT NULL,
    "category" "AidCategory" NOT NULL,
    "itemName" TEXT NOT NULL,
    "normalizedItemKey" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "normalizedUnit" TEXT NOT NULL,
    "deliveryStage" "AidDeliveryStage" NOT NULL DEFAULT 'PLEDGED',
    "deliveryDate" TIMESTAMP(3) NOT NULL,
    "receivedDate" TIMESTAMP(3),
    "recipientDescription" TEXT NOT NULL,
    "providerName" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "isSimulation" BOOLEAN NOT NULL DEFAULT false,
    "reportedByUserId" TEXT NOT NULL,
    "reportedByName" TEXT NOT NULL,
    "verificationStatus" "AidVerificationStatus" NOT NULL DEFAULT 'UNVERIFIED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AidDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable AidEvidence
CREATE TABLE IF NOT EXISTS "AidEvidence" (
    "id" TEXT NOT NULL,
    "targetType" "AidTargetType" NOT NULL,
    "needId" TEXT,
    "deliveryId" TEXT,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "evidenceType" TEXT NOT NULL,
    "description" TEXT,
    "privacyLevel" "AidEvidencePrivacy" NOT NULL DEFAULT 'RESTRICTED_VERIFIER',
    "uploadedByUserId" TEXT NOT NULL,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AidEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable AidVerificationRecord
CREATE TABLE IF NOT EXISTS "AidVerificationRecord" (
    "id" TEXT NOT NULL,
    "targetType" "AidTargetType" NOT NULL,
    "needId" TEXT,
    "deliveryId" TEXT,
    "verifierId" TEXT NOT NULL,
    "verifierRole" "UserRole" NOT NULL,
    "previousStatus" "AidVerificationStatus" NOT NULL,
    "newStatus" "AidVerificationStatus" NOT NULL,
    "notes" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AidVerificationRecord_pkey" PRIMARY KEY ("id")
);

-- Indexes & Uniques
CREATE INDEX IF NOT EXISTS "AidNeed_disasterEventId_idx" ON "AidNeed"("disasterEventId");
CREATE INDEX IF NOT EXISTS "AidNeed_regionCode_idx" ON "AidNeed"("regionCode");
CREATE INDEX IF NOT EXISTS "AidNeed_category_idx" ON "AidNeed"("category");
CREATE INDEX IF NOT EXISTS "AidNeed_verificationStatus_idx" ON "AidNeed"("verificationStatus");
CREATE INDEX IF NOT EXISTS "AidNeed_isSimulation_idx" ON "AidNeed"("isSimulation");

CREATE INDEX IF NOT EXISTS "AidDelivery_disasterEventId_idx" ON "AidDelivery"("disasterEventId");
CREATE INDEX IF NOT EXISTS "AidDelivery_regionCode_idx" ON "AidDelivery"("regionCode");
CREATE INDEX IF NOT EXISTS "AidDelivery_category_idx" ON "AidDelivery"("category");
CREATE INDEX IF NOT EXISTS "AidDelivery_deliveryStage_idx" ON "AidDelivery"("deliveryStage");
CREATE INDEX IF NOT EXISTS "AidDelivery_verificationStatus_idx" ON "AidDelivery"("verificationStatus");
CREATE INDEX IF NOT EXISTS "AidDelivery_isSimulation_idx" ON "AidDelivery"("isSimulation");

CREATE UNIQUE INDEX IF NOT EXISTS "AidEvidence_storageKey_key" ON "AidEvidence"("storageKey");
CREATE INDEX IF NOT EXISTS "AidEvidence_needId_idx" ON "AidEvidence"("needId");
CREATE INDEX IF NOT EXISTS "AidEvidence_deliveryId_idx" ON "AidEvidence"("deliveryId");
CREATE INDEX IF NOT EXISTS "AidEvidence_uploadedByUserId_idx" ON "AidEvidence"("uploadedByUserId");

CREATE INDEX IF NOT EXISTS "AidVerificationRecord_needId_idx" ON "AidVerificationRecord"("needId");
CREATE INDEX IF NOT EXISTS "AidVerificationRecord_deliveryId_idx" ON "AidVerificationRecord"("deliveryId");
CREATE INDEX IF NOT EXISTS "AidVerificationRecord_verifierId_idx" ON "AidVerificationRecord"("verifierId");
CREATE INDEX IF NOT EXISTS "AidVerificationRecord_createdAt_idx" ON "AidVerificationRecord"("createdAt");

-- Foreign Keys
ALTER TABLE "AidNeed" ADD CONSTRAINT "AidNeed_disasterEventId_fkey" FOREIGN KEY ("disasterEventId") REFERENCES "DisasterEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AidNeed" ADD CONSTRAINT "AidNeed_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AidDelivery" ADD CONSTRAINT "AidDelivery_disasterEventId_fkey" FOREIGN KEY ("disasterEventId") REFERENCES "DisasterEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AidDelivery" ADD CONSTRAINT "AidDelivery_regionId_fkey" FOREIGN KEY ("regionId") REFERENCES "Region"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "AidEvidence" ADD CONSTRAINT "AidEvidence_needId_fkey" FOREIGN KEY ("needId") REFERENCES "AidNeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AidEvidence" ADD CONSTRAINT "AidEvidence_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "AidDelivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AidVerificationRecord" ADD CONSTRAINT "AidVerificationRecord_needId_fkey" FOREIGN KEY ("needId") REFERENCES "AidNeed"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AidVerificationRecord" ADD CONSTRAINT "AidVerificationRecord_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "AidDelivery"("id") ON DELETE CASCADE ON UPDATE CASCADE;
