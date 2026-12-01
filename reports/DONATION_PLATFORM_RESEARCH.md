# Riset Platform Penggalangan Dana Eksternal (Platform Research)

Dokumen ini membedakan secara tegas antara **kandidat riset**, **status peninjauan (`PENDING_REVIEW`)**, **saluran publik instansi resmi (`APPROVED`)**, **ketersediaan dokumentasi API**, dan **status kemitraan tertulis**. Keberadaan dalam daftar riset **tidak** berarti adanya kemitraan resmi atau izin integrasi API.

| Platform | Operator Hukum | Domain Resmi | Status Evaluasi | Ketersediaan API Publik | Otorisasi API | Status Kemitraan |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Kitabisa** | Ekosistem Yayasan & Entitas Kitabisa Indonesia | `kitabisa.com` | `PENDING_REVIEW` | `PRIVATE_B2B_ONLY` (tidak ada portal developer publik) | `NOT_AUTHORIZED` | `NOT_PARTNERED` |
| **BenihBaik** | Yayasan Benih Baik Indonesia (SK AHU-0011166.AH.01.04.Tahun 2019) | `benihbaik.com` | `PENDING_REVIEW` | `PRIVATE_B2B_ONLY` (integrasi B2B langsung) | `NOT_AUTHORIZED` | `NOT_PARTNERED` |
| **Palang Merah Indonesia (PMI)** | Palang Merah Indonesia (UU No. 1/2018) | `pmi.or.id` | `APPROVED` (saluran publik resmi) | `NONE` | `NOT_AUTHORIZED` | `PUBLIC_OFFICIAL_CHANNEL_ONLY` |
| **BAZNAS RI** | Badan Amil Zakat Nasional (UU No. 23/2011) | `baznas.go.id` | `APPROVED` (saluran publik resmi) | `NONE` | `NOT_AUTHORIZED` | `PUBLIC_OFFICIAL_CHANNEL_ONLY` |

## Catatan Kepatuhan Riset

1. Kitabisa dan BenihBaik saat ini berstatus **`PENDING_REVIEW`** sebagai kandidat riset dan **belum** menjadi mitra resmi. Tautan ke kedua domain tersebut belum dapat dipakai untuk kampanye publik sebelum tinjauan hukum/platform disetujui secara eksplisit oleh Administrator (`ADMIN`).
2. Tidak ditemukan dokumentasi API publik terbuka pada Kitabisa maupun BenihBaik; platform melarang *scraping* atau *reverse-engineering* endpoint yang tidak terdokumentasi.
3. Hanya platform berstatus `APPROVED` yang diizinkan muncul dalam formulir pengajuan kampanye dan direktori publik `/bantuan/donasi`.
