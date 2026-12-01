# Kebijakan Ekosistem Donasi Eksternal (External Donation Ecosystem Policy)

**Platform:** Transparansi Bantuan Bencana Indonesia (*Bismillah Menang*)  
**Status Dokumen:** Kebijakan Operasional Aktif (Menggantikan larangan absolut terdahulu atas seluruh konten penggalangan dana)

## 1. Posisi Produk & Prinsip Inti

Bismillah Menang adalah platform informasi kebencanaan dan koordinasi kemanusiaan yang membantu masyarakat menemukan serta mengevaluasi kampanye kemanusiaan eksternal yang akuntabel, sementara **pemrosesan pembayaran dan pengelolaan dana sepenuhnya tetap berada pada platform eksternal berizin atau penyelenggara kampanye yang memenuhi syarat**.

Bismillah Menang **bukan** pemroses pembayaran, pemegang rekening penampungan (*escrow*), maupun penyalur uang donasi. Platform secara teknis dan kebijakan **dilarang keras**:
1. Mengumpulkan donasi ke rekening bank milik platform.
2. Menerima, menahan, atau memproses pembayaran kartu, transfer bank, QRIS, maupun dompet digital internal.
3. Membuat saldo donasi internal atau menyalurkan dana.
4. Menerbitkan kuitansi atas donasi yang tidak diterimanya.
5. Mengklaim dana telah sampai ke penerima manfaat tanpa bukti verifikasi independen.

## 2. Model Integrasi (Kedua Metode Didukung)

1. **Metode A — Tautan Eksternal (Default):** Pengguna diarahkan dari `/bantuan/donasi` ke halaman kampanye asli di domain eksternal yang berstatus `APPROVED` dengan pemberitahuan keluar platform yang jelas.
2. **Metode B — Integrasi API Resmi (Opsional Terotorisasi):** Hanya diaktifkan apabila platform eksternal memiliki dokumentasi API resmi, otorisasi tertulis (`SANDBOX_AUTHORIZED` / `PRODUCTION_AUTHORIZED`), serta pengujian sandbox yang lulus. Apabila API tidak tersedia, alur tautan eksternal tetap berfungsi mandiri.

## 3. Model Pemohon Kampanye (Kedua Kategori Diterima dengan Verifikasi Berjenjang)

1. **Organisasi Resmi (`OFFICIAL_ORGANIZATION`)**: Organisasi kemanusiaan terdaftar, yayasan berizin, lembaga nirlaba, atau badan kemanusiaan publik.
2. **Kelompok Komunitas (`COMMUNITY_GROUP`) & Individu (`INDIVIDUAL`)**: Diterima dengan pemeriksaan tambahan atas identitas privat, bukti hubungan serta persetujuan penerima manfaat, kelayakan hukum Pengumpulan Uang atau Barang (PUB), dan rencana akuntabilitas.

Tidak ada kampanye yang dipublikasikan secara otomatis. Pemohon dilarang menyetujui pengajuannya sendiri.
