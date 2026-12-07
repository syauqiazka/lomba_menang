# PRODUCT SCOPE — ResQMap (Consolidated Scope & Scope Resolution)

**Status:** Finalized & Approved Baseline  
**Date:** 7 December 2026  
**Branch:** `feature/resqmap-competition-final`

---

## 1. Mission Statement

> **"Bukan hanya mengetahui di mana bencana terjadi, tetapi memahami apa yang dibutuhkan, bantuan apa yang benar-benar diterima, dan kebutuhan apa yang masih belum terpenuhi."**

**ResQMap** (*Transparency of Disaster Needs and Confirmed Assistance*) is a public-interest disaster intelligence, needs tracking, and confirmed-assistance reconciliation **responsive web platform** serving **Desktop** and **Mobile Web** experiences across Indonesia from a **single Next.js codebase, backend API layer, and Neon PostgreSQL database** (zero mandatory app installation).

---

## 2. Historical Scope Conflict Resolution (*Bismillah Menang* → *ResQMap*)

Earlier repository history (*Bismillah Menang*) included external fundraising platform links, donation campaign submissions, and platform sync models (`ExternalFundraisingPlatform`, `FundraisingCampaignApplication`, `FundraisingCampaign`, `/bantuan/donasi`, `/api/donations/*`).

Inspection of the current repository and database migrations confirms the product scope has been decisively unified:

| Dimension | Legacy Scope (Removed) | Current ResQMap Scope (Active) |
|---|---|---|
| Fundraising / Monetary Collection | External platform campaign aggregation | **0% Fundraising — Strictly Prohibited** |
| Financial / Payment Data | Campaign wallet & bank references | **None** (zero payment gateways, zero personal bank accounts) |
| Primary Assistance Model | Donation campaign applications | **Structured `AidNeed` + `AidDelivery` (`PLEDGED` / `IN_TRANSIT` / `CONFIRMED_RECEIVED`) + `AidEvidence` + `AidVerificationRecord`** |
| Gap Reconciliation | Not present | **Deterministic Evidence-Based Aid Reconciliation Engine** (`src/lib/aid-reconciliation.ts`) |
| External Aid Action (`/bantu` & Mobile Profile) | Crowdfunding platform cards | **Verified Official Channels Only**: BNPB (`117`), Basarnas (`115`), PMI, Baznas, Kemensos, BMKG |
| Community Submissions (`/community`) | Unstructured feedback | **Non-Fundraising Pre-Moderated Field Reports** (QRIS / transfer / donation solicitation automatically flagged to restricted queue & blocked; UU PDP No. 27/2022 privacy enforcement) |

Prisma migration `prisma/migrations/20261202170000_resqmap_needs_aid_and_remove_fundraising` cleanly executed this transition at the database level.

---

## 3. Core Functional Scope

### A. Adaptive Web Platform (`src/` — Desktop & Mobile Web)
1. **Beranda (`/`)**: BMKG InaTEWS situation summary, national impact statistics (`Stat` + `Source`), quick multi-province explorer, mobile 2x2 quick-action dock, priority case studies, methodology & AI intro.
2. **National Disaster Map (`/peta`)**: MapLibre GL JS 6.20.0 vector map using BIG `BATAS_KABKOTA_AR` boundaries (38 provinces + 514 regencies/cities lazy-loaded per province), multi-source telemetry overlays (BMKG, BNPB, PVMBG MAGMA, NASA FIRMS, USGS, GDACS, RainViewer), separate Community Reports layer, and Aid Needs & Confirmed Assistance layer, with responsive **Mobile Bottom Sheets** (`RegionPanel`, `IncidentPanel`) and full no-WebGL text table fallback.
3. **Disaster Events & Profiles (`/kejadian`, `/kejadian/[id]`)**: Event profiles linking impacts, verified needs, confirmed assistance, remaining need gap (`MobileReconciliationCards` on phones, full table on desktop), and chronological audit timeline.
4. **Needs & Confirmed Aid Reconciliation (`/kebutuhan`)**: Deterministic reconciliation matrix separating `PLEDGED`/`IN_TRANSIT` from `CONFIRMED_RECEIVED` + `VERIFIED` records, with metric unit canonicalization (`ml`→`liter`, `gram`/`ton`→`kg`) and honest `"Belum cukup data"` states.
5. **Human Verification Portal (`/verifikasi`)**: Role-gated (`MODERATOR`/`ADMIN`) inline raster evidence preview (`?preview=1`), evidence download, Approve / Request Revision / Reject actions with mandatory reasons, anti-self-approval (`SELF_APPROVAL_FORBIDDEN`), touch-friendly mobile controls, and immutable `AidVerificationRecord` audit trail.
6. **Multi-Disaster Trends (`/tren`)**, **Case Studies (`/kasus`, `/kasus/ntt-2026`, `/kasus/aceh-2026`)**, **Methodology (`/metodologi`)**, **Source Registry (`/sumber`)**, **Official Aid Channels (`/bantu`)**, **Community Reporting (`/community`, `/community/create`, `/community/moderation`)**, **Read-Only AI Analyst (`/asisten`)**, and **Optional Safe Public PWA** (`manifest.ts`, `public/sw.js`).

### B. Frozen Native Mobile Prototype (`mobile/` — Preserved, Not Expanded)
- An earlier Expo SDK 52 / React Native prototype in `mobile/` is preserved intact without deletion or further expansion (`docs/ARCHITECTURE_REALIGNMENT.md`), while all active competition engineering focuses on the adaptive Desktop + Mobile Web experience.

### C. Strict Simulation & Uncertainty Policy
- Every demo/simulation record carries `isSimulation: true` and `[SIMULASI]` labeling, excluded by default from factual public totals.
- Regions without reports are never labeled `"Aman"`; the platform explicitly states `"Belum ada data yang tersedia"` or `"Belum cukup data"`.
- Geological case studies (e.g. Flores NTT August 2026 earthquake) are categorized strictly as `GEOLOGICAL` and never conflated with `ENVIRONMENTAL` disasters (floods, landslides, coastal erosion, tidal floods, extreme weather, land subsidence).
