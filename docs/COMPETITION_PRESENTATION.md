# RESQMAP — COMPETITION PRESENTATION DECK (10-Slide Blueprint)

## Slide 1 — Problem Statement: The Disaster Aid Blind Spot
- Every major disaster in Indonesia triggers rapid headlines, pledges, and scattered spreadsheets across BNPB, BPBD, PMI, and community channels.
- Citizens and responders often hear that **"10,000 packages were pledged"** without knowing **what actually reached affected communities** or **what urgent gap remains**.
- Core message: *"Bukan hanya mengetahui di mana bencana terjadi, tetapi memahami apa yang dibutuhkan, bantuan apa yang benar-benar diterima, dan kebutuhan apa yang masih belum terpenuhi."*

## Slide 2 — Solution Overview: ResQMap Ecosystem
- Integrated **Web Application** + **Native Android/iOS App** powered by **one shared backend & Neon PostgreSQL database**.
- 0% fundraising / 0% payment links — purely **evidence-led transparency** and **official channel routing**.

## Slide 3 — Core Innovation: Evidence-Based Aid Reconciliation Engine
- Deterministic formula: `Remaining Need = Verified Valid Needs - Verified Confirmed Received Deliveries`.
- Strictly separates `PLEDGED` and `IN_TRANSIT` from `CONFIRMED_RECEIVED`.
- Deterministic SI metric conversion (`ml`→`liter`, `gram`/`ton`→`kg`) while refusing unsafe unit guesses (`paket` vs `kg`).
- Honest disclosure (`"Belum cukup data"`) whenever evidence is incomplete or unverified.

## Slide 4 — System Architecture
- Next.js 16 (`cacheComponents: true`), React 19, Prisma 6, Neon PostgreSQL (`sin1`).
- Native Expo React Native + Expo Router mobile app with SecureStore auth & NetInfo offline queue.
- Security Proxy + Distributed Rate Limiting + Private EXIF-stripped Evidence Storage.

## Slide 5 — Web Application Demonstration
- `/` National Situation Hero (BMKG InaTEWS) + `CustomSelect` Quick Explorer.
- `/peta` MapLibre 38 Provinces & 514 Kab/Kota (BIG `BATAS_KABKOTA_AR` lazy-loaded) + Multi-Hazard Overlays.
- `/kejadian/[id]` Event Profile, Impacts, Needs Gap, Chronological Audit Timeline.

## Slide 6 — Native Mobile Application Demonstration
- Bottom-tab UX (`Beranda`, `Peta`, `Laporan`, `Aktivitas`, `Profil`) tailored for field volunteers.
- Works in low-signal disaster zones: cached snapshots (labeled with WIB sync time), local drafts, and idempotent offline sync (`X-Idempotency-Key`) preventing duplicate entries on reconnect.

## Slide 7 — AI Disaster Analyst & Zero-Trust MCP
- Powered by Google ADK (`gemini-2.5-flash`) + 2 Read-Only MCP Servers (`/api/mcp/disaster-data`, `/api/mcp/geo-maps`) authenticated via 90-second HMAC-SHA256 Bearer tokens.
- Read-only guarantee: AI can cite sources and explain reconciliation gaps, but **cannot** write data or approve verification.

## Slide 8 — Security, Privacy & Anti-Hoax Governance
- UU PDP No. 27/2022 compliance: automatic PII/phone/QRIS detection, EXIF/GPS metadata removal, IDOR-protected evidence endpoints.
- Server-side RBAC + **Anti-Self-Approval** (`SELF_APPROVAL_FORBIDDEN`) + append-only `AidVerificationRecord` audit trail.

## Slide 9 — Data Methodology & Integrity Taxonomy
- Explicit 7-state model separating freshness (`LIVE`, `SNAPSHOT`, `STALE`, `UNAVAILABLE`) from verification (`UNVERIFIED`, `VERIFIED`, `REJECTED`).
- Strict isolation of `[SIMULASI]` demo datasets (`isSimulation = true`).
- Case study distinction: Flores NTT August 2026 Earthquake classified accurately as `GEOLOGICAL`, distinct from `ENVIRONMENTAL` flood/landslide/subsidence trends.

## Slide 10 — Impact & Roadmap
- Ready for BPBD, humanitarian poskos, journalists, and citizens during emergency response.
- Roadmap: BPBD regional SSO onboarding, SATUSEHAT/BNPB automated feed adapters, and offline vector tile packs for extreme blackout zones.
