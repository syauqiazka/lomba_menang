# Penilaian Privasi Komunitas (Privacy Assessment — UU PDP No. 27/2022)

## 1. Minimisasi Data & Larangan Eksposur Korban

- Formulir `/community/create` tidak mewajibkan koordinat GPS presisi atau dokumen identitas pelapor di kolom publik.
- Presisi lokasi publik dibatasi paling rinci hingga tingkat desa/kelurahan atau kabupaten/kota & provinsi.
- Identitas pengirim (`submitterUserId`) tidak pernah dikembalikan pada DTO publik (`/api/community/reports` maupun `/api/community/reports/[id]`).

## 2. Sensor & Karantina Otomatis

`PRIVACY_CHECK` secara otomatis mendeteksi dan menyensor:
- Nomor telepon pribadi (`08xx` / `+628xx`).
- Nomor identitas 16 digit (NIK/KTP).
- Alamat rumah presisi (pola `Jl. ... No. ... RT/RW`).
- Nomor pelat kendaraan.
- Indikasi foto wajah korban atau anak-anak (termasuk pemeriksaan nama berkas/metadata bukti).

Berkas bukti yang belum disetujui atau ditandai sensitif disimpan di direktori privat `data/community-private-evidence/` (di luar `public/`) dengan kontrol akses IDOR dan masa retensi 180 hari.
