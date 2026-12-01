# Kesiapan Rilis Terkendali (Controlled Release Readiness)

## 1. Status Keterbatasan yang Diketahui

1. **OCR Gambar Lanjut:** Saat ini pemeriksaan gambar mendeteksi signature biner, penanda metadata/EMVCo QRIS, duplikat SHA-256, serta indikator privasi pada nama berkas; apabila diperlukan OCR piksel penuh (*optical character recognition*), dapat disambungkan secara modular pada `scanEvidenceBufferForSafety()` tanpa mengubah antarmuka publik.
2. **Data Awal Produksi:** Sesuai aturan keamanan, **tidak ada** laporan komunitas palsu yang di-*seed* ke status produksi. Umpan `/community` mulai bersih sampai laporan nyata melewati moderasi manusia.

## 2. Persyaratan Operasional Sebelum Rilis Terkendali

1. Pastikan variabel lingkungan `DONATION_SESSION_SECRET`, `MODERATION_REVIEWER_KEY`, dan `MODERATION_ADMIN_KEY` telah diset pada environment produksi (bukan nilai default).
2. Jalankan migrasi aditif `prisma/migrations/20261201150000_community_trust_safety/migration.sql` hanya setelah persetujuan operator database.
3. Siapkan minimal 1 moderator aktif sebelum membuka `/community/create` agar SLA waktu respons moderasi terjaga.
4. Uji asap (*smoke test*) pasca-deploy pada `/community`, `/community/guidelines`, `/community/create`, `/community/moderation`, dan `/api/community/map`.
