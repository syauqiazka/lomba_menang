# Panduan Demonstrasi Kompetisi — ResQMap (5–7 Menit)

**Proposisi Nilai:** *Transparency of Disaster Needs and Confirmed Assistance* — memetakan lokasi kejadian, dampak, kebutuhan warga, bantuan yang **benar-benar terkonfirmasi diterima**, serta selisih kebutuhan berbasis bukti dan verifikasi manusia.

---

## 1. Persiapan Sebelum Demo (1 Menit)

1. Pastikan skema dan migrasi Neon telah sinkron (`npx prisma migrate status` → 6 migrasi aktif).
2. Jika ingin menampilkan studi kasus dengan rekonsiliasi kebutuhan & bantuan lengkap pada **Gempabumi Flores NTT Agustus 2026**, pastikan seed simulasi telah dijalankan (`npx tsx scripts/seed-simulation-demo.ts`) — seluruh baris ditandai jelas `[SIMULASI]` dan `isSimulation: true`.
3. Jalankan server atau buka produksi (`https://lombamenang.vercel.app/`) dan buka dua tab siap:
   - Tab 1: Beranda (`/`) / Peta (`/peta`)
   - Tab 2 *(opsional)*: Portal Verifikator (`/verifikasi`, login dengan `MODERATION_REVIEWER_KEY`)

---

## 2. Alur Presentasi Juri (6 Menit)

### Menit 0:00 – 1:00 · Masalah & Identitas ResQMap (`/`)
- Tunjukkan Beranda (`/`): jelaskan masalah umum pelaporan bencana — data dampak tersebar antar instansi, bantuan yang dijanjikan sering dianggap sudah diterima, dan publik sulit melihat kebutuhan apa yang masih kurang.
- Tegaskan **batasan produk**: ResQMap **bukan platform donasi atau crowdfunding**. Fokus murni pada transparansi data kebencanaan, kebutuhan, dan bantuan terkonfirmasi diterima.

### Menit 1:00 – 2:30 · Disaster Intelligence Map (`/peta`)
- Tampilkan Peta Indonesia 38 provinsi / 514 kab/kota (*lazy-loaded* per provinsi agar ringan di Android/jaringan lambat).
- Tunjukkan feed multi-sumber dengan status kesegaran jelas (`LIVE`, `SNAPSHOT`, `STALE`, `UNAVAILABLE`) — BMKG InaTEWS, BMKG CAP Nowcast, PVMBG MAGMA, NASA FIRMS, USGS, BNPB, SITABA PU.
- Aktifkan tombol **"Kebutuhan & Bantuan"** di filter peta untuk melihat titik kebutuhan terverifikasi vs titik bantuan diterima.
- Klik salah satu wilayah tanpa laporan dan tunjukkan komitmen transparansi data: sistem menampilkan **`"Belum ada data yang tersedia. Tidak adanya laporan bukan berarti wilayah aman."`**

### Menit 2:30 – 3:45 · Kejadian → Dampak → Rekonsiliasi → Timeline (`/kejadian` & `/kejadian/[id]`)
- Buka **Daftar Kejadian (`/kejadian`)**, lalu masuk ke **Gempabumi Flores NTT Agustus 2026**.
- Pertama tunjukkan kondisi default produksi (`Sertakan Catatan [SIMULASI]` OFF): sistem jujur menampilkan **`Belum cukup data`**, tidak memalsukan angka.
- Aktifkan toggle **`Sertakan Catatan [SIMULASI] Demo`**:
  - Tunjukkan KPI Strip & Tabel Rekonsiliasi:
    - `[SIMULASI] Air Bersih`: Kebutuhan Terverifikasi `10.000 liter`, Terkonfirmasi Diterima `6.500 liter`, Dijanjikan (`PLEDGED`) `3.000 liter` **tidak mengurangi sisa**, sehingga **Selisih Tersisa = `3.500 liter` (65% terpenuhi)**.
    - `[SIMULASI] Tenda Darurat Keluarga`: `150 unit` kebutuhan vs `90 unit` diterima → sisa `60 unit`.
