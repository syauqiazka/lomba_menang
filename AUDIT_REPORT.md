# AUDIT REPORT — ResQMap (Phase 0)

**Tanggal Audit:** 2 Desember 2026  
**Target Sistem:** ResQMap — *Transparency of Disaster Needs and Confirmed Assistance*  
**Stack Terverifikasi:** Next.js 16.4.6 (Turbopack), React 19.3.0, TypeScript 5, Prisma 6.19.3, Neon PostgreSQL, MapLibre GL JS 6.19.0, GSAP 3.15.1, `@google/adk 2.5.0`, `@modelcontextprotocol/sdk 1.32.2`, Vitest 1.6.1.

---

## 1. Inventaris Data & Database Aktual (Neon PostgreSQL)

Hasil pemeriksaan langsung terhadap baris tabel di Neon PostgreSQL:
- `Region`: **552** baris (38 provinsi + 514 kab/kota)
- `DisasterEvent`: **6** baris
- `EventImpact`: **132** baris
- `Source`: **14** baris
- `Stat`: **131** baris
- `UserAccount`: **0** baris
- `AuthToken`: **0** baris
- `PrivateFileBlob`: **0** baris
- `CommunityReport`: **0** baris
- `ExternalFundraisingPlatform`: **4** baris *(seed bawaan platform donasi — siap dihapus aman)*
- `FundraisingCampaignApplication`, `FundraisingCampaign`, `CampaignVerification`, `CampaignAuditEvent`, `FundraisingPlatformSyncLog`, `CampaignComplaint`, `PrivateEvidenceRecord`: **0** baris *(seluruhnya kosong; penghapusan tidak menghilangkan data bencana maupun data pengguna)*.

### Audit Aset Geospasial (`public/geo/`)
- `public/geo/provinces.geojson`: **848.1 KB** (dimuat nasional).
- `public/geo/regencies/<code>.geojson`: **290–550 KB** per provinsi (dimuat *lazy* saat provinsi dipilih).
- `public/geo/regencies.geojson`: **8.658,4 KB** (hanya referensi/aset statis — **tidak** dikirim utuh oleh klien peta saat runtime).

---

## 2. Daftar Masalah & Prioritas (P0 / P1 / P2)

### Prioritas P0 (Kritis — Identitas, Scope & Core Value Proposition)
1. **[P0-1] Identitas Produk Terpecah**: Codebase mencampuradukkan penamaan `Bismillah Menang`, `Transparansi Bantuan Bencana`, dan `NusantaraSiaga` pada layout, navigasi, footer, manifest, sitemap, dan prompt OTP.
   - **Perbaikan**: Menyatukan seluruh identitas produk, metadata SEO, navigasi, footer, dan antarmuka ke **ResQMap** dengan proposisi nilai tunggal: *Transparency of Disaster Needs and Confirmed Assistance*.
2. **[P0-2] Pelanggaran Batasan Produk (Subsistem Donasi & Kampanye Penggalangan Dana)**: Masih terdapat rute `/bantuan/donasi`, `/bantuan/ajukan-kampanye`, `/moderasi`, 12 API route `/api/donations/*` & `/api/moderation/*`, 8 model Prisma penggalangan dana (`ExternalFundraisingPlatform`, `FundraisingCampaignApplication`, `FundraisingCampaign`, dll.), adapter eksternal fundraising, dan dokumentasi `DONATION_*.md`.
   - **Perbaikan**: Menghapus seluruh subsistem fundraising dari UI, navigasi, API, Prisma schema, migrasi SQL aman, store, dan test. Mempertahankan `/bantu` khusus untuk direktori saluran resmi pemerintah/lembaga kemanusiaan (BNPB 117, Basarnas 115, PMI, Baznas, Kemensos, BMKG) dengan penegasan ResQMap tidak mengumpulkan donasi.
3. **[P0-3] Domain Inti Kebutuhan vs Bantuan Terkonfirmasi Belum Tersedia**: Belum ada model database `AidNeed`, `AidDelivery`, `AidEvidence`, `AidVerificationRecord`, serta mesin perhitungan selisih (*gap reconciliation*) yang memisahkan janji bantuan (`PLEDGED`) dengan bantuan terkonfirmasi diterima (`CONFIRMED_RECEIVED`) + terverifikasi (`VERIFIED`), menjaga konsistensi satuan (`unit`), dan menampilkan status `"Belum cukup data"` saat data tidak valid.
   - **Perbaikan**: Menambahkan 4 model Prisma terstruktur + mesin rekonsiliasi deterministik, API terproteksi, pencatatan kebutuhan/penyaluran (`/kebutuhan`), panel verifikator (`/verifikasi`), dan profil kejadian terpadu (`/kejadian`, `/kejadian/[id]`).
