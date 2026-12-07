# API DOCUMENTATION — ResQMap Shared Backend

**Base URL (Production):** `https://lombamenang.vercel.app`  
**Security Layer:** All `/api/*` endpoints pass through `src/proxy.ts` (method allowlist, distributed Upstash Redis / in-memory rate limiting, Origin-vs-Host CSRF validation for browser mutations, probe/scanner filtering).

---

## 1. Authentication Contract

ResQMap supports two session transports backed by identical HMAC-SHA256 tokens (`src/lib/session-auth.ts`):
- **Web Browser Clients**: HttpOnly `SameSite=Lax` cookie (`resqmap_session`, 12-hour TTL).
- **Native Mobile Clients**: `Authorization: Bearer <sessionToken>` header stored in `expo-secure-store`.

### `GET /api/auth/session`
Returns current authentication state `{ authenticated: boolean, user: SessionUser | null }`. Header `Cache-Control: no-store`.

### `POST /api/auth/session`
Supports public account login, OTP registration, and staff authentication (`MODERATOR` / `ADMIN` with server-side key verification).
- **Body fields**:
  - `mode`: `'login' | 'register' | 'register_request_otp' | 'register_confirm_otp'`
  - `role`: `'APPLICANT' | 'MODERATOR' | 'ADMIN'`
  - `email`, `password` (min 8 chars), `displayName`, `otpCode` (6 digits), `accessKey` (staff only)
  - `clientType`: `'web' | 'mobile'` (default `'web'`; when `'mobile'`, returns `sessionToken` and `expiresAt` in JSON response for SecureStore persistence).
- **Error codes**: `INVALID_JSON` (400), `VALIDATION_ERROR` (400), `PASSWORD_AND_EMAIL_REQUIRED` (400), `OTP_REQUIRED` (400), `INVALID_CREDENTIALS` (401), `INVALID_PRIVILEGED_KEY` (401).

### `POST /api/auth/verify-email` & `POST /api/auth/password-reset`
6-digit OTP issuance & confirmation (`RESEND_API_KEY` + branded HTML template, enumeration-safe responses).

---

## 2. Events & Core Aid Reconciliation Endpoints

### `GET /api/events`
Query params: `page` (default 1), `limit` (max 50), `includeSimulation` (`'1'` or `'0'`).  
Returns `{ updatedAt, includeSimulation, events: DisasterEventSummaryDTO[], pagination }`.  
Cache: `public, s-maxage=30, stale-while-revalidate=120`.

### `GET /api/events/[id]`
Returns full `DisasterEventDetailDTO` (`event`, `impacts`, `reconciliation`, `timeline`). Returns `404` (`EVENT_NOT_FOUND`) if missing.

### `GET /api/aid/reconciliation`
Query params: `eventId`, `regionCode`, `category`, `includeSimulation=1`.  
Returns deterministic reconciliation `{ updatedAt, includeSimulation, reconciliation: AidReconciliationSummaryDTO }`.
- Only `VERIFIED` `AidNeed` and `VERIFIED` + `CONFIRMED_RECEIVED` `AidDelivery` affect `remainingQuantity`.
- `PLEDGED` and `IN_TRANSIT` are reported separately in `pledgedOrInTransitQuantity`.
- Compatible metric units are scaled deterministically (`ml`→`liter`, `gram`/`ton`→`kg`).

### `GET /api/aid/needs` & `POST /api/aid/needs`
- `GET`: Public returns only `VERIFIED` needs unless `scope=mine` (authenticated user sees own submissions & review feedback).
- `POST` (**Auth Required**: `APPLICANT | MODERATOR | ADMIN`):
  - Supports `X-Idempotency-Key` header or `clientSubmissionId` body field (8–128 chars) — duplicate mobile retries return cached 201 JSON with `X-Idempotency-Replayed: true`.
  - Newly submitted needs always enter with `verificationStatus: 'UNVERIFIED'`.

### `GET /api/aid/deliveries` & `POST /api/aid/deliveries`
Records assistance dispatches (`PLEDGED`, `IN_TRANSIT`, `CONFIRMED_RECEIVED`) defaulting to `UNVERIFIED`.
- `GET`: Supports `scope=mine` (authenticated user sees own delivery submissions).
- `POST` (**Auth Required**: `APPLICANT | MODERATOR | ADMIN`): Supports `X-Idempotency-Key` / `clientSubmissionId` (replayed retries return `201` with `X-Idempotency-Replayed: true`) and triggers `safeRevalidateTag('aid-data')`.

### `GET /api/aid/evidence/[id]` & `POST /api/aid/evidence`
Uploads supporting images/documents (MIME + magic-byte validation, size limit, automatic EXIF/GPS metadata stripping, stored privately in Cloudflare R2/S3, Vercel Blob, or Neon `PrivateFileBlob`). Download enforces IDOR guard (`MODERATOR`/`ADMIN` or owner).

### `GET /api/aid/verify`, `POST /api/aid/verify`, `PATCH /api/aid/verify`
- **RBAC**: `MODERATOR | ADMIN` only (`FORBIDDEN_ROLE` 403 otherwise).
- Transitions target status to `VERIFIED`, `NEEDS_REVISION`, or `REJECTED` with mandatory `notes` (min 5 chars).
- Blocks self-approval (`SELF_APPROVAL_FORBIDDEN` 403) and writes immutable `AidVerificationRecord` inside a Prisma transaction.

---

## 3. Geospatial & Trends Endpoints

| Endpoint | Method | Purpose & Parameters |
|---|---|---|
| `/api/map/incidents` | `GET` | Aggregated multi-source feed; supports `category`, `bbox=minLng,minLat,maxLng,maxLat`, `page`, `limit`, `refresh=1`, plus `sourceFreshness` & `qualitySummary` anomaly audit. |
| `/api/map/regions/[code]` | `GET` | Detailed stats, impacts & sources for official province (`2` digits) or regency (`4` digits) code. |
| `/api/map/earthquakes/realtime` | `GET` | BMKG InaTEWS live stream + fallback snapshot status. |
| `/api/trends` | `GET` | Multi-disaster daily time series (`category`, `range=7|30|90|365`), YoY comparison, 38-province trend report. |
| `/api/aid/map` & `/api/community/map` | `GET` | GeoJSON feature overlays for map visualization. |

---

## 4. Community Trust & Safety Endpoints

- `GET /api/community/reports` (supports `category`, `province`, `page`, `limit`, or `scope=mine` with Bearer/Cookie auth)
- `POST /api/community/reports` (authenticated, `X-Idempotency-Key` supported, automated keyword/privacy/QRIS safety pipeline -> `PENDING` human pre-moderation)
- `GET /api/community/reports/[id]`, `POST /api/community/evidence`, `POST /api/community/abuse`, `POST /api/community/appeals`
- `/api/community/moderation/*` (`MODERATOR`/`ADMIN` only overview, report decisions, claim verification, abuse handling, appeals, enforcement)

---

## 5. AI & MCP Endpoints

- `POST /api/agent`: Prompt-injection checked (`detectPromptInjection`), invokes read-only Google ADK + MCP tools.
- `POST /api/mcp/disaster-data` & `POST /api/mcp/geo-maps`: Stateless JSON-RPC MCP transports protected by short-lived scoped Bearer tokens (`verifyBearerServiceRequest`).
