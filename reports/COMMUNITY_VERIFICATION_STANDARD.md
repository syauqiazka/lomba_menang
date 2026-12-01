# Standar Verifikasi Laporan Komunitas (Verification Standard)

## 1. Prinsip Verifikasi Klaim-per-Klaim

Satu laporan dapat memuat beberapa klaim sekaligus (`CommunityReportClaim`). Konfirmasi pada satu bagian (misalnya lokasi banjir atau foto kerusakan jalan) tidak otomatis mengonfirmasi klaim lain (seperti angka korban jiwa atau kebutuhan pengungsian).

## 2. Label Publik Terukur (`CommunityVerificationLabel`)

- `AWAITING_REVIEW`: Menunggu tinjauan.
- `UNDER_VERIFICATION`: Sedang diverifikasi moderator.
- `CONFIRMED`: Seluruh klaim utama telah dikonfirmasi dengan bukti atau rujukan tepercaya.
- `PARTIALLY_CONFIRMED`: Sebagian klaim terkonfirmasi, sebagian lainnya belum atau tidak terbukti.
- `UNCONFIRMED`: Belum cukup bukti independen untuk mengonfirmasi.
- `REJECTED`: Ditolak karena melanggar kebijakan atau terbukti tidak benar.

## 3. Pembedaan Kekurangan Bukti vs Disinformasi

Laporan yang tidak menyertakan tautan referensi atau foto awal diklasifikasikan oleh pemeriksaan otomatis sebagai **`INSUFFICIENT_EVIDENCE`** (`LOW`), **bukan** sebagai disinformasi atau `CONFIRMED_FALSE`. Status `FALSE` hanya ditetapkan setelah pemeriksaan manusia yang didukung bukti pembanding.