4. **[P0-4] Taksonomi Kesegaran Data & Empty-State Transparan**: Belum ada standar terpadu 7 status data (`LIVE`, `SNAPSHOT`, `STALE`, `UNAVAILABLE`, `UNVERIFIED`, `VERIFIED`, `REJECTED`) maupun larangan eksplisit menyebut wilayah tanpa laporan sebagai `"Aman"`.
   - **Perbaikan**: Implementasi modul kualitas data & kesegaran feed resmi, deteksi anomali (koordinat luar batas Indonesia, duplikasi kejadian, nilai negatif, timestamp tidak wajar, ketidaksesuaian satuan), serta pesan eksplisit `"Belum ada data yang tersedia"`.

### Prioritas P1 (Sistem, Keamanan, GIS, AI, UX & Testing)
5. **[P1-1] Alur Inti Peta → Kejadian → Dampak → Kebutuhan → Bantuan Terkonfirmasi → Selisih**: Peta saat ini menampilkan titik bencana tetapi belum menautkan langsung ke halaman detail kejadian (`/kejadian/[id]`), timeline kejadian lintas sumber, dan lapisan kebutuhan/bantuan pada peta.
6. **[P1-2] Bounded GIS API (`/api/map/incidents`)**: Menambahkan parameter opsional `bbox`, `page`, `limit`, serta audit kesegaran per sumber (BMKG InaTEWS, BMKG CAP Nowcast, BNPB Geoportal, PVMBG MAGMA, NASA FIRMS, USGS, GDACS, SITABA PU) tanpa mencampuradukkan label realtime palsu.
7. **[P1-3] AI Disaster Analyst Read-Only Berbasis Bukti**: Memperluas tool MCP Server 1 dengan `get_aid_reconciliation` dan memastikan AI menyebut keterbatasan data, sumber resmi, timestamp WIB, dan tidak pernah menetapkan status `VERIFIED` maupun mengarang angka kebutuhan/bantuan.
8. **[P1-4] Konsistensi UI/UX & Aksesibilitas**: Menyeragamkan empty state, loading state, error state, tombol fokus keyboard, dan navigasi responsif tanpa tautan mati di 100% rute publik.
9. **[P1-5] Pengujian End-to-End Logika Bisnis & Keamanan**: Menambahkan tes komprehensif rekonsiliasi kebutuhan-bantuan (konversi satuan, janji vs diterima, unverified/rejected exclusion, self-verification block, non-authorized role block, file upload limit, data kosong/staled/duplikat).

### Prioritas P2 (Kesiapan Demo Kompetisi & Dokumentasi)
10. **[P2-1] Studi Kasus & Data Demo Simulasi Terlabel**: Menyiapkan studi kasus terverifikasi (Gempabumi Flores NTT Agustus 2026 & Hidrometeorologi Aceh-Sumatera) plus contoh catatan kebutuhan/bantuan terlabel `SIMULASI` secara terpisah yang dapat didemonstrasikan juri dalam 5–7 menit.
11. **[P2-2] Pembaruan Dokumentasi Wajib**: Memperbarui `README.md`, `AGENTS.md`, `design.md`, `READINESS_REPORT.md`, dan panduan demonstrasi juri agar 100% akurat terhadap kondisi kode final.

---

## 3. Rencana Eksekusi Bertahap
- **Phase 1 (Product Foundation & Cleanup)**: Penyatuan nama **ResQMap**, pembersihan 100% fitur donasi/fundraising, migrasi `session-auth.ts`, migrasi Prisma DB (*drop* tabel donasi kosong + *add* `AidNeed`, `AidDelivery`, `AidEvidence`, `AidVerificationRecord`).
- **Phase 2 (Core Disaster Intelligence)**: Mesin rekonsiliasi kebutuhan & bantuan, modul kualitas & kesegaran 7-status + deteksi anomali, API `/api/aid/*` & `/api/events/*`, halaman `/kejadian`, `/kejadian/[id]`, `/kebutuhan`, `/verifikasi`, layer Peta + panel detail kejadian.
- **Phase 3 (Reliability, AI & QA)**: Bounded bbox `/api/map/incidents`, MCP tool rekonsiliasi AI, audit keamanan shift-left, serta test unit/integrasi/E2E skenario penuh.
- **Phase 4 (UX & Accessibility Polish)**: Audit loading/error/empty states seluruh halaman, navigasi mobile/desktop, aksesibilitas kontras & fokus.
- **Phase 5 (Competition Readiness)**: Data demonstrasi studi kasus terpisah/terlabel `SIMULASI`, catatan skenario demo juri 5–7 menit, serta pembaruan `READINESS_REPORT.md`, `README.md`, `AGENTS.md`, `design.md`.
