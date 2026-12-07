# TEST REPORT — ResQMap Web & Mobile Ecosystem

**Execution Date:** 7 December 2026  
**Branch:** `feature/resqmap-competition-final`  
**Node.js:** `v22.14.0` · **npm:** `10.9.2`

---

## 1. Web & Shared Backend Verification (Executed & Passed)

| Check | Command | Outcome | Observed Evidence |
|---|---|---|---|
| Security Static Guard | `npm run security:check` | **PASS (exit 0)** | `0` forbidden sinks (`dangerouslySetInnerHTML`, `innerHTML`, `eval`, `child_process`), `0` hardcoded credentials, CSP & `src/proxy.ts` active |
| TypeScript Strict Check | `npm run typecheck` | **PASS (exit 0)** | `tsc --noEmit` across Web + shared APIs/tests, `0` errors |
| ESLint Check | `npm run lint` | **PASS (exit 0)** | `eslint` across `src/`, `0` errors, `0` warnings |
| Unit, Integration & E2E Suite | `npm test` (`vitest run`) | **PASS (13/13 files, 103/103 tests)** | Ran in `12.62s` covering aid reconciliation + SI metric scale conversions, unit guards, Bearer + cookie auth, OTP reset/verify, idempotency, community safety & moderation, GeoJSON bounds, BMKG telemetry, ADK + read-only MCP, privacy hardening, and 11-step E2E flow |
| Production Next.js Build | `npm run build` (`prisma generate && next build`) | **PASS (exit 0)** | Compiled in `14.7s`, TypeScript in `15.3s`, generated `51/51` routes with `cacheComponents: true` and `partialPrefetching: true` |

### Web Vitest Suite Breakdown (13 Files · 103 Tests)
- `tests/geo-validation.test.ts` — 27 tests passed
- `tests/import-validation.test.ts` — 24 tests passed
- `tests/bmkg-realtime.test.ts` — 8 tests passed
- `tests/security.test.ts` — 8 tests passed
- `tests/local-db-fallback.test.ts` — 6 tests passed
- `tests/scalability-auth-redis.test.ts` — 6 tests passed
- `tests/adk-mcp.test.ts` — 5 tests passed
- `tests/auth-session.test.ts` — 4 tests passed
- `tests/mobile-backend-and-reconciliation.test.ts` — 4 tests passed
- `tests/privacy-and-security-hardening.test.ts` — 4 tests passed
- `tests/community-safety.test.ts` — 3 tests passed
- `tests/community-workflows.test.ts` — 2 tests passed
- `tests/resqmap-aid-e2e.test.ts` — 2 tests passed (`10.54s`)

---

## 2. Native Mobile Verification (`mobile/`) (Executed & Passed)

| Check | Command | Outcome | Observed Evidence |
|---|---|---|---|
| TypeScript Strict Check | `cd mobile && npm run typecheck` | **PASS (exit 0)** | `tsc --noEmit` across Expo Router screens & offline/API libs, `0` errors |
| Mobile Unit & Offline Sync Tests | `cd mobile && npm test` | **PASS (2/2 files, 6/6 tests)** | `tests/api-client.test.ts` (3 tests: mobile Bearer login, `Authorization` + `X-Idempotency-Key` headers, error mapping) & `tests/offline-sync.test.ts` (3 tests: snapshot timestamp protection, offline draft/queue dedup, SecureStore isolation) |
| Expo Manifest & Asset Validation | `cd mobile && npx expo config --type public` | **PASS (exit 0)** | Validated Expo SDK `52.0.0`, Android `id.resqmap.app`, iOS `id.resqmap.app`, plugins `expo-router`, `expo-secure-store`, `expo-image-picker`, and PNG icon/splash assets |

---

## 3. Live Production Deployment Check (`https://lombamenang.vercel.app/`)

Probed on 7 December 2026:
- `/`: `HTTP 200` (179,697 B)
- `/peta`: `HTTP 200` (136,438 B)
- `/kejadian`: `HTTP 200` (55,843 B)
- `/kebutuhan`: `HTTP 200` (56,073 B)
- `/verifikasi`: `HTTP 200` (28,337 B)
- `/asisten`: `HTTP 200` (34,763 B)
- `/api/events?limit=5`: `HTTP 200` (2,344 B)

*(Note: Production Vercel reflects the latest pushed `main` baseline prior to merging branch `feature/resqmap-competition-final`.)*

---

## 4. Honest Unexecuted / Skipped Items & Reasons

| Item | Status | Reason |
|---|---|---|
| Local Android APK / AAB compilation (`./gradlew assembleRelease` / `eas build`) | **NOT EXECUTED ON THIS HOST** | Local workstation lacks `java`, `adb`, `ANDROID_HOME`, and global `eas` CLI; build profiles are ready in `mobile/eas.json` for cloud `eas build --platform android --profile preview` |
| Physical Android device / emulator smoke run | **NOT EXECUTED ON THIS HOST** | No Android emulator or USB `adb` device attached on this workstation |
