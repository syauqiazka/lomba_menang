# Status Penyedia API Penggalangan Dana (API Provider Status)

Dokumen ini mencatat status aktual setiap penyedia agar tidak terjadi klaim keliru mengenai kesiapan API atau kemitraan resmi.

| ID Platform | Nama | Ketersediaan Dokumentasi API | Otorisasi API di Bismillah Menang | Kemitraan Tertulis | Mode Operasional Saat Ini |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `plat_kitabisa` | Kitabisa | `PRIVATE_B2B_ONLY` (tidak ada API publik terdokumentasi) | `NOT_AUTHORIZED` | Belum ada (`NOT_PARTNERED`) | `PENDING_REVIEW` (tidak aktif di direktori publik) |
| `plat_benihbaik` | BenihBaik | `PRIVATE_B2B_ONLY` (tidak ada API publik terdokumentasi) | `NOT_AUTHORIZED` | Belum ada (`NOT_PARTNERED`) | `PENDING_REVIEW` (tidak aktif di direktori publik) |
| `plat_pmi` | PMI | `NONE` | `NOT_AUTHORIZED` | Saluran resmi publik (`PUBLIC_OFFICIAL_CHANNEL_ONLY`) | `EXTERNAL_LINK` (jika ada kampanye disetujui) |
| `plat_baznas` | BAZNAS RI | `NONE` | `NOT_AUTHORIZED` | Saluran resmi publik (`PUBLIC_OFFICIAL_CHANNEL_ONLY`) | `EXTERNAL_LINK` (jika ada kampanye disetujui) |

## Aturan Ketergantungan Nihil

Fitur direktori donasi (`/bantuan/donasi`) **tidak bergantung** pada ketersediaan API eksternal. Bila suatu saat kemitraan API resmi diotorisasi oleh Administrator melalui `/moderasi`, adapter `OfficialPartnerApiAdapter` dapat diaktifkan secara independen per platform, dan otomatis kembali ke `EXTERNAL_LINK` apabila endpoint partner mengalami gangguan atau kredensial kedaluwarsa.
