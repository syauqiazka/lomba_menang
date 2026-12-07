# DEPLOYMENT GUIDE — ResQMap Ecosystem

## 1. Required Environment Variables (Web Backend)

Configure in Vercel Project Settings (or `.env` locally; never commit `.env`):

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | Neon PostgreSQL pooled connection string (`?pgbouncer=true`) |
| `DIRECT_URL` | Yes | Neon PostgreSQL direct connection string for `prisma migrate deploy` |
| `RESQMAP_SESSION_SECRET` | Yes | >= 32-char HMAC-SHA256 secret for web cookies & mobile Bearer tokens |
| `MCP_SERVICE_SECRET` | Yes | >= 32-char secret for internal ADK -> MCP Bearer tokens |
| `MODERATION_REVIEWER_KEY` | Yes | Verifier/Moderator access key (`/verifikasi`, `/community/moderation`) |
| `MODERATION_ADMIN_KEY` | Yes | Administrator access key |
| `GEMINI_API_KEY` | Optional | Enables Gemini 2.5 Flash reasoning in `/asisten` (fallback works without it) |
| `RESEND_API_KEY` & `EMAIL_FROM` | Optional | Real OTP email delivery via Resend |
| `UPSTASH_REDIS_REST_URL` & `_TOKEN` | Optional | Distributed serverless rate limiting across Vercel instances |
| `BLOB_READ_WRITE_TOKEN` or `OBJECT_STORAGE_*` | Optional | External binary storage (otherwise stored in Neon `PrivateFileBlob`) |

---

## 2. Database & Web Deployment (Vercel + Neon)

1. Run non-destructive production migrations:
   ```bash
   npx prisma migrate deploy
   ```
2. Optional demo seed (isolated with `isSimulation: true` and `[SIMULASI]` labels):
   ```bash
   npx tsx scripts/seed-simulation-demo.ts
   ```
3. Build & verify locally before deploying:
   ```bash
   npm run security:check
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
4. Deploy to Vercel (`vercel.json` pins region `sin1` Singapore for low latency to Indonesia & Neon/BMKG feeds, with extended `maxDuration` for `/api/agent`, `/api/map/incidents`, `/api/trends`).

---

## 3. Native Mobile Release Deployment (Expo EAS)

1. Verify `mobile/app.json` (`extra.apiBaseUrl`) points to `https://lombamenang.vercel.app`.
2. Build Android competition APK & Play Store AAB:
   ```bash
   cd mobile
   eas build --platform android --profile preview
   eas build --platform android --profile production
   ```
3. Verify APK installation on physical Android device (`Beranda` -> `Peta` -> `Laporan` -> Airplane mode offline queue -> Reconnect auto-sync -> `Aktivitas`).
