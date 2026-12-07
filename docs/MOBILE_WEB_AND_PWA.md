# MOBILE WEB EXPERIENCE & SAFE PWA — ResQMap

**Date:** 7 December 2026  
**Branch:** `feature/resqmap-competition-final`  
**Product URL:** `https://lombamenang.vercel.app/`

---

## 1. Architecture & Competition Compliance Decision

- **One Platform, Two Adaptive Experiences, Zero Mandatory Installation**:
  - ResQMap delivers both its **Desktop Experience** and a dedicated **Mobile Web Experience** from the single Next.js 16 codebase (`src/`), database (`prisma/schema.prisma`), authentication (`src/lib/session-auth.ts`), and API layer (`src/app/api/*`).
  - Users opening any ResQMap URL (`/`, `/peta`, `/kebutuhan`, `/kejadian`, `/kejadian/[id]`, `/community`, `/verifikasi`, `/kasus/[slug]`, `/metodologi`, `/sumber`, `/bantu`) automatically receive an adaptive layout suited to their screen width—no separate app store download or duplicate mobile backend is required.
- **Native Wrapper Preservation (`mobile/`)**:
  - The existing Expo SDK 52 / React Native project in `mobile/` is **kept intact and preserved** without modification as an optional native wrapper in case competition rules explicitly mandate an Android APK/IPA bundle.

---

## 2. Responsive Breakpoints & Mobile Components

| Breakpoint | Layout & Navigation Behavior | Components |
|---|---|---|
| `< 768px` (Phone) | Bottom navigation active; 2x2 hero quick-action dock; map detail drawers become **Mobile Bottom Sheets** (`rounded-t-3xl`, `max-h-[82dvh]`, drag-handle, tap backdrop to close); dense reconciliation & impact HTML tables switch to **Mobile Cards**; verifier buttons stack with `min-h-[44px]` touch targets & progressive `<details>` audit disclosure. | `src/components/layout/MobileBottomNav.tsx`, `src/components/map/RegionPanel.tsx`, `src/components/map/IncidentPanel.tsx`, `src/components/aid/MobileReconciliationCards.tsx`, `src/components/events/EventDetailClient.tsx`, `src/components/aid/AidVerificationClient.tsx`, `src/app/page.tsx` |
| `768px – 1023px` (Tablet) | Bottom navigation remains active (`lg:hidden`) alongside tablet-friendly responsive grids; right-side drawer panels (`md:inset-y-0 md:right-0 md:max-w-md`) and full tables (`hidden md:block`) become active cleanly. | `MobileBottomNav.tsx`, `Footer.tsx` (`pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-8`) |
| `>= 1024px` (Desktop) | `MobileBottomNav` hidden (`lg:hidden`); full floating pill navbar, full desktop dashboard layout, full-height desktop map sidebars, and complete multi-column data tables preserved without change. | `src/components/layout/Navigation.tsx`, `src/components/layout/MainLayout.tsx` |

### Safe-Area & Ergonomics
- `src/app/layout.tsx` configures `viewportFit: "cover"`, `appleWebApp`, and high-res icons.
- `src/app/globals.css` provides `.pb-safe` (`env(safe-area-inset-bottom, 0px)`) and `.bottom-nav-spacer` so notched iOS/Android devices do not clip bottom navigation links or modals.
- `MobileBottomNav.tsx` uses 5 context-aware thumb-zone destinations (`Beranda`, `Peta`, `Kebutuhan`, `Laporan`, and dynamically `Verifikasi` for `MODERATOR`/`ADMIN`, `Akun` for `APPLICANT`, or `Masuk` for guests).

---

## 3. Optional, Strictly Safe PWA Support

- **Icons & Manifest**:
  - Generated square PNG assets in `public/icons/`: `icon-192.png` (`192×192`), `icon-512.png` (`512×512`), `icon-maskable-512.png` (`512×512` maskable with safe-zone padding).
  - `src/app/manifest.ts` serves `/manifest.webmanifest` with `display: "standalone"`, `start_url: "/"`, `theme_color: "#0f3548"`, and 3 shortcuts (`/peta`, `/kebutuhan`, `/community`).
