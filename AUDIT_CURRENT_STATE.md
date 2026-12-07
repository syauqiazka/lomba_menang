# AUDIT CURRENT STATE — ResQMap (Phase 0 Verification Baseline)

**Audit Date:** 7 December 2026  
**Branch:** `feature/resqmap-competition-final`  
**Audited Website:** `https://lombamenang.vercel.app/`  
**Scope:** Full technical verification against actual source code, build output, GeoJSON assets, tests, and local toolchain.

---

## 1. Verified Technology Stack (from `package.json` & lockfile)

| Package / Tool | Declared Version | Installed / Observed Version |
|---|---|---|
| Next.js | `16.4.6` (`cacheComponents: true`, `partialPrefetching: true`) | `16.4.6` |
| React / React DOM | `19.3.0` | `19.3.0` |
| TypeScript | `^5` | Strict mode (`tsc --noEmit`) |
| Prisma / `@prisma/client` | `^6.19.3` / `^6.19.3` | `6.19.3` (6 SQL migrations) |
| MapLibre GL JS | `6.20.0` (worker synced in `public/map/`) | `6.20.0` |
| GSAP | `^3.15.1` | `3.15.1` |
| Google ADK (`@google/adk`) | `^2.5.0` | `2.5.0` (`gemini-2.5-flash`) |
| Model Context Protocol (`@modelcontextprotocol/sdk`) | `^1.32.2` | `1.32.2` |
| Vitest | `4.1.12` (note: historical doc stated 1.6.1; actual is 4.1.12) | `4.1.12` |
| Tailwind CSS / `@tailwindcss/turbopack` | `4.3.3` | `4.3.3` |
| Zod | `^4.6.7` | `4.6.7` |
| Node.js / npm | — | `v22.14.0` / `10.9.2` |

---

## 2. Production Website & Web Routes Audit (`https://lombamenang.vercel.app/`)

Live HTTP probe executed on 7 December 2026:

| Route | HTTP Status | Payload Size | Notes |
|---|---|---|---|
| `/` | `200` | 179,697 B | Live/snapshot hero, stats, featured case studies |
| `/peta` | `200` | 136,438 B | Interactive MapLibre 38 provinces + lazy regencies |
| `/kejadian` | `200` | 55,843 B | Official disaster events index |
| `/kebutuhan` | `200` | 56,073 B | Needs & confirmed aid reconciliation dashboard |
| `/verifikasi` | `200` | 28,337 B | Verifier portal (auth-gated queue) |
| `/asisten` | `200` | 34,763 B | Google ADK + MCP Zero-Trust AI Disaster Analyst |
| `/api/events?limit=5` | `200` | 2,344 B | Public JSON API serving disaster event summaries |

Additional implemented web routes verified in `src/app/`:
- Public pages: `/kejadian/[id]`, `/kasus`, `/kasus/[slug]`, `/kasus/ntt-2026`, `/tren`, `/metodologi`, `/sumber`, `/bantu`, `/community`, `/community/[id]`, `/community/guidelines`.
- Authenticated / staff pages: `/login`, `/akun`, `/community/create`, `/community/moderation`, `/verifikasi`.
- API groups: `/api/auth/*`, `/api/aid/*`, `/api/events/*`, `/api/map/*`, `/api/trends`, `/api/community/*`, `/api/agent`, `/api/mcp/disaster-data`, `/api/mcp/geo-maps`.

---

## 3. Geospatial Assets Verification (`public/geo/`)

Inspection confirmed that boundaries are **authoritative Indonesian administrative polygons derived from BIG (`BATAS_KABKOTA_AR`)**, NOT placeholder rectangles:
- `public/geo/provinces.geojson`: `868,500` bytes, `38` province features (`23,485` coordinate brackets, properties include `code`, `name`, `level`, `KODE_PROV`, `PROVINSI`).
- `public/geo/regencies/`: `38` province-sharded GeoJSON files lazy-loaded on demand per selected province.
- `public/geo/regencies.geojson`: `8,866,176` bytes, `514` regency/city features (`445,008` coordinate brackets, `source: "BIG BATAS_KABKOTA_AR"`, retained only as server/CLI reference — never shipped wholesale to the browser).

---

