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

### Menit 3:45 – 4:45 · Aplikasi Native Mobile & Mode Offline Lapangan (`mobile/`)
- Tunjukkan aplikasi mobile **ResQMap** (`Beranda`, `Peta`, `Laporan`, `Aktivitas`, `Profil`):
  - Perlihatkan cara relawan di daerah sinyal lemah tetap dapat membuka **Peta (Mode Ringan & Offline)** dan menyiapkan **Laporan Kebutuhan**.
  - Aktifkan mode offline: laporan tersimpan di **Antrean Offline** dengan `clientSubmissionId` unik; saat koneksi kembali, aplikasi menyinkronkan ke backend bersama via `Authorization: Bearer` + `X-Idempotency-Key` tanpa menggandakan entri.

### Menit 4:45 – 5:45 · Pencatatan, Verifikasi Manusia & Audit Trail (`/kebutuhan` & `/verifikasi`)
- Buka `/kebutuhan` dan `/verifikasi`: tunjukkan bahwa laporan mobile tadi langsung masuk ke antrean portal verifikator dengan status **`UNVERIFIED`**.
- Demonstrasikan **anti-self-approval** (`403 SELF_APPROVAL_FORBIDDEN`), catatan alasan wajib >= 5 karakter, dan perekaman transaksi atomik `AidVerificationRecord`.

### Menit 5:45 – 6:45 · Asisten Analis AI Read-Only (`/asisten`), Keamanan & Penutup
- Tunjukkan `/asisten` (Google ADK + 2 Zero-Trust MCP Server): tanyakan kondisi atau kebutuhan wilayah — tunjukkan AI hanya membaca data terotorisasi (`get_aid_reconciliation`), menyebut sumber & waktu WIB, serta tidak bisa menetapkan status `VERIFIED` atau mengubah database.
- Ringkas pilar keamanan (*Shift-Left scan, RBAC server-side, SecureStore di mobile, proteksi IDOR dokumen bukti, penghapusan EXIF, rate limiting Upstash Redis, CSP ketat*).

---

## 3. Batasan Jujur & Rencana Lanjutan
- Data kebutuhan dan penyaluran lapangan aktual memerlukan kemitraan operasional (API / input petugas BPBD & Posko Resmi); saat belum terhubung penuh ke posko daerah, catatan contoh demo diisolasi secara ketat dengan flag `isSimulation = true`.
- Fitur opsional seperti email OTP produksi (`RESEND_API_KEY`), penyimpanan objek R2/Blob (`OBJECT_STORAGE_*`), dan rate limit lintas-instance (`UPSTASH_REDIS_*`) sudah memiliki implementasi penuh di kode dan aktif otomatis saat variabel env produksi diisi.
