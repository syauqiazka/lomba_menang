# TECHNICAL DECISIONS — ResQMap Ecosystem

**Date:** 7 December 2026  
**Branch:** `feature/resqmap-competition-final`

---

## 1. Scope Reconciliation: Zero Fundraising vs Historical Donation Scope
- **Decision**: Enforce strictly **0% fundraising / 0% donation collection** while preserving the structured `AidNeed` / `AidDelivery` / `AidEvidence` / `AidVerificationRecord` tracking domain and curated official emergency channels (`/bantu`).
- **Rationale**: Verified against current `AGENTS.md`, `README.md`, `src/lib/community-safety.ts`, and Prisma migration `20261202170000_resqmap_needs_aid_and_remove_fundraising` which dropped all legacy fundraising tables. Introducing payment/crowdfunding forms would violate core competition rules and legal risk boundaries.

## 2. Shared Backend Session Architecture: Web Cookies + Mobile Bearer (`clientType`)
- **Decision**: Support HMAC-SHA256 signed tokens both via `HttpOnly` cookies (browser default) and `Authorization: Bearer` headers (`src/lib/session-auth.ts`), issuing raw `sessionToken` in JSON **only** when `clientType === 'mobile'` (`src/app/api/auth/session/route.ts`).
- **Rationale**: Web browsers keep full XSS resistance via `HttpOnly` cookies, while React Native native clients persist tokens safely in OS Keystore/Keychain via `expo-secure-store` without maintaining a duplicate backend or database.

## 3. Deterministic Aid Reconciliation & Metric Scale Canonicalization
- **Decision**: Keep reconciliation 100% deterministic (`src/lib/aid-reconciliation.ts`), scaling only exact SI metric families (`ml`→`liter` `/ 1000`, `gram`→`kg` `/ 1000`, `ton`→`kg` `* 1000`) while refusing heuristic conversions across discrete containers (`paket`, `dus`, `unit`).
- **Rationale**: Guessing how many kilograms or liters are in `"1 paket"` produces fabricated numbers. Incompatible units remain separated in rows and surface explicit `unitMismatchWarnings`. Confirmed surplus (`totalConfirmedReceived > totalVerifiedNeed`) is exposed in `surplusQuantity` while clamping `remainingQuantity >= 0`.

## 4. Offline Synchronization Integrity (`X-Idempotency-Key` & Timestamp Guard)
- **Decision**: Attach deterministic `clientSubmissionId` keys (`X-Idempotency-Key`) to mobile field mutations (`POST /api/aid/needs`, `POST /api/aid/deliveries`, `POST /api/community/reports`) via `src/lib/idempotency.ts`, and guard `AsyncStorage` snapshots against overwriting newer `syncedAt` timestamps.
- **Rationale**: Prevents duplicate database rows on flaky field networks while guaranteeing cached views explicitly warn users (`"Mode Offline — Menampilkan Data Snapshot Tersimpan"`).

## 5. Next.js 16 `cacheComponents` + Tag Invalidation
- **Decision**: Use `'use cache'` loaders with `cacheLife` & `cacheTag('aid-data' | 'community-data')` in `src/lib/cached-loaders.ts`, invalidated cleanly on writes via `safeRevalidateTag()` (`src/lib/cache-invalidation.ts`).
- **Rationale**: Eliminates dynamic skeleton waits on public pages while immediately reflecting new needs, deliveries, and verifier decisions. Wrapping `revalidateTag` in `try/catch` allows route handlers to be tested directly in Vitest Node suites without Next.js runtime stores.

## 6. Legacy Prototype Preservation (`mobile/` Expo Folder)
- **Decision**: Preserve the existing `mobile/` Expo SDK 52 / React Native 0.76 prototype intact (`PRESERVED_FROZEN`, ignored in root `tsconfig.json` and `eslint.config.mjs`) without deleting it or investing further engineering cycles unless official written competition rules explicitly require an APK/IPA.
- **Rationale**: Competition posters classify the category as `WEB/MOBILE APPS` with deliverables Video, Pitch Deck, and Software System on GitHub, without mandating a binary APK. Freezing rather than deleting respects existing tested work while concentrating all implementation quality into the primary Web Application.

## 7. Web Application First — Dual Adaptive UX + Optional Safe PWA
- **Decision**: Serve both **Desktop** (`>= 1024px`) and **Mobile Web** (`< 1024px` navigation / `< 768px` Bottom Sheets & card presentations) from the single Next.js 16 web application at `https://lombamenang.vercel.app/` with zero mandatory app installation, complemented by an optional public-only PWA (`src/app/manifest.ts`, `public/sw.js`, `src/components/pwa/PwaManager.tsx`).
- **Rationale**: Using responsive CSS breakpoints instead of exclusive user-agent branching prevents SSR hydration mismatches and API/DB duplication while giving smartphone users immediate browser access. Keeping `public/sw.js` strictly public read-only guarantees zero caching of authenticated sessions, private evidence files, moderation actions, or `?scope=mine` responses.

## 8. Safe Inline Image Evidence Preview (`?preview=1`)
- **Decision**: Support `?preview=1` on `/api/aid/evidence/[id]` to return `Content-Disposition: inline` **strictly** for validated raster image types (`image/jpeg`, `image/png`, `image/webp`), retaining `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and server-side RBAC/IDOR checks; PDFs and default downloads remain `attachment`.
- **Rationale**: Enables mobile and desktop verifiers in `AidVerificationClient.tsx` to inspect uploaded field photos directly before making verification decisions without exposing inline scriptable document types (e.g. HTML/SVG/PDF) or public cache leaks.
