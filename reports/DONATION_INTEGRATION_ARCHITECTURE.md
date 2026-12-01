# Arsitektur Integrasi Donasi Eksternal (Integration Architecture)

## 1. Dua Metode Integrasi dalam Satu Antarmuka Adapter

Seluruh integrasi eksternal dimodelkan pada `src/lib/fundraising-providers/`:

- **`ExternalLinkProviderAdapter` (`EXTERNAL_LINK` — Default):** Memvalidasi bahwa platform tujuan berstatus `APPROVED`, kampanye belum kedaluwarsa, dan URL tujuan lolos seluruh pemeriksaan keamanan (`validateExternalCampaignUrl`). Tidak melakukan koneksi jaringan ke API partner maupun mengarang angka finansial.
- **`OfficialPartnerApiAdapter` (`AUTHORIZED_API` — Opsional):** Dijalankan melalui `syncCampaignWithProvider()` hanya jika platform berstatus `APPROVED`, memiliki otorisasi API eksplisit (`SANDBOX_AUTHORIZED` atau `PRODUCTION_AUTHORIZED`), serta kredensial server valid. Mencakup timeout terikat, retry terbatas, penanganan HTTP 429 (*rate limit*), validasi skema Zod, deteksi data usang (*stale* > 6 jam), propagasi otomatis status `SUSPENDED` dari partner, dan fallback ke `EXTERNAL_LINK` bila API partner tidak dapat dijangkau.

## 2. Alur Perlindungan URL Tujuan Eksternal

1. Wajib `https:` (menolak `http:`, `javascript:`, `data:`).
2. Menolak kredensial tertanam, localhost, alamat IP, punycode (`xn--`), dan karakter homograf non-ASCII.
3. Menolak URL shortener (`bit.ly`, `tinyurl.com`, `s.id`, `linktr.ee`, dll.) dan parameter *open-redirect* (`redirect`, `url`, `next`, `target`, dll.).
4. Pencocokan hostname persis terhadap `officialDomain` platform berstatus `APPROVED`.
5. Sebelum pengguna dialihkan dari `/bantuan/donasi`, muncul dialog pengungkapan eksplisit bahwa pengguna meninggalkan Bismillah Menang menuju platform eksternal (`rel="noopener noreferrer"`).
