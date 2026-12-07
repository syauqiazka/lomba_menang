# DATABASE DOCUMENTATION — ResQMap (Neon PostgreSQL + Prisma 6)

**Schema Path:** `prisma/schema.prisma`  
**ORM:** Prisma Client `6.19.3` (bounded query wrapper `runDbQuery` + 4s circuit breaker in `src/lib/prisma.ts`)  
**Migrations Applied (6 total):**
1. `20261126000000_init` — Initial `Source`, `Region`, `DisasterEvent`, `EventImpact`, `Stat`.
2. `20261201000000_external_donation_ecosystem` — Historical donation tables (subsequently dropped).
3. `20261201150000_community_trust_safety` — `CommunityReport*` & safety/moderation/appeal/enforcement tables.
4. `20261202120000_user_accounts_and_evidence_blobs` — `UserAccount` & `PrivateFileBlob`.
5. `20261202153000_auth_lifecycle_and_email_verification` — `AuthToken`, `emailVerifiedAt`.
6. `20261202170000_resqmap_needs_aid_and_remove_fundraising` — Removes all 8 fundraising models and adds `AidNeed`, `AidDelivery`, `AidEvidence`, `AidVerificationRecord`.

---

## 1. Core Disaster & Provenance Models

| Model | Purpose | Key Relations & Constraints |
|---|---|---|
| `Source` | Attribution registry (`OFFICIAL`, `MEDIA`, `RESEARCH`, `EDITORIAL`) with URL, publisher, publication & access dates | Indexed on `category`, `importBatchId` |
| `Region` | Indonesian admin hierarchy (`PROVINCE`, `REGENCY_CITY`, `DISTRICT`, `VILLAGE`) — seeded with 38 provinces + 514 regencies/cities | `@unique` on `code`; self-relation `parentCode` |
| `DisasterEvent` | Geo-tagged disaster profile distinguishing `GEOLOGICAL` vs `ENVIRONMENTAL` (`EventNature`) | `impacts`, `stats`, `aidNeeds`, `aidDeliveries` |
| `EventImpact` | Impact per event & region (`affectedCount`, `displacedCount`, `injuredCount`, `fatalitiesCount`, `damagedHouses`, `PublicStatus`) linked to `Source` | `@@unique([eventId, regionId])` |
| `Stat` | National or regional statistic (`key`, `label`, `value`, `unit`, `asOfDate`) | Required FK to `Source` |

---

## 2. Aid Needs, Confirmed Delivery & Verification Models

- **`AidNeed`**: Stores `disasterEventId`, `regionCode`, `regionName`, `category` (`AidCategory`), `itemName`, `normalizedItemKey`, `quantity`, `unit`, `normalizedUnit`, `priority` (`CRITICAL..LOW`), `sourceName`, `isSimulation`, `reportedByUserId`, `verificationStatus` (`UNVERIFIED | VERIFIED | NEEDS_REVISION | REJECTED`).
- **`AidDelivery`**: Separates `deliveryStage` (`PLEDGED | IN_TRANSIT | CONFIRMED_RECEIVED`), `deliveryDate`, `receivedDate`, `providerName`, `isSimulation`, and `verificationStatus`.
- **`AidEvidence`**: Links to `needId` or `deliveryId`, storing `fileName`, `mimeType`, `sizeBytes`, `sha256`, unique `storageKey`, and `privacyLevel` (`PUBLIC_REDACTED | RESTRICTED_VERIFIER`).
- **`AidVerificationRecord`**: Append-only audit log recording `verifierId`, `verifierRole`, `previousStatus`, `newStatus`, mandatory `notes`, and `verifiedAt`.

---

## 3. Authentication, Binary Evidence & Community Trust Models

- **`UserAccount`**: `id`, unique `email`, `displayName`, `role` (`APPLICANT | MODERATOR | ADMIN`), scrypt `passwordHash`, `emailVerifiedAt`.
- **`AuthToken`**: Short-lived hashed OTP tokens for `EMAIL_VERIFY` and `PASSWORD_RESET` with attempt tracking and expiry indexes.
- **`PrivateFileBlob`**: Stores redacted private binary evidence (`storageKey`, `mimeType`, `bytes`) in Neon PostgreSQL when external object storage (R2/S3/Vercel Blob) is not configured.
- **Community Subsystem**: `CommunityReport`, `CommunitySafetyCheck`, `CommunityReportClaim`, `CommunityEvidence`, `CommunityModerationEvent`, `CommunityAbuseReport`, `CommunityAppeal`, `CommunityAccountEnforcement`.

---

## 4. Data Integrity & Simulation Isolation Guarantees

1. **Deterministic Reconciliation**: `reconcileAidRecords()` filters `isSimulation` out unless explicitly toggled (`includeSimulation: true`).
2. **No Silent Unit Mixing**: Metric scales convert cleanly (`ml`→`liter`, `gram`/`ton`→`kg`), while packaging units (`paket`, `dus`, `unit`, etc.) remain separate and emit explicit warnings if mixed on the same item.
3. **Production DB Safety**: Migrations use non-destructive `prisma migrate deploy`; no `prisma db push --force-reset` is used in production workflows.
