# ARCHITECTURE — ResQMap Ecosystem (Web + Native Mobile + Shared Backend)

## 1. Unified System Topology

ResQMap operates as a **single-backend, multi-client ecosystem** where Web and Mobile share identical authentication, authorization, validation schemas, business logic, and Neon PostgreSQL persistence.

```text
┌─────────────────────────────────────┐     ┌────────────────────────────────────────┐
│   WEB CLIENT (Next.js 16 App Router) │     │   NATIVE MOBILE APP (Expo React Native) │
│   - Server Components ('use cache') │     │   - Expo Router (5 Tabs + Detail Stack)│
│   - MapLibre GL JS 6.20.0 + GSAP    │     │   - Expo SecureStore (HMAC Bearer)     │
│   - HttpOnly Cookie Session         │     │   - AsyncStorage Snapshot & Queue      │
└──────────────────┬──────────────────┘     └───────────────────┬────────────────────┘
                   │ Same-Origin + Origin CSRF                  │ Authorization: Bearer <token>
                   │                                            │ + X-Idempotency-Key
                   └──────────────────────┬─────────────────────┘
                                          ▼
                   ┌──────────────────────────────────────────────┐
                   │   SHARED SECURITY PROXY (src/proxy.ts)       │
                   │   - Distributed Rate Limiting (Upstash/Mem)  │
                   │   - Method Allowlist, XSS/SQLi Scanner Guard │
                   │   - Strict CSP, HSTS, X-Frame-Options: DENY  │
                   └──────────────────────┬───────────────────────┘
                                          ▼
┌────────────────────────────────────────────────────────────────────────────────────┐
│                       SHARED SERVERLESS BACKEND (src/app/api/*)                    │
│  ├─ Auth & Lifecycle: /api/auth/session, /api/auth/verify-email, password-reset    │
│  ├─ Core Domain & Aid: /api/events/*, /api/aid/needs, deliveries, evidence, verify │
│  ├─ Geospatial Telemetry: /api/map/incidents (bbox/paged), regions, earthquakes    │
│  ├─ Community Trust & Safety: /api/community/* (pre-moderation + UU PDP redaction) │
│  └─ AI & MCP Layer: /api/agent (Google ADK gemini-2.5-flash)                       │
│        ├─ MCP Server 1: /api/mcp/disaster-data (Read-Only HMAC-SHA256 90s Bearer)  │
│        └─ MCP Server 2: /api/mcp/geo-maps (Read-Only HMAC-SHA256 90s Bearer)       │
└─────────────────────────────────────────┬──────────────────────────────────────────┘
                                          │ Prisma 6.19.3 (Bounded Query + Fallback)
                                          ▼
┌────────────────────────────────────────────────────────────────────────────────────┐
│                         NEON POSTGRESQL + PRIVATE STORAGE                          │
│  - Core Entities: Source, Region (38 Prov + 514 Kab/Kota), DisasterEvent,          │
│                   EventImpact, Stat                                                │
│  - Aid Domain: AidNeed, AidDelivery, AidEvidence, AidVerificationRecord            │
│  - Auth & Community: UserAccount, AuthToken, CommunityReport*, PrivateFileBlob     │
└────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Web Architecture (`src/`)

- **Next.js 16.4.6 (`cacheComponents: true`, `partialPrefetching: true`)**: Public data pages (`/`, `/peta`, `/kejadian`, `/kasus`, `/sumber`, `/tren`, `/kebutuhan`, `/community`) use explicit `'use cache'` loaders in `src/lib/cached-loaders.ts` with `cacheLife(...)` policies and instant initial HTML hydration without client skeleton waits.
- **Geospatial Progressive Loading**: `provinces.geojson` (868.5 KB, 38 polygons) renders nationally on load; regency polygons (`public/geo/regencies/<code>.geojson`, derived from BIG `BATAS_KABKOTA_AR`) are fetched lazily only when a user selects a province. Incidents are filtered and paginated (`bbox`, `page`, `limit`).
- **Deterministic Business Logic Separation**: Aid gap reconciliation lives strictly in pure server logic (`src/lib/aid-reconciliation.ts`), completely isolated from LLM reasoning.

---

## 3. Native Mobile Architecture (`mobile/`)

- **Framework**: Expo SDK 52, React Native 0.76, TypeScript (strict), Expo Router (`(tabs)` for `Beranda`, `Peta`, `Laporan`, `Aktivitas`, `Profil` + stack screens `onboarding`, `auth`, `kejadian/[id]`, `asisten`).
- **Token Security (`mobile/src/lib/secure-storage.ts`)**: Stores the HMAC-signed session token in platform secure hardware (`expo-secure-store` Keystore/Keychain), never in unencrypted `AsyncStorage`.
- **Offline-Resilient Synchronization (`mobile/src/lib/offline-store.ts`)**:
  - Public disaster snapshots and reconciliation summaries are cached with explicit ISO sync timestamps (`syncedAt`) formatted in WIB, and older timestamps are rejected from overwriting newer server snapshots.
  - Field submissions prepared while offline (or interrupted by request timeout) are queued with a deterministic `clientSubmissionId` and replayed automatically on NetInfo reconnection using `X-Idempotency-Key` so retries never duplicate records.
  - Cache views display a visible offline banner clarifying that cached snapshots are **not** real-time data.

---

## 4. Shared AI & Zero-Trust MCP Architecture

- `src/lib/adk-disaster-agent.ts` instantiates Google ADK `LlmAgent` (`gemini-2.5-flash`) paired with two **read-only stateless MCP servers**:
  1. `/api/mcp/disaster-data`: `get_disaster_incidents`, `get_disaster_trends`, `get_region_detail`, `list_official_sources`, `get_aid_reconciliation`.
  2. `/api/mcp/geo-maps`: region metadata, inaRISK hazard layers, nearby incidents.
- Inter-service calls use short-lived (90s) scoped HMAC-SHA256 Bearer tokens (`src/lib/service-auth.ts`). If `GEMINI_API_KEY` is omitted, direct MCP fallback still returns grounded, source-cited summaries without hallucinating metrics.
