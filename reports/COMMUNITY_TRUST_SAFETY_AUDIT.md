# Audit Modul Komunitas — Community Trust & Safety

**Tanggal Audit:** 2026-12-01  
**Cakupan:** Modul Komunitas, otentikasi/otorisasi, keamanan API, skema Prisma, serta integrasi peta.

## 1. Struktur & Komponen yang Dapat Digunakan Kembali (*Reusable*)

| Komponen | Lokasi | Fungsi yang Dimanfaatkan |
| :--- | :--- | :--- |
| **Autentikasi & Peran Sesi** | `src/lib/donation-auth.ts` | Cookie `bismillah_session` bertanda tangan HMAC-SHA256 (`APPLICANT` sebagai pengguna biasa, `MODERATOR`, `ADMIN`), `assertAuthorizedRole`, `assertNotSelfApproval`, dan `verifyPrivilegedAccessKey`. |
| **Proteksi API Proxy** | `src/proxy.ts` & `src/lib/security.ts` | Validasi metode HTTP, proteksi probe XSS/SQLi, rate limiting per-bucket, dan CSP ketat. |
| **Validasi Signature Berkas** | `src/lib/donation-policy.ts` | `validateEvidenceUpload` (magic-byte PDF/JPG/PNG/WEBP, batas 5 MB, pemblokiran HTML/SVG/eksekusi). |
| **Sistem Desain & Layout** | `src/app/globals.css`, `MainLayout`, `Card`, `Badge`, `Button` | Palet *warm paper* (`#f7f6f2`) + *deep slate-teal* (`#1e3a4c`), kontrol aksesibel ≥ 44px, tanpa `dangerouslySetInnerHTML`. |
| **Geografi Administratif** | `public/geo/provinces.geojson` | Batas/centroid 38 provinsi untuk memetakan laporan komunitas terpublikasi pada tingkat wilayah umum (tidak pernah menampilkan koordinat rumah korban). |

## 2. Kondisi Awal Modul Komunitas Sebelum Perubahan

- Belum terdapat rute `/community`, `/community/create`, `/community/guidelines`, `/community/moderation`, maupun model Prisma `CommunityReport`, `CommunitySafetyCheck`, `CommunityReportClaim`, `CommunityModerationEvent`, `CommunityAbuseReport`, `CommunityAppeal`, atau `CommunityAccountEnforcement`.
- Model MVP (`DisasterEvent`, `EventImpact`, `Stat`, `Source`, `Region`) terisolasi khusus untuk data resmi/terkurasi dan tidak boleh diubah atau dicampur dengan laporan warga.

## 3. Kontrol Keamanan & Risiko yang Diidentifikasi

1. Laporan warga tidak boleh langsung tampil di umpan publik sebelum melewati pipeline pemeriksaan otomatis (Phase 3) dan tinjauan moderator manusia (Phase 4).
2. Bukti foto/dokumen laporan yang belum disetujui harus diisolasi pada direktori privat (`data/community-private-evidence/`) di luar `public/`.
3. Penggalangan dana pribadi (rekening bank, QRIS, e-wallet, tautan donasi tak berizin) harus dicegah secara otomatis dan diarahkan keluar modul Komunitas menuju `/bantu` atau `/bantuan/donasi`.
