import type {
  ApplicantType,
  CampaignIntegrationMethod,
  CampaignVerificationRecord,
  ExternalFundraisingPlatformRecord,
  FundraisingCampaignApplicationRecord,
  PrivateEvidenceRecord,
  VerificationCategory,
} from '@/types/donation';

const URL_SHORTENERS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  's.id',
  'cutt.ly',
  'rebrand.ly',
  'is.gd',
  'ow.ly',
  'rb.gy',
  'linktr.ee',
  'shorturl.at',
  'goo.gl',
  'tiny.cc',
  'lnkd.in',
]);

const OPEN_REDIRECT_PARAM_KEYS = new Set([
  'redirect',
  'redirect_uri',
  'redirect_url',
  'url',
  'next',
  'goto',
  'return',
  'returnurl',
  'return_url',
  'target',
  'dest',
  'destination',
  'continue',
  'redir',
]);

const IP_V4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const NON_ASCII_RE = /[^\x20-\x7e]/;

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl?: string;
  code?:
    | 'INVALID_URL'
    | 'NON_HTTPS'
    | 'CREDENTIALS_NOT_ALLOWED'
    | 'PRIVATE_OR_LOCAL_HOST'
    | 'HOMOGRAPH_OR_PUNYCODE_BLOCKED'
    | 'URL_SHORTENER_BLOCKED'
    | 'OPEN_REDIRECT_BLOCKED'
    | 'PLATFORM_NOT_APPROVED'
    | 'DOMAIN_NOT_ALLOWLISTED';
  reason?: string;
}

/**
 * Validates external fundraising campaign destination URLs strictly on the server.
 * Blocks non-HTTPS, embedded credentials, IP/localhost, homographs/punycode, shorteners,
 * open-redirect parameters, unapproved platforms, and lookalike domains.
 */
