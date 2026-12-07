# ARCHITECTURE — ResQMap (One Responsive Web Application + Shared Backend)

## 1. Unified System Topology

ResQMap operates as **one responsive Next.js 16 web application** serving dedicated **Desktop** and **Mobile Browser** experiences at the same URL over a unified backend, authentication, validation layer, and Neon PostgreSQL persistence (with an archived Expo prototype in `mobile/` preserved frozen, not expanded; see `docs/ARCHITECTURE_REALIGNMENT.md`).

```text
┌─────────────────────────────────────┐     ┌────────────────────────────────────────┐
│   DESKTOP BROWSER EXPERIENCE        │     │   MOBILE WEB EXPERIENCE (Same URL)     │
│   - Floating Capsule Nav, Sidebars  │     │   - MobileBottomNav (5 Thumb Tabs)     │
│   - Full MapLibre Canvas + Tables   │     │   - Map Bottom Sheets + Mobile Cards   │
│   - Full Verifier & Admin Console   │     │   - Optional Safe Public PWA (/sw.js)  │
└──────────────────┬──────────────────┘     └───────────────────┬────────────────────┘
                   │ Same-Origin + Origin CSRF + HttpOnly Cookie │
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

## 3. Preserved Native Prototype (`mobile/` — Frozen)

- An earlier Expo SDK 52 / React Native 0.76 prototype in `mobile/` (with `expo-secure-store`, `AsyncStorage` offline queue, and Bearer API client) is preserved intact and excluded from expansion under the Web-Application-First realignment (`docs/ARCHITECTURE_REALIGNMENT.md`). No competition deliverables depend on compiling or shipping an APK/IPA.

---

## 4. Shared AI & Zero-Trust MCP Architecture

- `src/lib/adk-disaster-agent.ts` instantiates Google ADK `LlmAgent` (`gemini-2.5-flash`) paired with two **read-only stateless MCP servers**:
  1. `/api/mcp/disaster-data`: `get_disaster_incidents`, `get_disaster_trends`, `get_region_detail`, `list_official_sources`, `get_aid_reconciliation`.
  2. `/api/mcp/geo-maps`: region metadata, inaRISK hazard layers, nearby incidents.
- Inter-service calls use short-lived (90s) scoped HMAC-SHA256 Bearer tokens (`src/lib/service-auth.ts`). If `GEMINI_API_KEY` is omitted, direct MCP fallback still returns grounded, source-cited summaries without hallucinating metrics.
