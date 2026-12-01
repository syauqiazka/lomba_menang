# Tinjauan Hukum dan Privasi (Privacy & Legal Review — Indonesia)

## 1. Pemisahan Kewajiban Hukum, Aturan Platform Eksternal, dan Kebijakan Internal

| Lapisan | Sumber Rujukan | Ruang Lingkup Utama |
| :--- | :--- | :--- |
| **Kewajiban Hukum Indonesia** | UU No. 9 Tahun 1961 (PUB), PP No. 29 Tahun 1980, Permensos No. 8 Tahun 2021 jo. Permensos No. 8 Tahun 2024, UU No. 24 Tahun 2007, UU No. 11 Tahun 2009 | Kewajiban izin Pengumpulan Uang atau Barang (PUB) oleh Kemensos/Dinsos, kewajiban pelaporan hasil & penyaluran, larangan penyalahgunaan, serta pengecualian terbatas lingkungan tertutup. |
| **Perlindungan Data & Konsumen** | UU No. 27 Tahun 2022 (UU PDP), UU No. 8 Tahun 1999 (Perlindungan Konsumen), UU ITE | Minimisasi pengumpulan data, pembatasan akses dokumen identitas privat, masa retensi, pencegahan penipuan/impersonasi. |
| **Aturan Platform Eksternal** | Syarat & Ketentuan serta Kebijakan Privasi penyelenggara eksternal | Proses pembayaran, kuitansi donatur, pengembalian dana (*refund*), serta mekanisme pengaduan di sisi platform pengumpul dana. |
| **Kebijakan Keselamatan Internal** | Kebijakan Community Trust & Safety Bismillah Menang | Larangan rekening/QRIS/e-wallet pribadi, wajib bukti verifikasi sebelum publikasi, larangan *self-approval*, dan *audit trail* permanen. |

## 2. Ketentuan Kelayakan Hukum pada Alur Moderasi

- Keberadaan suatu kampanye di platform eksternal **tidak** otomatis dianggap sebagai bukti keabsahan hukum untuk pemohon individu atau kelompok komunitas.
- Kategori pemeriksaan `LEGAL_ELIGIBILITY` wajib berstatus `PASSED` oleh moderator sebelum kampanye dapat disetujui. Kasus hukum yang ambigu harus ditahan (`LEGAL_REVIEW` / `NEEDS_MORE_INFORMATION`) untuk eskalasi tinjauan hukum yang kompeten.
- Seluruh bukti identitas dan surat persetujuan disimpan di direktori privat non-publik (`data/private-evidence/`) dengan kontrol akses pemilik atau `MODERATOR`/`ADMIN` serta retensi 365 hari.
