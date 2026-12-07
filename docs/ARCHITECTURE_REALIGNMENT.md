# ARCHITECTURE REALIGNMENT — ResQMap (Web Application First, Competition Edition 2026)

**Date:** 7 December 2026  
**Branch:** `feature/resqmap-competition-final`  
**Competition Category:** `WEB/MOBILE APPS`  
**Competition Deadline:** 31 December 2026  
**Primary Entry Point:** `https://lombamenang.vercel.app/`

This document supersedes earlier dual-app assumptions and aligns the ResQMap codebase, verification gates, and competition documentation around the finalized product architecture: **one responsive Next.js web application serving dedicated Desktop and Mobile Web experiences at the same URL.**

---

## 1. Previous Architectural Assumptions (Pre-Realignment)

1. **Dual-Application Mandate**: Earlier implementation prompts assumed ResQMap had to be built and shipped as two separate software clients — a Next.js Web app (`src/`) AND a standalone native Android/iOS React Native / Expo app (`mobile/`) — with both demonstrated equally to judges.
2. **Compulsory APK / Binary Submission**: Earlier readiness reports flagged the absence of a local Android SDK / `eas` CLI binary compile (`mobile/*.apk`) as a production submission `BLOCKED` condition.
3. **Compressed Timeline (14 December 2026)**: Earlier plans compressed implementation and mobile binary packaging into a 7–14 December 2026 window.

---

## 2. Valid Assumptions That Remain Unchanged

All core product, domain, safety, and technical decisions in ResQMap remain valid and intact:
- **0% Fundraising / Non-Donation Boundary**: Strictly no donation collection, crowdfunding wallets, QRIS, payment gateways, or bank transfers (enforced by Prisma migration `20261202170000` and `src/lib/community-safety.ts`). Official links stay curated on `/bantu`.
- **Evidence-Based Deterministic Aid Reconciliation**: `src/lib/aid-reconciliation.ts` enforces deterministic reconciliation (`Remaining = Verified Needs − Confirmed Received Verified Deliveries`), SI metric unit conversion (`ml`/`liter`, `gram`/`kg`/`ton`), separation of `PLEDGED`/`IN_TRANSIT`, explicit `Surplus` surfacing, and honest `"Belum cukup data"` handling.
- **Role-Based Human Verification & Audit Integrity**: Server-side `MODERATOR`/`ADMIN` RBAC (`src/app/api/aid/verify/route.ts`), anti-self-approval (`SELF_APPROVAL_FORBIDDEN`), mandatory verification notes (>= 5 chars), and immutable `AidVerificationRecord` audit trail.
- **Privacy & Security Controls**: `src/proxy.ts` (distributed Upstash Redis / memory rate limiting, Origin-vs-Host CSRF, scanner guard, strict CSP without `unsafe-eval`), EXIF/GPS metadata stripping (`src/lib/image-privacy.ts`), magic-byte upload validation (`src/lib/evidence-validation.ts`), private IDOR-guarded evidence storage (`src/lib/object-storage.ts`, `/api/aid/evidence/[id]`), and UU PDP No. 27/2022 automatic redaction.
- **Geospatial Core & AI Guardrails**: MapLibre GL JS 6.20.0 with BIG `BATAS_KABKOTA_AR` (38 provinces + 514 lazy-loaded kab/kota) + multi-source feeds, and read-only Google ADK + 2 Zero-Trust 90s HMAC MCP servers (`src/lib/adk-disaster-agent.ts`).

---

## 3. Superseded Assumptions

| Superseded Assumption | Corrected Decision (Active) |
|---|---|
| Mandatory dual-platform development (Web + Native Mobile App) | **One responsive Next.js Web Application (`src/`)** delivering Desktop and Mobile Browser experiences from the same URL (`https://lombamenang.vercel.app/`). |
| Mandatory Android `.apk` / `.ipa` deliverable inferred from "WEB/MOBILE APPS" category | Competition posters specify 3 deliverables: **Video**, **Pitch Deck**, and **Software System** (uploaded to GitHub). No written rule mandates an APK/IPA; this requirement remains unverified/not established. |
| Users must install a mobile app or Expo wrapper | Users access core Mobile ResQMap features directly in smartphone browsers with **zero mandatory installation**. PWA (`manifest.ts`, `public/sw.js`) is purely an optional safe convenience layer. |
| Deadline 14 December 2026 | Competition deadline is **31 December 2026**. |

