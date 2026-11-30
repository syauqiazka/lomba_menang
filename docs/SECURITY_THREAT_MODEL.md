# Threat Model & Arsitektur Keamanan (Shift Left · Layered Protection · Zero Trust)

Dokumen ini mendefinisikan model ancaman (STRIDE), kontrol keamanan berlapis, dan batas kepercayaan (*Zero Trust boundaries*) pada platform **Transparansi Bantuan Bencana Indonesia** — termasuk fondasi keamanan untuk integrasi Google ADK + MCP Server (Tahap 2).

## 1. Shift Left Engineering (Security in Every Loop)
- **Plan**: Model ancaman dipetakan sejak tahap desain sebelum fitur baru (termasuk agent/MCP) masuk ke produksi.
- **Create**:
  - Validasi input ketat menggunakan skema `zod` pada setiap API route ([route.ts](src/app/api/map/incidents/route.ts), [route.ts](src/app/api/map/regions/%5Bcode%5D/route.ts), [route.ts](src/app/api/trends/route.ts)).
  - Penjaga SSRF (`assertSafeUpstreamUrl` di [security.ts](src/lib/security.ts)) memastikan seluruh `fetch()` server hanya memanggil domain resmi HTTPS yang terdaftar pada `ALLOWED_UPSTREAM_HOSTS`.
  - Penjaga CSV Formula Injection (`sanitizeCsvCell`) mencegah payload `=`, `+`, `-`, `@`, `\t`, `\r` dieksekusi di Excel/Sheets saat pengguna mengunduh ekspor CSV.
  - Rendering popup peta menggunakan DOM node API (`document.createElement` + `textContent`), tanpa `innerHTML` atau `dangerouslySetInnerHTML`.
- **Package & Verify**:
  - Skrip pemindai statis otomatis `npm run security:check` ([security-check.mjs](scripts/security-check.mjs)).
  - Suite unit test keamanan ([security.test.ts](tests/security.test.ts)).
  - Pipeline CI otomatis ([security.yml](.github/workflows/security.yml)) menjalankan `security:check`, `typecheck`, `lint`, `vitest`, dan `npm audit --audit-level=high`.
- **Monitor (Ops)**: Pelanggaran kebijakan dan lonjakan permintaan dicatat sebagai log JSON terstruktur (`security_signal`) tanpa menyertakan PII atau kredensial rahasia.

## 2. Pemetaan Ancaman STRIDE & Kontrol
| Kategori | Ancaman Spesifik | Mitigasi Implementasi |
|---|---|---|
| **Spoofing** | Pemalsuan pemanggilan antar-layanan internal (Next.js ↔ MCP / ADK) atau spoofing UI via iframe | Token HMAC-SHA256 bertanda tangan (`signServiceToken` / `verifyServiceToken` dengan `timingSafeEqual`), plus header `X-Frame-Options: DENY` & `frame-ancestors 'none'`. |
| **Tampering** | Injeksi formula di ekspor CSV, manipulasi parameter API, atau skrip eksternal berbahaya | `sanitizeCsvCell`, validasi `zod`, strict `Content-Security-Policy` di [next.config.ts](next.config.ts), serta `X-Content-Type-Options: nosniff`. |
| **Repudiation** | Penyelidikan insiden penyalahgunaan API/scraping tanpa jejak audit | Logging terstruktur `security_signal` di [proxy.ts](src/proxy.ts) untuk event `LOG`, `WARN`, dan `RESTRICT`. |
| **Information Disclosure** | Kebocoran `.env` (kredensial PostgreSQL, `GEMINI_API_KEY`), atau header server `X-Powered-By` | `poweredByHeader: false`, pemindai rahasia statis di `security-check.mjs`, dan pesan error generik HTTP 500 tanpa stack trace ke klien. |
| **Denial of Service** | Scraping massal pada `/api/trends` atau pemaksaan cache bypass `?refresh=1` berulang | Sliding-window rate limiter berlapis di [proxy.ts](src/proxy.ts) (kuota 6/menit untuk `refresh=1`, 30/menit untuk `/api/trends`, 60/menit untuk `/api/map/*`) + batas ukuran query (`1024` karakter) & respon bertingkat `ALLOW → LOG → WARN → RESTRICT (429)`. |
| **Elevation of Privilege** | SSRF via tautan RSS/CAP dinamis (mis. `http://169.254.169.254`), atau metode HTTP mutasi ke endpoint read-only | Penolakan non-GET/HEAD/OPTIONS (`405`), dan `assertSafeUpstreamUrl` menolak protokol non-HTTPS, kredensial URL, alamat IP/lokal, serta host di luar `ALLOWED_UPSTREAM_HOSTS`. |

## 3. Prinsip Zero Trust untuk Arsitektur Platform & Tahap 2 (Google ADK + MCP)
1. **Tidak Ada Akses Langsung ke Database/Internal**: Browser hanya berinteraksi dengan API Next.js; Neon PostgreSQL dan MCP Server tidak pernah diekspos ke publik.
2. **Least Privilege & Read-Only**: Endpoint analitik dan tool MCP hanya memiliki izin baca pada data bencana publik terverifikasi (nol mutasi SQL, nol kueri SQL bebas dari LLM).
3. **Verifikasi Eksplisit per Request**: Setiap panggilan API melewati pemeriksaan metode, panjang payload, deteksi probe (`<script`, `../`, `union select`), deteksi scanner, serta kuota per IP/rute. Komunikasi layanan internal diverifikasi menggunakan token HMAC dengan masa berlaku singkat (`ttlSec <= 300`).