export function validateExternalCampaignUrl(
  rawUrl: string,
  platform: Pick<ExternalFundraisingPlatformRecord, 'officialDomain' | 'verificationStatus' | 'name'>
): UrlValidationResult {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, code: 'INVALID_URL', reason: 'URL kampanye eksternal wajib diisi.' };
  }

  const trimmedUrl = rawUrl.trim();
  if (trimmedUrl.toLowerCase().includes('xn--') || NON_ASCII_RE.test(trimmedUrl)) {
    return {
      valid: false,
      code: 'HOMOGRAPH_OR_PUNYCODE_BLOCKED',
      reason: 'Domain punycode atau karakter homograf non-ASCII diblokir demi mencegah peniruan domain.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    return { valid: false, code: 'INVALID_URL', reason: 'Format URL kampanye tidak valid.' };
  }

  if (parsed.protocol !== 'https:') {
    return {
      valid: false,
      code: 'NON_HTTPS',
      reason: 'URL kampanye eksternal wajib menggunakan protokol HTTPS.',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      code: 'CREDENTIALS_NOT_ALLOWED',
      reason: 'URL dilarang menyertakan kredensial pengguna atau kata sandi.',
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    IP_V4_RE.test(host) ||
    host.includes(':') ||
    host.startsWith('[')
  ) {
    return {
      valid: false,
      code: 'PRIVATE_OR_LOCAL_HOST',
      reason: 'Host lokal atau alamat IP langsung ditolak.',
    };
  }

  if (host.includes('xn--') || NON_ASCII_RE.test(rawUrl.trim())) {
    return {
      valid: false,
      code: 'HOMOGRAPH_OR_PUNYCODE_BLOCKED',
      reason: 'Domain punycode atau karakter homograf non-ASCII diblokir demi mencegah peniruan domain.',
    };
  }

  if (URL_SHORTENERS.has(host) || Array.from(URL_SHORTENERS).some((s) => host.endsWith(`.${s}`))) {
    return {
      valid: false,
      code: 'URL_SHORTENER_BLOCKED',
      reason: `Pemendek tautan (${host}) tidak diizinkan. Gunakan tautan tujuan asli.`,
    };
  }

  for (const [key, value] of parsed.searchParams.entries()) {
    if (OPEN_REDIRECT_PARAM_KEYS.has(key.toLowerCase())) {
      const valLower = value.trim().toLowerCase();
      if (
        valLower.startsWith('http://') ||
        valLower.startsWith('https://') ||
        valLower.startsWith('//') ||
        valLower.includes('://')
      ) {
        return {
          valid: false,
          code: 'OPEN_REDIRECT_BLOCKED',
          reason: `Parameter open-redirect (${key}) terdeteksi pada URL tujuan.`,
        };
      }
    }
  }

  const pathDecoded = decodeURIComponentSafe(parsed.pathname + parsed.search);
  if (/\b(?:http|https):\/\/[^\s]+/i.test(parsed.search)) {
    return {
      valid: false,
      code: 'OPEN_REDIRECT_BLOCKED',
      reason: 'Parameter query URL mengandung tautan pengalihan eksternal.',
    };
  }
  if (pathDecoded.includes('//') && parsed.pathname.includes('//')) {
    return {
      valid: false,
      code: 'OPEN_REDIRECT_BLOCKED',
      reason: 'Pola path pengalihan ganda tidak diizinkan.',
    };
  }

  if (platform.verificationStatus !== 'APPROVED') {
    return {
      valid: false,
      code: 'PLATFORM_NOT_APPROVED',
      reason: `Platform ${platform.name} belum berstatus APPROVED (status: ${platform.verificationStatus}).`,
    };
  }

  const officialDomain = platform.officialDomain.toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
  const hostMatch = host === officialDomain || host === `www.${officialDomain}`;
  if (!hostMatch) {
    return {
      valid: false,
      code: 'DOMAIN_NOT_ALLOWLISTED',
      reason: `Domain ${host} tidak cocok dengan domain resmi terverifikasi (${officialDomain}).`,
    };
  }

  return {
    valid: true,
    normalizedUrl: parsed.toString(),
  };
}

function decodeURIComponentSafe(val: string): string {
  try {
    return decodeURIComponent(val);
  } catch {
    return val;
  }
}

/* ---------- Fraud, Direct Solicitation & PII Abuse Scanner ---------- */

export interface AbuseFlag {
  code:
    | 'PERSONAL_BANK_ACCOUNT'
    | 'PERSONAL_QRIS'
    | 'PERSONAL_EWALLET'
    | 'IMPERSONATION_PARTNERSHIP'
    | 'UNVERIFIED_PROGRESS_CLAIM'
    | 'EXPOSED_PII_SENSITIVE';
  message: string;
}

export interface AbuseScanResult {
  flagged: boolean;
  flags: AbuseFlag[];
}

const PERSONAL_BANK_PATTERNS: RegExp[] = [
  /\b(?:rekening\s+pribadi|norek\s+pribadi|no\.?\s*rek(?:ening)?\s+pribadi|a\/n\s+pribadi)\b/i,
  /\b(?:transfer\s+langsung\s+ke\s+rekening|kirim\s+ke\s+rekening)\b/i,
  /\b(?:bca|bri|bni|mandiri|bsi|cimb|danamon|permata|btn|jenius|jago|seabank)\b[^.\n]{0,40}\b\d{9,16}\b/i,
  /\b(?:no\.?\s*rek|norek|rekening)\s*[:#-]?\s*\d{9,16}\b/i,
];

const PERSONAL_QRIS_PATTERNS: RegExp[] = [
  /\bqris\s+pribadi\b/i,
  /\b(?:scan|transfer|kirim|bayar)\s+(?:ke\s+)?qris\b/i,
  /\bqris\s+(?:kami|saya|relawan|pribadi)\b/i,
];

const PERSONAL_EWALLET_PATTERNS: RegExp[] = [
  /\b(?:ovo|gopay|go-pay|dana|shopeepay|linkaja)\b[^.\n]{0,35}(?:\+?62|08)\d{7,12}\b/i,
  /\b(?:kirim|transfer|donasi)\s+(?:via|melalui|ke)\s+(?:ovo|gopay|dana|shopeepay|linkaja)\s*(?:pribadi|saya)?\b/i,
];

const IMPERSONATION_PATTERNS: RegExp[] = [
  /\bmitra\s+resmi\s+bismillah\s+menang\b/i,
  /\bdikumpulkan\s+oleh\s+bismillah\s+menang\b/i,
  /\bmengatasnamakan\s+(?:bnpb|pmi|basarnas|kemensos)\s+tanpa\b/i,
  /\bkampanye\s+resmi\s+pemerintah\s+untuk\s+rekening\s+pribadi\b/i,
];

const UNVERIFIED_PROGRESS_PATTERNS: RegExp[] = [
  /\b100%\s+(?:dana\s+)?(?:sudah|telah)\s+tersalurkan\b/i,
  /\bterkumpul\s+rp\.?\s*[\d.,]+(?:\s*(?:juta|miliar|ribu))?\s+(?:secara\s+manual|di\s+luar\s+sistem)\b/i,
  /\bdijamin\s+100%\s+aman\s+dan\s+resmi\b/i,
];

const EXPOSED_PII_PATTERNS: RegExp[] = [
  /\bnik\s*[:#-]?\s*\d{16}\b/i,
  /\bno\.?\s*ktp\s*[:#-]?\s*\d{16}\b/i,
  /\balamat\s+rumah\s+pribadi\s*[:#-]/i,
];

/**
 * Scans public campaign text for prohibited direct solicitation, fraud, impersonation,
 * unverified progress claims, and leaked personal sensitive data.
 * Allows legitimate humanitarian descriptions mentioning official aid coordination.
 */
export function scanCampaignContentForAbuse(input: {
  title: string;
  description: string;
  purpose: string;
  beneficiaryDescription?: string;
}): AbuseScanResult {
  const combined = [
    input.title,
    input.description,
    input.purpose,
    input.beneficiaryDescription ?? '',
  ].join('\n');

  const flags: AbuseFlag[] = [];

  if (PERSONAL_BANK_PATTERNS.some((re) => re.test(combined))) {
    flags.push({
      code: 'PERSONAL_BANK_ACCOUNT',
      message: 'Terdeteksi ajakan transfer atau pencantuman nomor rekening bank langsung.',
    });
  }

  if (PERSONAL_QRIS_PATTERNS.some((re) => re.test(combined))) {
    flags.push({
      code: 'PERSONAL_QRIS',
      message: 'Terdeteksi ajakan pembayaran melalui QRIS pribadi/internal.',
    });
  }

  if (PERSONAL_EWALLET_PATTERNS.some((re) => re.test(combined))) {
    flags.push({
      code: 'PERSONAL_EWALLET',
      message: 'Terdeteksi ajakan transfer melalui dompet digital pribadi (OVO/GoPay/DANA/ShopeePay/LinkAja).',
    });
  }

  if (IMPERSONATION_PATTERNS.some((re) => re.test(combined))) {
    flags.push({
      code: 'IMPERSONATION_PARTNERSHIP',
      message: 'Terdeteksi klaim kemitraan atau peniruan instansi resmi tanpa otorisasi.',
    });
  }

  if (UNVERIFIED_PROGRESS_PATTERNS.some((re) => re.test(combined))) {
    flags.push({
      code: 'UNVERIFIED_PROGRESS_CLAIM',
      message: 'Terdeteksi klaim capaian dana atau penyaluran 100% yang tidak tersinkronisasi dari API resmi.',
    });
  }

  if (EXPOSED_PII_PATTERNS.some((re) => re.test(combined))) {
    flags.push({
      code: 'EXPOSED_PII_SENSITIVE',
      message: 'Deskripsi publik dilarang mencantumkan NIK, nomor KTP, atau alamat rumah pribadi.',
    });
  }

  return {
    flagged: flags.length > 0,
    flags,
  };
}

/* ---------- Private Evidence File Signature & Upload Validation ---------- */

export const MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024;

const ALLOWED_EVIDENCE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export interface EvidenceValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateEvidenceUpload(input: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): EvidenceValidationResult {
  const mime = input.mimeType.trim().toLowerCase();
  if (!ALLOWED_EVIDENCE_MIME_TYPES.has(mime)) {
    return {
      valid: false,
      reason: 'Tipe berkas tidak diizinkan. Hanya PDF, JPG, PNG, atau WEBP yang diterima.',
    };
  }

  if (!input.buffer || input.buffer.length === 0) {
    return { valid: false, reason: 'Berkas bukti tidak boleh kosong.' };
  }

  if (input.buffer.length > MAX_EVIDENCE_SIZE_BYTES) {
    return {
      valid: false,
      reason: 'Ukuran berkas melebihi batas maksimum 5 MB.',
    };
  }

  const b = input.buffer;
  const isPdf = b.length >= 5 && b.subarray(0, 5).toString('ascii') === '%PDF-';
  const isJpeg = b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  const isPng =
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a;
  const isWebp =
    b.length >= 12 &&
    b.subarray(0, 4).toString('ascii') === 'RIFF' &&
    b.subarray(8, 12).toString('ascii') === 'WEBP';

  if (
    (mime === 'application/pdf' && !isPdf) ||
    (mime === 'image/jpeg' && !isJpeg) ||
    (mime === 'image/png' && !isPng) ||
    (mime === 'image/webp' && !isWebp)
  ) {
    return {
      valid: false,
      reason: 'Signature biner berkas tidak sesuai dengan tipe MIME yang dinyatakan.',
    };
  }

  const lowerName = input.filename.toLowerCase();
  if (/\.(html?|svg|js|mjs|exe|bat|cmd|sh|php)$/.test(lowerName)) {
    return { valid: false, reason: 'Ekstensi berkas berbahaya ditolak.' };
  }

  return { valid: true };
}

/* ---------- Claim-Specific Verification & Publishing Eligibility ---------- */

const BASE_VERIFICATION_CATEGORIES: VerificationCategory[] = [
  'APPLICANT_IDENTITY',
  'APPLICANT_AUTHORIZATION',
  'BENEFICIARY_RELATIONSHIP',
  'CAMPAIGN_PURPOSE',
  'NEED_EVIDENCE',
  'GEO_DISASTER_RELEVANCE',
  'LEGAL_ELIGIBILITY',
  'EXTERNAL_PLATFORM',
  'DESTINATION_URL_SAFETY',
  'STATUS_AND_EXPIRY',
  'FRAUD_IMPERSONATION',
  'PRIVACY_EXPLOITATION',
];

export function getRequiredVerificationCategories(applicantType: ApplicantType): VerificationCategory[] {
  if (applicantType === 'OFFICIAL_ORGANIZATION') {
    return ['ORGANIZATION_LEGITIMACY', ...BASE_VERIFICATION_CATEGORIES];
  }
  if (applicantType === 'COMMUNITY_GROUP') {
    return ['ORGANIZATION_LEGITIMACY', 'BENEFICIARY_CONSENT', ...BASE_VERIFICATION_CATEGORIES];
  }
  // INDIVIDUAL requires full 14-point checklist including beneficiary consent
  return ['BENEFICIARY_CONSENT', ...BASE_VERIFICATION_CATEGORIES];
}

export interface PublishEligibilityResult {
  eligible: boolean;
  blockingReasons: string[];
  completedCategories: VerificationCategory[];
}

export function evaluatePublishEligibility(input: {
  application: FundraisingCampaignApplicationRecord;
  platform: ExternalFundraisingPlatformRecord;
  verifications: CampaignVerificationRecord[];
  evidence: PrivateEvidenceRecord[];
  reviewerId: string;
  nowMs?: number;
}): PublishEligibilityResult {
  const blockingReasons: string[] = [];
  const nowMs = input.nowMs ?? Date.now();

  if (input.reviewerId === input.application.applicantUserId) {
    blockingReasons.push('Pemohon dilarang menyetujui pengajuan kampanyenya sendiri.');
  }

  if (input.platform.verificationStatus !== 'APPROVED') {
    blockingReasons.push(
      `Platform eksternal (${input.platform.name}) belum berstatus APPROVED.`
    );
  }

  const urlCheck = validateExternalCampaignUrl(input.application.externalCampaignUrl, input.platform);
  if (!urlCheck.valid) {
    blockingReasons.push(urlCheck.reason ?? 'URL tujuan kampanye gagal validasi keamanan.');
  }

  const expiresMs = new Date(input.application.campaignExpiresAt).getTime();
  if (Number.isNaN(expiresMs) || expiresMs <= nowMs) {
    blockingReasons.push('Tanggal berakhir kampanye sudah lewat atau tidak valid.');
  }

  const abuseCheck = scanCampaignContentForAbuse({
    title: input.application.title,
    description: input.application.description,
    purpose: input.application.purpose,
    beneficiaryDescription: input.application.beneficiaryDescription,
  });
  if (abuseCheck.flagged) {
    blockingReasons.push(
      abuseCheck.flags.map((f) => f.message).join(' ')
    );
  }

  if (
    input.application.applicantType === 'INDIVIDUAL' ||
    input.application.applicantType === 'COMMUNITY_GROUP'
  ) {
    const hasIdentityEvidence = input.evidence.some((e) => e.documentType === 'IDENTITY_DOC');
    if (!hasIdentityEvidence) {
      blockingReasons.push('Bukti identitas privat wajib diunggah untuk pemohon individu/komunitas.');
    }
    const hasBeneficiaryAuth = input.evidence.some(
      (e) => e.documentType === 'BENEFICIARY_AUTHORIZATION' || e.documentType === 'NEED_PROOF'
    );
    if (!hasBeneficiaryAuth) {
      blockingReasons.push(
        'Bukti otorisasi penerima manfaat atau bukti kebutuhan lapangan wajib dilampirkan.'
      );
    }
  }

  const latestDecisionByCategory = new Map<VerificationCategory, CampaignVerificationRecord>();
  for (const v of input.verifications) {
    const prev = latestDecisionByCategory.get(v.verificationCategory);
    if (!prev || v.createdAt >= prev.createdAt) {
      latestDecisionByCategory.set(v.verificationCategory, v);
    }
  }

  const required = getRequiredVerificationCategories(input.application.applicantType);
  const completedCategories: VerificationCategory[] = [];
  const missingCategories: VerificationCategory[] = [];

  for (const cat of required) {
    const latest = latestDecisionByCategory.get(cat);
    if (latest?.decision === 'PASSED') {
      completedCategories.push(cat);
    } else {
      missingCategories.push(cat);
    }
  }

  if (missingCategories.length > 0) {
    blockingReasons.push(
      `Pemeriksaan wajib belum selesai (PASSED): ${missingCategories.join(', ')}.`
    );
  }

  return {
    eligible: blockingReasons.length === 0,
    blockingReasons,
    completedCategories,
  };
}

/**
 * Generates specific, evidence-backed public verification labels.
 * Never emits a generic "100% verified" badge.
 */
export function buildPublicVerificationLabels(
  passedCategories: VerificationCategory[],
  applicantType: ApplicantType,
  integrationMethod: CampaignIntegrationMethod,
  lastSyncedAt?: string
): string[] {
  const passed = new Set(passedCategories);
  const labels: string[] = [];

  if (passed.has('APPLICANT_IDENTITY')) {
    labels.push('Identitas diperiksa');
  }
  if (
    (applicantType === 'OFFICIAL_ORGANIZATION' || applicantType === 'COMMUNITY_GROUP') &&
    passed.has('ORGANIZATION_LEGITIMACY')
  ) {
    labels.push('Penyelenggara diverifikasi');
  }
  if (passed.has('BENEFICIARY_RELATIONSHIP')) {
    labels.push('Relasi penerima manfaat diperiksa');
  }
  if (passed.has('LEGAL_ELIGIBILITY')) {
    labels.push('Kelayakan hukum ditinjau');
  }
  if (passed.has('CAMPAIGN_PURPOSE') && passed.has('NEED_EVIDENCE')) {
    labels.push('Kampanye ditinjau');
  }
  if (passed.has('EXTERNAL_PLATFORM') && passed.has('DESTINATION_URL_SAFETY')) {
    labels.push('Platform eksternal terverifikasi');
  }
  if (integrationMethod === 'AUTHORIZED_API' && lastSyncedAt) {
    labels.push('Status kampanye tersinkronisasi');
  }

  return labels;
}
