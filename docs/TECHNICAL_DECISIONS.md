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

## 6. Mobile Packaging Stack (Expo SDK 52 + EAS Profiles)
- **Decision**: Build native mobile app in `mobile/` using Expo SDK 52, React Native 0.76, Expo Router, `expo-secure-store`, `expo-image-picker` (`exif: false`), `@react-native-community/netinfo`, and `react-native-webview` with an automatic native list/38-province fallback when offline.
- **Rationale**: Avoids needing heavyweight local Android SDK dependencies on a solo developer Windows machine while remaining buildable to `.apk`/`.aab` via `mobile/eas.json`.

## 7. Browser-First Mobile Web Experience + Safe Public-Only PWA
- **Decision**: Serve adaptive Desktop (`>= 1024px`) and Mobile Web (`< 1024px` navigation / `< 768px` sheets & card presentations) at the same Next.js routes with zero mandatory app installation, backed by optional standalone PWA metadata and a strictly public-only Service Worker (`public/sw.js`).
- **Rationale**: Citizens and field volunteers in disaster situations need immediate browser access via a single link without APK sideloading friction. Keeping `public/sw.js` strictly public read-only guarantees zero caching of authenticated sessions, private evidence files, moderation actions, or `?scope=mine` responses, while leaving the existing `mobile/` Expo codebase intact as an optional native wrapper.