- **Strictly Public-Only Service Worker (`public/sw.js`)**:
  - Registered automatically in `src/components/pwa/PwaManager.tsx` (with non-blocking optional `"Pasang di Layar Utama"` pill and honest offline banner).
  - **Hard Security Bypasses** (never cached, always network):
    - Any non-`GET` request (`POST`, `PUT`, `PATCH`, `DELETE`)
    - Cross-origin requests or requests carrying an `Authorization` header
    - All sensitive/auth/evidence/moderation paths: `/api/auth`, `/api/aid/verify`, `/api/aid/evidence`, `/api/community/evidence`, `/api/community/moderation`, `/api/agent`, `/api/mcp`, `/verifikasi`, `/akun`, `/login`, `/register`, `/community/moderation`
    - Any URL containing `?scope=mine`
  - **Caching Policy**:
    - Cache-first only for immutable `/_next/static/*`, `/icons/*`, `/images/*`, `/favicon.ico`, `/geo/provinces.geojson`.
    - Network-first with cache fallback for public navigations (`/`, `/peta`, `/kejadian`, `/kebutuhan`, `/community`, `/metodologi`, `/sumber`, `/bantu`, `/kasus`, `/tren`, `/asisten`) and an honest Indonesian offline HTML screen if disconnected and uncached.
  - Configured with `Cache-Control: no-cache, no-store, must-revalidate` and `Service-Worker-Allowed: /` in `next.config.ts`.

---

## 4. Verified 7-Viewport Browser & PWA Matrix

Executed against local Next.js 16 production server (`http://localhost:3099`) via Chromium 1248 (`playwright-core` headless) across 6 core routes (`/`, `/peta`, `/kebutuhan`, `/kejadian`, `/community`, `/verifikasi`) = **42 route-viewport checks**:

| Viewport | Overflow (`scrollWidth > innerWidth`) | `MobileBottomNav` Visibility | Outcome |
|---|---|---|---|
| `360×800` | 0 / 6 routes | Visible (`true` on 6/6) | PASS |
| `375×812` | 0 / 6 routes | Visible (`true` on 6/6) | PASS |
| `390×844` | 0 / 6 routes | Visible (`true` on 6/6) | PASS |
| `412×915` | 0 / 6 routes | Visible (`true` on 6/6) | PASS |
| `768×1024` | 0 / 6 routes | Visible (`true` on 6/6) | PASS |
| `1280×800` | 0 / 6 routes | Hidden (`false` on 6/6) | PASS |
| `1440×900` | 0 / 6 routes | Hidden (`false` on 6/6) | PASS |

### Interactive & Visual Verification Summary
- **Hero Quick-Action Dock (`390×844`)**: 4 thumb-zone action links confirmed visible on `/`.
- **Map Bottom Sheet (`390×844` on `/peta`)**: Opened `<aside role="complementary">` anchored at bottom with `rounded-t-3xl` top corners and drag handle, and closed cleanly (`opened: true`, `roundedTop: true`, `anchoredBottom: true`, `closed: true`).
- **Needs Page (`390×844` on `/kebutuhan`)**: Desktop HTML table properly hidden (`tableHidden: true`); honest empty-data notice shown when no filtered data selected.
- **PWA Assets & Registration**: `/manifest.webmanifest` (1,232B), `/sw.js` (5,796B), and all 3 PNG icons returned HTTP 200; `navigator.serviceWorker.getRegistrations()` confirmed active registration at `http://localhost:3099/sw.js`.
- **Uncaught Page Errors**: `0`.
- **Screenshots Verified** (saved in conversation artifacts):
  - Desktop (`1440×900`): `desktop-home-1440x900.png`, `desktop-map-1440x900.png`
  - Mobile (`390×844`): `mobile-home-390x844.png`, `mobile-map-390x844.png`, `mobile-map-sheet-390x844.png`, `mobile-kebutuhan-390x844.png`