- Pindah ke tab **Dampak & Wilayah** (sumber BNPB & kode BPS resmi) dan tab **Timeline Kejadian** (kronologi berbasis timestamp aktual + status verifikasi).

### Menit 3:45 – 4:45 · Pengalaman Mobile Browser Adaptif & Akses Tanpa Instalasi (`/` · `/peta` · `/kebutuhan` di Viewport Smartphone)
- Tanpa berpindah domain atau menginstal APK terpisah, ubah ukuran/buka URL yang sama di perangkat smartphone (`390×844`):
  - Tunjukkan **Navigasi Bawah Seluler** (`MobileBottomNav`, ramah ibu jari & safe-area) dan **Dok Aksi Cepat 2×2** di Beranda.
  - Di **`/peta`**: ketuk wilayah/titik kejadian dan tunjukkan panel detail tampil sebagai **Mobile Bottom Sheet** (`rounded-t-3xl` dengan scrim penutup) alih-alih sidebar desktop.
  - Di **`/kebutuhan`** dan **`/kejadian/[id]`**: tunjukkan tabel 6 kolom otomatis beradaptasi menjadi **Kartu Rekonsiliasi & Dampak Mobile** yang mudah dipindai tanpa gulir horizontal.
  - Catat bahwa fitur **PWA opsional (`manifest.ts` + `sw.js` khusus aset publik)** tersedia bila pengguna ingin menyematkan pintasan, namun seluruh fungsi inti berjalan 100% langsung di browser.

### Menit 4:45 – 5:45 · Pencatatan, Pratinjau Bukti, Verifikasi Manusia & Audit Trail (`/kebutuhan` & `/verifikasi`)
- Buka `/kebutuhan` dan `/verifikasi`: tunjukkan bahwa pengajuan kebutuhan maupun penyaluran langsung masuk ke antrean portal verifikator dengan status **`UNVERIFIED`**.
- Klik **"Pratinjau Foto"** pada bukti gambar terunggah (`?preview=1` allowlisted ke raster aman + `private, no-store`) untuk meninjau foto langsung di antarmuka web/mobile verifikator.
- Demonstrasikan **anti-self-approval** (`403 SELF_APPROVAL_FORBIDDEN`), catatan alasan wajib >= 5 karakter, dan perekaman transaksi atomik `AidVerificationRecord`.

### Menit 5:45 – 6:45 · Asisten Analis AI Read-Only (`/asisten`), Keamanan & Penutup
- Tunjukkan `/asisten` (Google ADK + 2 Zero-Trust MCP Server): tanyakan kondisi atau kebutuhan wilayah — tunjukkan AI hanya membaca data terotorisasi (`get_aid_reconciliation`), menyebut sumber & waktu WIB, serta tidak bisa menetapkan status `VERIFIED` atau mengubah database.
- Ringkas pilar keamanan (*Shift-Left scan, RBAC server-side, SecureStore di mobile, proteksi IDOR dokumen bukti, penghapusan EXIF, rate limiting Upstash Redis, CSP ketat*).

---

## 3. Batasan Jujur & Rencana Lanjutan
- Data kebutuhan dan penyaluran lapangan aktual memerlukan kemitraan operasional (API / input petugas BPBD & Posko Resmi); saat belum terhubung penuh ke posko daerah, catatan contoh demo diisolasi secara ketat dengan flag `isSimulation = true`.
- Fitur opsional seperti email OTP produksi (`RESEND_API_KEY`), penyimpanan objek R2/Blob (`OBJECT_STORAGE_*`), dan rate limit lintas-instance (`UPSTASH_REDIS_*`) sudah memiliki implementasi penuh di kode dan aktif otomatis saat variabel env produksi diisi.

---

## 4. Matriks Kesiapan Penilaian Resmi Kompetisi (9 Aspek — Total 100 Poin)

