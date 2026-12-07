# ResQMap — Transparency of Disaster Needs and Confirmed Assistance

Platform informasi kebencanaan berbasis peta untuk Indonesia yang menghubungkan **lokasi kejadian**, **dampak wilayah**, **kebutuhan masyarakat terdampak**, **bantuan yang benar-benar terkonfirmasi diterima**, **rekonsiliasi selisih kebutuhan**, dan **riwayat verifikasi resmi** — dengan prinsip **evidence-first**, **non-komersial**, dan **0% penggalangan dana / donasi**.

---

## Fitur Utama (One Responsive Web Application — Desktop & Mobile Web)

### Web Application (`src/`) — Pengalaman Desktop & Mobile Browser dalam Satu URL
- **`/` — Beranda ResQMap**: Ringkasan situasi gempa BMKG InaTEWS terkini, statistik dampak nasional, *Quick Explorer* dengan `<CustomSelect />`, *Mobile 2x2 Quick-Action Dock*, studi kasus prioritas, serta akses cepat peta dan pelacakan kebutuhan.
- **`/peta` — Disaster Intelligence Map**: Peta interaktif MapLibre GL JS 6.20.0 (38 provinsi & 514 kab/kota *lazy-loaded* dari BIG `BATAS_KABKOTA_AR`) dengan feed **BMKG InaTEWS & CAP Nowcast, PVMBG MAGMA, BNPB Geoportal & inaRISK, SITABA PU, NASA FIRMS, USGS, GDACS, RainViewer**, lapisan **Laporan Komunitas**, lapisan **Kebutuhan & Bantuan Terkonfirmasi**, serta **Mobile Bottom Sheet** otomatis di layar ponsel.
- **`/kejadian` & `/kejadian/[id]` — Detail Kejadian, Dampak, Selisih Kebutuhan & Timeline**: Menghubungkan kejadian resmi, statistik dampak (`Stat` + `Source`), rekonsiliasi kebutuhan vs bantuan terkonfirmasi diterima (`Belum cukup data` jika tidak memadai) dalam tampilan tabel desktop maupun kartu mobile adaptif, serta timeline kronologis terverifikasi.
- **`/kebutuhan` — Sistem Pencatatan Kebutuhan & Bantuan Terkonfirmasi**: Matriks rekonsiliasi deterministik (`Remaining Need = Valid Verified Needs − Confirmed Received Verified Deliveries`, konversi skala SI `ml`/`liter`, `gram`/`kg`/`ton`) dengan kartu ringkas di mobile, tabel lengkap di desktop, dan unggah bukti bebas EXIF.
- **`/verifikasi` — Portal Verifikator & Audit Trail**: Antrean verifikasi berbasis peran server-side (`MODERATOR` / `ADMIN`), **pratinjau foto bukti inline yang aman (`?preview=1`)**, pelarangan verifikasi diri sendiri (*anti-self-approval*), kontrol sentuh mobile, serta catatan audit permanen `AidVerificationRecord`.
- **`/tren` — Analisis Tren Multi-Bencana**: Agregasi tren harian 7/30/90/365 hari, perbandingan tahun lalu, rapor tren 38 provinsi, dan ekspor CSV terproteksi anti-formula-injection.
- **`/community` & `/community/moderation` — Laporan Masyarakat & Trust & Safety**: Laporan lapangan non-donasi yang dimoderasi manusia dengan penyensoran otomatis privasi korban (UU PDP No. 27/2022).
- **`/asisten` — Asisten Analis Bencana AI (Read-Only)**: Didukung **Google ADK (`gemini-2.5-flash`)** yang mengambil fakta baca-saja melalui dua **MCP Server Zero-Trust** (`/api/mcp/disaster-data` termasuk `get_aid_reconciliation` dan `/api/mcp/geo-maps`).
- **`/kasus`, `/metodologi`, `/sumber`, `/bantu`**: Studi kasus prioritas (Flores NTT 2026 & Aceh-Sumatera), taksonomi status 7 tingkat (`LIVE`, `SNAPSHOT`, `STALE`, `UNAVAILABLE`, `UNVERIFIED`, `VERIFIED`, `REJECTED`), registri sumber resmi, serta saluran darurat resmi pemerintah (BNPB 117, Basarnas 115, PMI, Baznas, Kemensos).
- **Mobile Browser Navigation & Optional Safe PWA**: Navigasi bawah 5 tab (`MobileBottomNav`, `lg:hidden`, safe-area aware) dan dukungan PWA opsional publik-saja (`manifest.ts`, `public/sw.js`) — seluruh fitur berjalan langsung di browser ponsel tanpa instalasi wajib.

