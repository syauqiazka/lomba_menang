# Transparansi Bantuan Bencana Indonesia

Platform transparansi informasi kebencanaan dan distribusi bantuan di Indonesia (**non-komersial**, **tanpa pengumpulan donasi**, dan berbasis **evidence-first**). Memadukan telemetri bencana resmi mendekati waktu nyata, analitik tren multi-bencana 2 tahun, arsitektur keamanan *Shift-Left* & Zero-Trust, serta asisten tanya jawab berbasis **Google Agent Development Kit (ADK)** dan dua **Model Context Protocol (MCP) Server**.

---

## Fitur Utama

- **`/` — Beranda**: Ringkasan situasi gempa terkini (BMKG InaTEWS), statistik dampak nasional, studi kasus prioritas, serta indeks modul platform.
- **`/peta` — Peta Nasional Interaktif**: Peta MapLibre 38 provinsi & 514 kab/kota dengan feed resmi multi-sumber (**BMKG TEWS/InaTEWS & Nowcast CAP 1.2, BNPB Geoportal, PVMBG MAGMA, SITABA PU, NASA FIRMS, USGS, GDACS, RainViewer**), filter provinsi/status/kepercayaan/tanggal, clustering, overlay radar & inaRISK, serta ekspor CSV aman.
- **`/tren` — Analisis Tren Multi-Bencana**: Agregasi tren harian 7/30/90/365 hari, grafik perbandingan terhadap periode tahun lalu, rapor tren 4 minggu untuk 38 provinsi, dan ekspor CSV.
- **`/asisten` — Asisten Analis Bencana AI**: Tanya jawab interaktif multi-giliran dalam Bahasa Indonesia menggunakan **Google ADK (`gemini-2.5-flash`)** yang mengambil data langsung dari 2 server MCP baca-saja terotorisasi.
- **`/kasus`, `/metodologi`, `/sumber`, `/bantu`**: Studi kasus terdampak (Aceh & Flores NTT 2026), standar bukti & keamanan, registri sumber terverifikasi, serta kanal bantuan darurat resmi 24 jam.

---

## Arsitektur Sistem & Zero-Trust MCP

```text
Pengguna (/asisten, /peta, /tren)
   │
   ▼
Next.js 16 Security Proxy (src/proxy.ts)
   ├─ Rate-limit berlapis, deteksi probe XSS/SQLi/scanner, validasi metode HTTP
   ├─ Filter Prompt-Injection (/api/agent) & validasi skema Zod
   └─ Header CSP ketat, HSTS, X-Frame-Options: DENY
   │
   ▼
ADK LlmAgent (src/lib/adk-disaster-agent.ts · gemini-2.5-flash)
   │  └─ Menerbitkan Bearer Token HMAC-SHA256 berumur pendek (90 detik) per scope
   ├──▶ MCP Server 1: /api/mcp/disaster-data (scope: mcp:disaster-data)
   │      └─ get_disaster_incidents, get_disaster_trends, get_region_detail, list_official_sources
   └──▶ MCP Server 2: /api/mcp/geo-maps (scope: mcp:geo-maps)
          └─ search_indonesia_regions, get_inarisk_hazard_info, find_nearby_incidents
   │
   ▼
Data Layer Terproteksi SSRF + Cache SWR + PostgreSQL/Prisma + Local Snapshot Fallback
```

## Keamanan *Shift-Left*

- **Model Ancaman**: [docs/SECURITY_THREAT_MODEL.md](docs/SECURITY_THREAT_MODEL.md) (STRIDE).
- **SSRF & Sanitasi Output**: Allowlist host resmi (`assertSafeUpstreamUrl`), sanitasi formula CSV (`sanitizeCsvCell`), dan perender Markdown aman tanpa `dangerouslySetInnerHTML`.
- **Pemeriksaan Otomatis**: `npm run security:check` (`scripts/security-check.mjs`) dan pipeline GitHub Actions (`.github/workflows/security.yml`).

---

## Variabel Lingkungan

Salin `.env.example` menjadi `.env` lalu sesuaikan nilainya:

- `DATABASE_URL` & `DIRECT_URL`: Koneksi PostgreSQL/Neon (platform tetap berjalan dengan fallback snapshot lokal bila basis data tidak tersedia).
- `MAP_STYLE_URL`: Gaya peta MapLibre (default `https://tiles.openfreemap.org/styles/positron`).
- `GEMINI_API_KEY`: API key gratis dari Google AI Studio (`https://aistudio.google.com`) untuk fitur `/asisten`.
- `MCP_SERVICE_SECRET`: String acak minimal 32 karakter; **wajib diisi di environment produksi/Vercel** agar `/api/agent` dan `/api/mcp/*` berbagi secret verifikasi HMAC-SHA256 yang sama di seluruh instance serverless.

---

## Menjalankan & Memverifikasi Proyek

```bash
npm install
npm run dev
```

Rangkaian verifikasi kualitas & keamanan:

```bash
npm run security:check
npm test
npm run typecheck
npm run lint
npm run build
```

---

## Setup Dataset

Project ini sudah menyertakan GeoJSON Indonesia siap pakai di `public/geo/` (`provinces.geojson` 38 provinsi, `regencies.geojson`, dan `regencies/<code>.geojson` per provinsi).

Dataset mentah batas administrasi BIG (~3.99 GB penuh) di-host di Hugging Face (`syauqisadsaa/lomba`) dan tidak ikut di-commit ke GitHub.

### 1. Buat Virtual Environment & Install Dependensi Python

Membutuhkan Python 3.10+ dan Node.js 20+:

```bash
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
```

### 2. Download Dataset dari Hugging Face

Jalankan script otomatis sesuai kebutuhan storage:

```bash
# Mode default (ringan ~0.8 MB: hanya atribut, metadata & script)
python setup_data.py

# Mode consolidated (~2.0 GB: atribut + regency-city-geometries-514.json tanpa batch duplikat)
python setup_data.py --mode consolidated

# Mode full (~4.0 GB: seluruh file termasuk batch mentah & recovered)
python setup_data.py --mode full
```

Atau secara manual menggunakan Hugging Face CLI:

```bash
huggingface-cli download syauqisadsaa/lomba --repo-type dataset --local-dir ./data/raw
```

> Catatan: Folder `data/raw/big-administrative-boundaries/` sudah ditambahkan ke `.gitignore` agar file dataset besar tidak ikut ter-commit ke Git.

### 3. Install Dependensi Node.js & Verifikasi

```bash
npm install
npm test
npm run typecheck
python check_provinces.py
```

Untuk menjalankan development server:

```bash
npm run dev
```