---

## 4. Existing Mobile-Related Implementation Audit

### A. Active Primary — Mobile Web Experience (`src/` + `public/`)
- **Mobile Bottom Navigation**: `src/components/layout/MobileBottomNav.tsx` (`lg:hidden`, 5 thumb-zone items with `pb-safe` safe-area padding and context-aware 5th tab: `Verifikasi` / `Akun` / `Masuk`).
- **Map Bottom Sheets**: `src/components/map/RegionPanel.tsx` and `src/components/map/IncidentPanel.tsx` switch dynamically on `< 768px` (`rounded-t-3xl`, `max-h-[82dvh]`, drag handle, tap backdrop to close) while staying right-side drawers on `>= 768px`.
- **Responsive Dashboard, Tables & Verification**:
  - `src/app/page.tsx`: Mobile 2x2 Quick-Action Dock (`md:hidden`) in the upper fold.
  - `src/components/aid/MobileReconciliationCards.tsx`: Mobile-first reconciliation card view (`md:hidden`) shared by `/kebutuhan` (`AidTransparencyClient.tsx`) and `/kejadian/[id]` (`EventDetailClient.tsx`), plus mobile Impact cards in `EventDetailClient.tsx`.
  - `src/components/aid/AidVerificationClient.tsx`: `min-h-[44px]` stacked touch action buttons, touch evidence links, progressive `<details>` audit trail, and inline raster photo preview (`?preview=1`).
- **Optional Safe PWA**: `src/app/manifest.ts`, `public/icons/*.png`, `public/sw.js` (strictly bypasses mutations, auth, evidence, moderation, `?scope=mine`), `src/components/pwa/PwaManager.tsx`, `src/app/layout.tsx` (`viewportFit: "cover"`), and `/sw.js` headers in `next.config.ts`.

### B. Preserved / Frozen — Expo React Native (`mobile/`)
- **Actual Contents Inspected**: `mobile/` holds an Expo SDK 52 / React Native 0.76 app (5 tabs `Beranda`, `Peta`, `Laporan`, `Aktivitas`, `Profil` + stack screens `auth`, `onboarding`, `kejadian/[id]`, `verifikasi`, `asisten`), consuming `/api/auth/session` (`clientType: 'mobile'`), `/api/aid/*`, and `/api/community/*` via `Authorization: Bearer`, `X-Idempotency-Key`, and `AsyncStorage` offline queue.
- **Classification**: **Functional duplicate UI wrapper** built under the superseded dual-app assumption.
- **Action Taken**: **Preserved intact, excluded from Next.js TypeScript/ESLint (`tsconfig.json`, `eslint.config.mjs`), and FROZEN (neither deleted nor expanded)** in accordance with Section 4 (*"Do not delete the existing native project without documented owner approval; do not spend time expanding it"*).
- **Reusable Shared Backend Kept**: Bearer token validation (`src/lib/session-auth.ts`) and idempotency-key replay guard (`src/lib/idempotency.ts`) remain beneficial defensive backend improvements for flaky web connections as well and stay intact.

---

## 5. Existing Desktop-Related Implementation Audit

- **Navigation & Shell**: `src/components/layout/Navigation.tsx` (floating capsule pill bar, info dropdown, role-aware staff capsule, custom `<CustomSelect />` everywhere instead of native OS popups) and `src/components/layout/MainLayout.tsx`.
- **Interactive Analytical Surfaces**: Full desktop hero explorer (`HeroQuickExplorer.tsx`), full-viewport desktop MapLibre canvas (`lg:h-[600px]`) paired with `lg:col-span-4` desktop region filter sidebar (`DisasterMap.tsx`) and fixed right drawers (`RegionPanel.tsx`, `IncidentPanel.tsx`), 6-column reconciliation & impact tables (`hidden md:block`), multi-year province trend charts (`/tren`), editorial case studies (`/kasus/*`), AI assistant (`/asisten`), community pre-moderation queue (`/community/moderation`), and verifier console (`/verifikasi`).

---

## 6. Unnecessary Duplication Assessment