### Catatan Arsitektur Native Prototype (`mobile/` — Preserved / Frozen)
- Folder `mobile/` menyimpan prototipe awal Expo SDK 52 / React Native dari iterasi sebelumnya dan dipertahankan utuh secara arsip (*frozen*, tidak diperluas) karena keputusan arsitektur kompetisi memfokuskan ResQMap sebagai **satu aplikasi web responsif** di URL tunggal. Lihat [`docs/ARCHITECTURE_REALIGNMENT.md`](docs/ARCHITECTURE_REALIGNMENT.md) dan [`docs/MOBILE_WEB_AND_PWA.md`](docs/MOBILE_WEB_AND_PWA.md).

---

## Batasan Produk (Non-Negotiable Scope)

ResQMap **bukan** platform donasi, *crowdfunding*, *marketplace* bantuan, ataupun media sosial umum. Tidak ada pengumpulan uang, akun bank pribadi, gerbang pembayaran, ataupun direktori kampanye penggalangan dana di dalam platform.

---

## Arsitektur Sistem & Keamanan

```text
Pengguna (/peta, /kejadian, /kebutuhan, /verifikasi, /asisten)
   │
   ▼
Next.js 16 Security Proxy (src/proxy.ts)
   ├─ Rate limit terdistribusi (Upstash Redis REST / memory fallback)
   ├─ Validasi metode HTTP, proteksi Origin-vs-Host CSRF, deteksi scanner XSS/SQLi
   └─ Header CSP ketat tanpa unsafe-eval, HSTS, X-Frame-Options: DENY
   │
   ├─▶ Domain Core ResQMap (/api/events/*, /api/aid/*)
   │     ├─ Prisma + Neon PostgreSQL (DisasterEvent, EventImpact, AidNeed, AidDelivery, AidEvidence, AidVerificationRecord)
   │     ├─ Penghapusan otomatis metadata EXIF/GPS + Object Storage terabstraksi (R2/S3, Vercel Blob, Neon BYTEA)
   │     └─ Autentikasi Sesi HMAC-SHA256 + Password scrypt + OTP Verifikasi/Reset Email
   │
   └─▶ ADK LlmAgent (src/lib/adk-disaster-agent.ts · gemini-2.5-flash)
         ├─ Bearer Token HMAC-SHA256 90 detik per scope
         ├─▶ MCP Server 1: /api/mcp/disaster-data (incidents, trends, get_aid_reconciliation, sources)
         └─▶ MCP Server 2: /api/mcp/geo-maps (regions, inaRISK hazards, nearby incidents)
```

---

## Variabel Lingkungan

Salin `.env.example` menjadi `.env`:
- `DATABASE_URL` & `DIRECT_URL`: Koneksi pooler & direct Neon PostgreSQL.
- `RESQMAP_SESSION_SECRET` (atau `DONATION_SESSION_SECRET`) & `MCP_SERVICE_SECRET`: Secret >= 32 karakter untuk HMAC-SHA256 sesi dan otorisasi antar-layanan.
- `MODERATION_REVIEWER_KEY` & `MODERATION_ADMIN_KEY`: Kunci akses staf Verifikator & Administrator.
- `GEMINI_API_KEY`: Opsional untuk `/asisten` (fitur inti platform tetap berjalan tanpa key ini).
- `RESEND_API_KEY` & `EMAIL_FROM`: Opsional untuk pengiriman OTP verifikasi/reset email nyata.
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN`: Opsional untuk rate limiting lintas instance Vercel.
- `OBJECT_STORAGE_*` atau `BLOB_READ_WRITE_TOKEN`: Opsional untuk object storage bukti lapangan privat.

---

## Menjalankan & Verifikasi Kualitas

```bash
# Web App
npm install
npx prisma migrate deploy
npx tsx scripts/seed-simulation-demo.ts   # Opsional: isi data [SIMULASI] terpisah untuk demo Flores NTT
npm run security:check
npm run typecheck
npm run lint
npm test
npm run build
```
