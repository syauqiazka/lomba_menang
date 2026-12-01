# Audit Keamanan Modul Komunitas (Security Audit)

| Kontrol Keamanan | Implementasi Terverifikasi |
| :--- | :--- |
| **Autentikasi & Otorisasi Server** | Cookie `HttpOnly` HMAC-SHA256 (`src/lib/donation-auth.ts`); seluruh endpoint moderasi memverifikasi peran `MODERATOR`/`ADMIN` di server (`401`/`403`), menolak *anonymous posting*. |
| **Proteksi IDOR** | Unduhan bukti belum terpublikasi (`/api/community/evidence/[id]`) dan pratinjau laporan privat hanya diizinkan bagi pemilik sah atau `MODERATOR`/`ADMIN` (`403` bagi pengguna lain). |
| **Anti Self-Approval** | `submitterUserId === moderatorId` selalu ditolak (`403 SELF_APPROVAL_FORBIDDEN`) pada verifikasi klaim, keputusan status, maupun putusan banding. |
| **Validasi Unggahan & QRIS** | Magic-byte PDF/JPG/PNG/WEBP, batas 5 MB, maks 4 berkas/laporan, deteksi penanda QRIS EMVCo (`00020101` / `ID.CO.QRIS`), dan deteksi duplikat SHA-256. |
| **Integritas Log Audit** | `CommunityModerationEvent` bersifat *append-only* (`attemptCommunityAuditMutation` melempar `COMMUNITY_AUDIT_IMMUTABLE`). |
| **Keamanan Web & Proxy** | Validasi skema URL referensi (`isSafePublicHttpUrl`), rate-limit khusus `/api/community/*`, CSP ketat, serta nol sink XSS (`security:check` = 0 temuan). |