- **Next.js Web Layer (`src/`)**: **Zero route or API duplication.** Desktop and Mobile Web render from the exact same routes (`/`, `/peta`, `/kebutuhan`, `/kejadian`, `/kejadian/[id]`, `/community`, `/verifikasi`, etc.), the exact same API endpoints, the exact same `'use cache'` data loaders, and the exact same Prisma models. Shared mobile presentation logic was extracted to reusable components (`MobileReconciliationCards.tsx`, `renderEvidenceList` helper).
- **Separate Native Folder (`mobile/`)**: Represents duplicated UI screens (`mobile/app/*`) on top of the shared API. Keeping it frozen avoids both destructive deletion and wasted engineering effort.

---

## 7. Required Architectural Changes Executed

1. **Documentation & Scoring Alignment**: Created `docs/ARCHITECTURE_REALIGNMENT.md`, realigned `README.md`, `ARCHITECTURE.md`, `PRODUCT_SCOPE.md`, `COMPETITION_READINESS_REPORT.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/TECHNICAL_DECISIONS.md`, and `docs/COMPETITION_DEMO_SCRIPT.md` to **Web Application First**, category **WEB/MOBILE APPS**, deadline **31 December 2026**, and the **9 official scoring criteria (100 points)** + **3 deliverables (Video, Pitch Deck, Software System)**.
2. **Verifier Inline Evidence Preview**: Added safe allowlisted inline image preview (`?preview=1` restricted to `image/jpeg`, `image/png`, `image/webp` with `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, and strict RBAC/IDOR enforcement) in `src/app/api/aid/evidence/[id]/route.ts` and `src/components/aid/AidVerificationClient.tsx`, allowing reviewers on both mobile phones and desktops to inspect photographic field proof inline before approving needs or deliveries.

---

## 8. Possible Regressions & Mitigations

| Risk Area | Regression Risk | Mitigation Applied |
|---|---|---|
| Inline evidence preview (`?preview=1`) | Executable SVG/HTML or PDF rendered inline (XSS risk) or cached by browser/SW | Inline `Content-Disposition` strictly allowlisted to raster `image/jpeg`, `image/png`, `image/webp`; PDFs forced `attachment`; `X-Content-Type-Options: nosniff` + `Cache-Control: private, no-store` kept; `public/sw.js` bypasses `/api/aid/evidence/*`. |
| Dual-viewport layouts | Hydration mismatch between SSR and client or horizontal overflow (`scrollWidth > innerWidth`) | Pure CSS responsive breakpoints (`md:hidden` / `hidden md:block` / `lg:hidden`) without fragile user-agent branching; verified across all 7 required viewports (`360×800` to `1440×900`). |
| Desktop regressions from mobile refactors | Accidental loss of desktop table columns, filters, or right-side map panels | Verified desktop viewports (`1280×800`, `1440×900`) retain floating navbar, right-side panels, full tables, and `MobileBottomNav` hidden (`display: none`). |

---

## 9. Recommended Implementation Order (Up to 31 December 2026)

1. **Immediate (Completed in this Realignment)**:
   - Finalize architecture documentation (`ARCHITECTURE_REALIGNMENT.md`), verifier inline image preview + unit/E2E verification, 7-viewport testing, and competition scoring matrix + 3-deliverable checklist.
2. **Short-Term Production Polish (Before Deployment Sync)**:
   - Merge `feature/resqmap-competition-final` into `main` / deploy to Vercel (`https://lombamenang.vercel.app/`), populate production `.env` secrets (`DATABASE_URL`, `DIRECT_URL`, `RESQMAP_SESSION_SECRET`, `MCP_SERVICE_SECRET`, `MODERATION_REVIEWER_KEY`, `MODERATION_ADMIN_KEY`, `GEMINI_API_KEY`, optional `UPSTASH_REDIS_*` & `OBJECT_STORAGE_*`), and run `npx prisma migrate deploy`.
   - Seed realistic competition demo event (`npx tsx scripts/seed-simulation-demo.ts`, strictly tagged `[SIMULASI]`) if demoing live Flores NTT reconciliation on stage.
3. **Final Competition Deliverable Production (Before 31 December 2026)**:
   - Record **1. Demo Video** (using desktop + mobile browser walkthrough in `docs/COMPETITION_DEMO_SCRIPT.md`).
   - Assemble **2. Pitch Deck** citing GitHub repository `https://github.com/syauqiazka/lomba_menang`, live URL `https://lombamenang.vercel.app/`, Evidence-Based Aid Reconciliation architecture, and actual test metrics.
   - Verify **3. Software System** tag/branch is clean and up to date on GitHub.
