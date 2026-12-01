# Laporan Pengujian Keamanan Ekosistem Donasi (Security Test Report)

Dokumen ini merangkum cakupan verifikasi otomatis pada `tests/donation-policy.test.ts`, `tests/donation-workflows.test.ts`, `tests/donation-providers.test.ts`, dan pemindaian statis `scripts/security-check.mjs`.

## 1. Matriks Cakupan Uji (Sesuai Spesifikasi Bagian 14)

- **Kelayakan Pemohon (`donation-workflows.test.ts`):** Menguji alur organisasi resmi, kelompok komunitas, dan individu; penolakan saat bukti identitas/otorisasi penerima manfaat belum ada, kejelasan otoritas tidak lengkap, `LEGAL_ELIGIBILITY` belum selesai, serta pemblokiran *self-approval* oleh pemohon.
- **Keamanan Tautan Eksternal (`donation-policy.test.ts`):** Memverifikasi domain HTTPS disetujui, penolakan domain tidak terdaftar, peniruan domain (*lookalike*), protokol HTTP non-terenkripsi, pemendek tautan (*URL shortener*), parameter *open redirect*, manipulasi tujuan kampanye, kedaluwarsa otomatis, dan penangguhan platform.
- **Integrasi API Provider (`donation-providers.test.ts`):** Menguji penyedia terotorisasi, penyedia tidak berizin, kredensial hilang/kedaluwarsa, HTTP 429 (*rate limit*), timeout jaringan, respons skema tidak valid, penandaan data usang (*stale*), propagasi status `SUSPENDED` dari penyedia ke penonaktifan CTA publik, serta fallback aman ke tautan eksternal saat API tidak tersedia.
- **Pencegahan Penipuan & Penyalahgunaan (`donation-policy.test.ts`):** Memverifikasi deteksi rekening bank pribadi, QRIS pribadi, e-wallet pribadi, peniruan organisasi/kemitraan palsu, klaim progres dana tak terverifikasi, dan kebocoran NIK/data sensitif.
- **Privasi, IDOR & Kontrol Akses (`donation-workflows.test.ts`):** Memverifikasi pemblokiran akses publik terhadap dokumen identitas, pemblokiran unduhan lintas pemohon (IDOR), pemblokiran persetujuan kampanye/platform oleh peran tidak berwenang (`APPLICANT`/`MODERATOR` ke endpoint `ADMIN`), proteksi kredensial API agar tidak terserialisasi, serta *append-only immutability* pada log audit (`attemptAuditMutation` ditolak).
- **Regresi (`donation-policy.test.ts` & test MVP):** Memastikan laporan masyarakat normal yang menyebut bantuan kemanusiaan **tidak** ditolak secara keliru, serta fitur MVP (`/peta`, `/tren`, `/asisten`, `/api/trends` `405`) tetap berjalan normal.
