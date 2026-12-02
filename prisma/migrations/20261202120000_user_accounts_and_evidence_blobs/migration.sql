-- Additive migration for persistent UserAccount & PrivateFileBlob storage

CREATE TABLE IF NOT EXISTS "UserAccount" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'APPLICANT',
    "passwordHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserAccount_email_key" ON "UserAccount"("email");
CREATE INDEX IF NOT EXISTS "UserAccount_email_idx" ON "UserAccount"("email");
CREATE INDEX IF NOT EXISTS "UserAccount_role_idx" ON "UserAccount"("role");

CREATE TABLE IF NOT EXISTS "PrivateFileBlob" (
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateFileBlob_pkey" PRIMARY KEY ("storageKey")
);