## 4. Product Scope Conflict Verification (Fundraising vs ResQMap)

- Historical project decisions for *Bismillah Menang* included donation campaigns and external fundraising platform sync logs.
- Prisma migration `prisma/migrations/20261202170000_resqmap_needs_aid_and_remove_fundraising` explicitly removed all 8 fundraising models (`ExternalFundraisingPlatform`, `FundraisingCampaignApplication`, `FundraisingCampaign`, etc.) and added `AidNeed`, `AidDelivery`, `AidEvidence`, and `AidVerificationRecord`.
- Community moderation and UI (`README.md`, `AGENTS.md`, `src/lib/community-safety.ts`) consistently enforce **0% fundraising / no bank accounts / no payments**, restricting external links to verified government & humanitarian agencies on `/bantu` (`BNPB 117`, `Basarnas 115`, `PMI`, `Baznas`, `Kemensos`).
- This final decision will be formally documented in `PRODUCT_SCOPE.md`.

---

## 5. Identified Technical Gaps & Action Items

| Priority | Gap Identified | Resolution Plan |
|---|---|---|
| **P0** | No native Android/iOS mobile application exists in the repository (`mobile/` missing). | Build native Expo React Native + TypeScript + Expo Router app in `mobile/` sharing the existing backend. |
| **P0** | Session auth (`src/lib/session-auth.ts`) only reads HttpOnly cookies; native mobile `fetch` cannot manage browser HttpOnly cookies reliably across restarts/SecureStore. | Extend `getSessionFromRequest` to support `Authorization: Bearer <signedToken>` alongside cookies, and return `sessionToken` only for `clientType: 'mobile'` logins stored in `expo-secure-store`. |
| **P0** | Offline mobile sync retries need duplicate protection across `POST /api/aid/needs` and `POST /api/community/reports`. | Add server-side bounded `X-Idempotency-Key` / `clientSubmissionId` deduplication (`src/lib/idempotency.ts`). |
| **P1** | `src/lib/aid-reconciliation.ts` normalizes unit aliases (`l` -> `liter`, `kg`, `gr` -> `gram`), but does not convert compatible SI scales (`ml` <-> `liter`, `gram` <-> `kg` <-> `ton`) deterministically. | Add deterministic metric scale canonicalization (`ml`->`liter`, `gram`/`ton`->`kg`) while continuing to separate incompatible discrete packaging (`paket`, `dus`, `unit`). |
| **P1** | `AGENTS.md` (Section 2.4 MVP note), `design.md` (old palette `#ffffff`/Newsreader/Roboto), and `READINESS_REPORT.md` are out of sync with the implemented Ocean-Teal `#0f3548` + Sunlit Ivory `#faf9f6` + `Bricolage Grotesque`/`IBM Plex Sans` system and mobile architecture. | Synchronize `AGENTS.md`, `design.md`, and `README.md`, and create complete competition deliverables (`PRODUCT_SCOPE.md`, `ARCHITECTURE.md`, `API_DOCUMENTATION.md`, `DATABASE_DOCUMENTATION.md`, `SECURITY_REPORT.md`, `TEST_REPORT.md`, `MOBILE_SETUP.md`, `DEPLOYMENT_GUIDE.md`, `COMPETITION_READINESS_REPORT.md`, `docs/COMPETITION_PRESENTATION.md`). |
| **Constraint** | Local machine lacks `java`, `adb`, `ANDROID_HOME`, `eas`, and `expo` global CLI tools. | Configure standard `mobile/eas.json` (`preview` APK + `production` AAB), validate manifest with `npx expo config --type public`, TypeScript, and Vitest locally, and report local Android binary packaging status honestly. |

---

## 6. Baseline Web Verification Before Phase 1 Edits

Recorded from sequential runs on current codebase:
- `npm run security:check`: **PASS** (0 dangerous sinks, 0 hardcoded secrets).
- `npm run typecheck`: **PASS** (`tsc --noEmit` exit 0).
- `npm run lint`: **PASS** (`eslint` 0 errors, 0 warnings).
- `npm test`: **PASS** (`12` test files, `99` tests passed in Vitest `4.1.12`).
- `npm run build`: **PASS** (`next build` 51/51 routes generated with `cacheComponents: true`).
