# Kebijakan Moderasi Komunitas (Moderation Policy)

## 1. Siklus Hidup Status (`CommunityModerationStatus`)

- `PENDING`: Laporan baru lolos penyaringan awal dan menunggu tinjauan manusia.
- `FLAGGED`: Ditandai otomatis oleh pipeline (misinformasi, privasi, atau antrean terbatas penggalangan dana).
- `UNDER_REVIEW`: Sedang diperiksa oleh moderator manusia.
- `NEEDS_MORE_INFORMATION`: Membutuhkan bukti/penjelasan tambahan dari pelapor (tetap privat).
- `APPROVED`: Disetujui manusia untuk tampil pada `/community` dengan label verifikasi yang akurat.
- `REJECTED`: Ditolak dengan alasan terdokumentasi (pelapor berhak mengajukan banding).
- `ARCHIVED`: Diarsipkan setelah masa relevansi atau koreksi serius.

## 2. Pembatasan Penggalangan Dana di Modul Komunitas

Modul Komunitas **melarang 100%** permintaan transfer rekening pribadi, QRIS pribadi, dompet digital (OVO/GoPay/DANA/ShopeePay/LinkAja), tautan penggalangan dana tak berizin, maupun penjualan berkedok kemanusiaan. Pengguna diarahkan ke `/bantu` atau `/bantuan/donasi`.

## 3. Tanggung Jawab Moderator & Prosedur Eskalasi

1. Moderator dilarang memoderasi laporannya sendiri (*self-approval* diblokir di server).
2. Penolakan wajib disertai alasan jelas; catatan internal moderator (`internalNotes`) tidak pernah diekspos ke publik.
3. Penindakan akun bersifat proporsional (`WARNING` → `TEMPORARY_SUSPENSION` → `PERMANENT_SUSPENSION` khusus Administrator) dan **tidak pernah otomatis** hanya berdasarkan skor AI/aturan.
4. Kasus kebocoran identitas anak/korban atau penggalangan dana berulang dieskalasi ke Administrator untuk penangguhan akun permanen bila diperlukan.