| Kode | Aspek Penilaian (Bobot) | Implementasi Nyata di ResQMap | Berkas Sumber Utama | Bukti yang Dapat Didemonstrasikan | Celah / Catatan Jujur |
|---|---|---|---|---|---|
| **A** | **Logic Code (15)** | Mesin rekonsiliasi deterministik, konversi satuan SI (`ml`/`liter`, `gram`/`kg`/`ton`), pemisahan `PLEDGED`/`IN_TRANSIT`, transisi status tervalidasi, anti-self-approval, fallback MCP read-only | `src/lib/aid-reconciliation.ts`, `src/lib/aid-store.ts`, `src/lib/community-store.ts`, `src/lib/adk-disaster-agent.ts` | 109+ pengujian unit & integrasi E2E Vitest termasuk pengujian konversi satuan & alur 11 langkah | Pengisian data kebutuhan/bantuan nyata di produksi bergantung pada input petugas/relawan terotentikasi (bukan scraper bebas) |
| **B** | **User Interface (15)** | Satu URL dengan 2 pengalaman adaptif: Desktop (navbar kapsul, sidebar peta, tabel 6 kolom) & Mobile Web (`MobileBottomNav`, Bottom Sheet peta, kartu rekonsiliasi, pratinjau bukti inline, custom select) | `src/components/layout/MobileBottomNav.tsx`, `src/components/map/RegionPanel.tsx`, `IncidentPanel.tsx`, `MobileReconciliationCards.tsx`, `CustomSelect.tsx`, `DisasterMap.tsx` | Verifikasi Chromium 7 viewport (`360×800` – `1440×900`, 0 overflow) + screenshot desktop/mobile | Koneksi interaktif Chrome DevTools MCP sempat menunggu izin remote debugging di mesin lokal sehingga diverifikasi melalui Chromium headless lokal |
| **C** | **Application Security (10)** | Security proxy (`rate limit` Upstash/memori, CSRF Origin-vs-Host, scanner guard, CSP ketat tanpa `unsafe-eval`), RBAC server-side, sesi HMAC-SHA256 `HttpOnly`, validasi magic-byte + penghapusan EXIF/GPS, bukti privat anti-IDOR, Service Worker bypass rute privat | `src/proxy.ts`, `src/lib/security.ts`, `src/lib/session-auth.ts`, `src/lib/image-privacy.ts`, `src/lib/evidence-validation.ts`, `public/sw.js` | `npm run security:check` (0 temuan) + `tests/security.test.ts`, `tests/privacy-and-security-hardening.test.ts` | Kunci admin/verifikator produksi (`MODERATION_*_KEY`, `RESQMAP_SESSION_SECRET`) harus dipastikan unik dan non-default di Vercel dashboard |
| **D** | **Easy Development / Installation (10)** | Setup Next.js + Prisma standar (`npm install`, `.env.example`, `prisma migrate deploy`), akses web instan tanpa instalasi APK/aplikasi bagi pengguna umum, plus PWA opsional | `package.json`, `.env.example`, `README.md`, `DEPLOYMENT_GUIDE.md`, `src/app/manifest.ts` | Website live di URL tunggal dapat dibuka langsung oleh juri di desktop & ponsel tanpa unduhan | Ketergantungan database Neon PostgreSQL & API key opsional dijelaskan di `.env.example`; interpretasi khusus juri atas instalasi lokal tetap mengacu pada panduan README |
| **E** | **Creativity of Idea (10)** | **Evidence-Based Aid Reconciliation**: membedakan lokasi bencana, kebutuhan terverifikasi, janji bantuan, bantuan **terkonfirmasi diterima**, sisa kebutuhan, dan status jujur `"Belum cukup data"` tanpa crowdfunding | `src/lib/aid-reconciliation.ts`, `src/app/kebutuhan/page.tsx`, `src/app/kejadian/[id]/page.tsx`, `src/app/verifikasi/page.tsx`, `src/lib/community-safety.ts` | Skenario Gempabumi Flores NTT `[SIMULASI]` & alur pelaporan → pratinjau bukti → verifikasi manusia → pembaruan selisih otomatis | Kemitraan integrasi API langsung dengan posko BPBD daerah berada di luar kode aplikasi saat ini |
| **F** | **System Performance (10)** | Next.js 16 `cacheComponents` & `'use cache'` (`src/lib/cached-loaders.ts`) + invalidasi tag tepat sasaran (`safeRevalidateTag`), GeoJSON 514 kab/kota *lazy-loaded* per provinsi, paginasi `bbox` insiden | `next.config.ts`, `src/lib/cached-loaders.ts`, `src/lib/cache-invalidation.ts`, `src/components/map/DisasterMap.tsx` | Production `next build` 51/51 rute bersih tanpa *blocking client skeleton* | Pada lingkungan DB offline/latensi tinggi, mekanisme fallback snapshot menjaga ketersediaan dengan status jujur `SNAPSHOT` |
| **G** | **Basic Code Knowledge (10)** | Pemisahan tanggung jawab jelas (UI vs store vs rekonsiliasi murni vs proxy keamanan vs MCP), TypeScript strict, penamaan deskriptif, dokumentasi keputusan arsitektur | `src/lib/*`, `src/components/*`, `docs/ARCHITECTURE_REALIGNMENT.md`, `docs/TECHNICAL_DECISIONS.md` | `npm run typecheck` (`tsc --noEmit` 0 error) & kemampuan menelusuri setiap formula langsung | Pengembang perlu meninjau `docs/COMPETITION_DEMO_SCRIPT.md` sebelum sesi tanya-jawab juri |
| **H** | **Database Usage (10)** | Skema relasional Prisma 6 di Neon PostgreSQL: `Source`, `Region` (hirarki 38 prov + 514 kab/kota), `DisasterEvent`, `EventImpact`, `Stat`, `AidNeed`, `AidDelivery`, `AidEvidence`, `AidVerificationRecord`, `UserAccount`, `CommunityReport`, `PrivateFileBlob`, dengan indeks & migrasi SQL | `prisma/schema.prisma`, `prisma/migrations/*` (6 migrasi) | `prisma validate` & migrasi relasional + integritas audit log permanen | Pengisian data simulasi demo memerlukan `npx tsx scripts/seed-simulation-demo.ts` pada database baru |
| **I** | **Code Cleanliness (10)** | ESLint 9 (`0 errors, 0 warnings`), komponen kartu & helper bukti bersama (`MobileReconciliationCards.tsx`, `renderEvidenceList`) tanpa duplikasi logika, kode konsisten & terdokumentasi | `eslint.config.mjs`, `src/components/aid/MobileReconciliationCards.tsx`, `src/components/aid/AidVerificationClient.tsx` | `npm run lint` (exit 0) & `git diff` bersih | Folder arsip `mobile/` diisolasi (frozen) via `tsconfig.json`/`eslint.config.mjs` agar tidak mengotori pipeline web |

