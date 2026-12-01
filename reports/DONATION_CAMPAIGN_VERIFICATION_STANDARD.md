# Standar Verifikasi Kampanye (Campaign Verification Standard)

Verifikasi diimplementasikan secara spesifik per klaim (*claim-specific*) dalam `src/lib/donation-policy.ts` dan `src/lib/donation-store.ts`.

## 1. Prinsip Verifikasi Non-Otomatis

- Kejadian bencana yang nyata tidak otomatis membuktikan keabsahan suatu kampanye donasi.
- Organisasi yang terverifikasi tidak otomatis meloloskan setiap pengajuan kampanyenya tanpa tinjauan klaim.
- Kampanye yang berada di platform berstatus `APPROVED` tetap wajib diverifikasi satu per satu oleh moderator Bismillah Menang.

## 2. Daftar 14 Titik Pemeriksaan (`VerificationCategory`)

1. `APPLICANT_IDENTITY`
2. `ORGANIZATION_LEGITIMACY` (untuk organisasi/komunitas)
3. `APPLICANT_AUTHORIZATION`
4. `BENEFICIARY_RELATIONSHIP`
5. `BENEFICIARY_CONSENT` (wajib bagi komunitas & individu)
6. `CAMPAIGN_PURPOSE`
7. `NEED_EVIDENCE`
8. `GEO_DISASTER_RELEVANCE`
9. `LEGAL_ELIGIBILITY`
10. `EXTERNAL_PLATFORM`
11. `DESTINATION_URL_SAFETY`
12. `STATUS_AND_EXPIRY`
13. `FRAUD_IMPERSONATION`
14. `PRIVACY_EXPLOITATION`

## 3. Label Publik Terukur (Tanpa Lencana "100% Verified")

Platform hanya menampilkan label spesifik atas pemeriksaan yang benar-benar berstatus `PASSED` (misalnya `Identitas diperiksa`, `Penyelenggara diverifikasi`, `Relasi penerima manfaat diperiksa`, `Kelayakan hukum ditinjau`, `Kampanye ditinjau`, `Platform eksternal terverifikasi`, dan `Status kampanye tersinkronisasi` bila API terotorisasi aktif).
