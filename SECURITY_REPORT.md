# SECURITY REPORT — ResQMap Web & Mobile Ecosystem

**Audit Date:** 7 December 2026  
**Automated Check (`npm run security:check`):** **PASS** (0 dangerous HTML/eval/child_process sinks, 0 hardcoded credentials, CSP + `poweredByHeader: false` + `src/proxy.ts` verified).

---

## 1. Threat Model & Defense-in-Depth Controls

| Layer | Implemented Control | Source Evidence |
|---|---|---|
| **Edge / Request Proxy** | Rate limiting by endpoint bucket (Upstash Redis REST + memory fallback), HTTP method allowlist, XSS/path-traversal/SQLi probe rejection, scanner UA block, Origin-vs-Host CSRF validation on browser mutations | `src/proxy.ts`, `src/lib/security.ts`, `src/lib/distributed-rate-limit.ts` |
| **Security Headers** | Strict Content-Security-Policy (no `unsafe-eval` in prod, allowlisted tile/data origins), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`, `Cross-Origin-Opener-Policy: same-origin` | `next.config.ts`, `src/lib/security.ts` |
| **Authentication** | Scrypt password hashing, 6-digit OTP email verification & password reset with enumeration protection, HMAC-SHA256 12h session tokens (`resqmap_session` HttpOnly cookie on Web; `Authorization: Bearer` via hardware-backed `expo-secure-store` on Mobile) | `src/lib/session-auth.ts`, `src/lib/user-auth-store.ts`, `mobile/src/lib/secure-storage.ts` |
| **Authorization & Integrity** | Server-side RBAC (`assertAuthorizedRole`), strict anti-self-approval (`SELF_APPROVAL_FORBIDDEN`), IDOR ownership check on evidence files (`assertEvidenceAccess`), idempotent retry keys (`src/lib/idempotency.ts`) | `src/lib/session-auth.ts`, `src/app/api/aid/verify/route.ts`, `src/app/api/aid/evidence/[id]/route.ts` |
| **Evidence File & Privacy** | Upload size limits, MIME + magic-byte inspection, EXIF/GPS metadata stripping (`stripImageMetadataForPrivacy`), private storage (`PrivateFileBlob` / R2 / Vercel Blob) | `src/lib/evidence-validation.ts`, `src/lib/image-privacy.ts`, `src/lib/object-storage.ts` |
| **UU PDP No. 27/2022 Compliance** | Automated PII/phone/QRIS/donation redaction & flagging before human pre-moderation (`PENDING`), zero public exposure of exact victim coordinates/addresses | `src/lib/community-safety.ts`, `src/lib/community-store.ts` |
| **SSRF & Export Protection** | Strict HTTPS hostname allowlist (`assertSafeUpstreamUrl` permitting only BMKG, BNPB, NASA FIRMS/EONET, USGS, GDACS, PVMBG MAGMA, RainViewer, OpenFreeMap), CSV formula injection escaping (`sanitizeCsvCell`) | `src/lib/security.ts` |
| **AI & MCP Security** | Prompt-injection guard (`detectPromptInjection`), read-only MCP tool surfaces, 90-second scoped HMAC-SHA256 service tokens (`verifyBearerServiceRequest`) | `src/lib/service-auth.ts`, `src/app/api/agent/route.ts`, `src/app/api/mcp/*` |

---

## 2. Mobile-Specific Security Verification

1. **No Sensitive Tokens in AsyncStorage**: Auth tokens are isolated in `expo-secure-store` (`RESQMAP_SESSION_TOKEN`). Public non-sensitive snapshots and offline queues reside in `AsyncStorage`.
2. **Web-vs-Mobile Token Issuance Boundary**: `POST /api/auth/session` returns the raw signed token in the JSON body **only** when `clientType === 'mobile'`; web clients receive HttpOnly cookies only.
3. **Photo EXIF Safeguard**: `mobile/app/(tabs)/laporan.tsx` requests `exif: false` in `ImagePicker`, complementing server-side EXIF stripping on upload.
4. **AI Fail-Closed Policy**: Community and aid verifications require explicit human reviewer approval; if Gemini AI or external telemetry fails, records remain unverified/pending rather than auto-approved.