---

## 5. Daftar Periksa 3 Luaran Kompetisi (Deadline: 31 Desember 2026)

| # | Luaran Wajib | Status Saat Ini | Detail / Tindakan Sebelum Pengumpulan |
|---|---|---|---|
| **1** | **Video Demo** | **BELUM DIBUAT** (Skrip Siap) | Gunakan alur 6 menit di bagian 2 dokumen ini (`Desktop` + `Mobile Browser` di satu URL). Rekam demonstrasi nyata Peta, Rekonsiliasi, Pratinjau Bukti & Verifikasi, serta Asisten AI MCP. |
| **2** | **Pitch Deck** | **BELUM DIBUAT** (Materi & Matriks Siap) | Susun slide menggunakan proposisi nilai, arsitektur Web-First, tangkapan layar Desktop & Mobile, dan **sertakan tautan GitHub resmi**: `https://github.com/syauqiazka/lomba_menang`. |
| **3** | **Software System (GitHub & Live Web)** | **SIAP DI KODE LOKAL; PERLU PUSH & VERIFIKASI DEPLOY** | Pastikan commit terbaru di `feature/resqmap-competition-final` digabungkan ke `main`, di-push ke `https://github.com/syauqiazka/lomba_menang`, dan live URL `https://lombamenang.vercel.app/` mencerminkan versi terbaru sebelum 31 Desember 2026. |
