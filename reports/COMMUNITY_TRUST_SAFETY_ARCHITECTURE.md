# Arsitektur Sistem Community Trust & Safety

## 1. Aliran Data & Isolasi dari Data Resmi

```text
Pengguna Terotentikasi (/community/create)
   │  (Sesi HttpOnly HMAC-SHA256 + konfirmasi kejujuran)
   ▼
API /api/community/reports (POST)
   │  └─ Cek suspensi akun aktif + Validasi Zod + URL safety
   ▼
Pipeline Keamanan Otomatis (src/lib/community-safety.ts)
   ├─ FUNDRAISING_CHECK (rekening, QRIS, e-wallet, tautan donasi, jualan)
   ├─ MISINFORMATION_CHECK (korban tak berbukti, evakuasi palsu, duplikat gambar)
   ├─ SPAM_DUPLICATE_CHECK (hash konten, tautan berulang, burst per userId)
   └─ PRIVACY_CHECK (HP, NIK/KTP, alamat presisi, pelat, foto korban/anak)
   │
   ▼
Penyimpanan Privat Sebelum Persetujuan (PENDING / FLAGGED / restrictedQueue)
   │  └─ Bukti di data/community-private-evidence/ (non-publik)
   ▼
Dashboard Moderasi Manusia (/community/moderation)
   ├─ Verifikasi Klaim-per-Klaim (CONFIRMED / UNVERIFIED / DISPUTED / FALSE)
   ├─ Keputusan Status + Alasan Wajib + Log Audit Append-Only
   └─ Publikasi ke Umpan (/community) & Layer Peta Terpisah (/api/community/map)
```

## 2. Pemisahan Tegas dari Data Resmi MVP

Modul Komunitas **tidak pernah** membuat atau mengubah record pada model `DisasterEvent`, `EventImpact`, `Stat`, maupun `Source`. Pada Peta Nasional (`/peta`), layer **Laporan Komunitas** disiapkan sebagai layer terpisah berwarna indigo yang **nonaktif secara default** dan hanya memetakan titik umum tingkat provinsi.
