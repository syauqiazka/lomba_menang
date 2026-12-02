import crypto from 'crypto';
import { validateEvidenceUpload } from '@/lib/evidence-validation';
import type {
  CommunitySafetyCheckName,
  CommunitySafetyOutcome,
  SafetyRiskLevel,
} from '@/types/community';

export const COMMUNITY_SAFETY_RULE_VERSION = 'community-safety-v1.0';

export interface SafetyCheckEvaluation {
  checkName: CommunitySafetyCheckName;
  result: CommunitySafetyOutcome;
  riskLevel: SafetyRiskLevel;
  reasonSummary: string;
  evidenceReferences?: string;
  ruleVersion: string;
}

export interface SafetyPipelineOutput {
  checks: SafetyCheckEvaluation[];
  overallRiskLevel: SafetyRiskLevel;
  restrictedQueue: boolean;
  flagForHumanReview: boolean;
  privacyRedactionRequired: boolean;
  redactedDescription: string;
  contentHash: string;
}

const RISK_RANK: Record<SafetyRiskLevel, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  CRITICAL: 4,
};

function maxRisk(a: SafetyRiskLevel, b: SafetyRiskLevel): SafetyRiskLevel {
  return RISK_RANK[a] >= RISK_RANK[b] ? a : b;
}

export function normalizeCommunityContentHash(title: string, description: string): string {
  const normalized = `${title} ${description}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/* ---------- A. Contextual Fundraising & Financial Solicitation Detection ---------- */

// Bank names paired with 9-16 digits — avoids flagging numbers like "120 KK" or "air 150 cm"
const BANK_CONTEXT_RE =
  /\b(?:bca|bri|bni|mandiri|bsi|cimb|danamon|permata|btn|jenius|jago|seabank|muamalat|no\.?\s*rek|norek|rekening)\b[^.\n]{0,45}\b\d{9,16}\b/i;
const PERSONAL_BANK_PHRASE_RE =
  /\b(?:rekening\s+pribadi|transfer\s+(?:ke|via)\s+rekening|kirim\s+(?:uang|dana)\s+(?:ke|via)|a\/n\s+pribadi)\b/i;
const QRIS_RE = /\b(?:qris|scan\s+barcode\s+donasi|kode\s+qr\s+donasi)\b/i;
const EWALLET_SOLICITATION_RE =
  /\b(?:ovo|gopay|go-pay|dana|shopeepay|linkaja)\b[^.\n]{0,45}(?:\+?62|08\d{7,11}|transfer|kirim|donasi)/i;
const INDIRECT_TRANSFER_RE =
  /\b(?:open\s+donasi|galang\s+dana|penggalangan\s+dana|bantuan\s+dana\s+langsung|transfer\s+langsung|dm\s+(?:untuk|minta)\s+(?:rekening|norek|tf)|hubungi\s+(?:wa|whatsapp|inbox)\s+untuk\s+(?:kirim|transfer|donasi))\b/i;
const FUNDRAISING_LINK_RE =
  /https?:\/\/(?:[^\s]*(?:kitabisa\.com|benihbaik\.com|gofundme\.com|saweria\.co|trakteer\.id|sociabuzz\.com)[^\s]*)/i;
const DISGUISED_SALE_RE =
  /\b(?:jual\s+(?:kaos|produk|barang|merchandise|baju)\s+(?:untuk|hasilnya\s+untuk)\s+korban|pre-?order\s+amal|keuntungan\s+didonasikan)\b/i;

function evaluateFundraisingCheck(text: string): SafetyCheckEvaluation {
  const reasons: string[] = [];

  if (BANK_CONTEXT_RE.test(text) || PERSONAL_BANK_PHRASE_RE.test(text)) {
    reasons.push('Terindikasi pola permintaan atau pencantuman rekening bank.');
  }
  if (QRIS_RE.test(text)) {
    reasons.push('Terindikasi referensi pembayaran QRIS.');
  }
  if (EWALLET_SOLICITATION_RE.test(text)) {
    reasons.push('Terindikasi ajakan transfer ke dompet digital (OVO/GoPay/DANA/ShopeePay/LinkAja).');
  }
  if (INDIRECT_TRANSFER_RE.test(text)) {
    reasons.push('Terindikasi ajakan transfer uang langsung atau tidak langsung.');
  }
  if (FUNDRAISING_LINK_RE.test(text)) {
    reasons.push('Terindikasi tautan situs penggalangan dana eksternal tanpa otorisasi di modul komunitas.');
  }
  if (DISGUISED_SALE_RE.test(text)) {
    reasons.push('Terindikasi penjualan barang berkedok bantuan bencana.');
  }

  if (reasons.length > 0) {
    return {
      checkName: 'FUNDRAISING_CHECK',
      result: 'FUNDRAISING_RESTRICTED',
      riskLevel: 'CRITICAL',
      // Never echo raw bank numbers or phone numbers into stored/displayed check summaries
      reasonSummary: `${reasons.join(' ')} (Detail finansial disembunyikan dan dialihkan ke antrean terbatas).`,
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  return {
    checkName: 'FUNDRAISING_CHECK',
    result: 'PASS',
    riskLevel: 'LOW',
    reasonSummary: 'Tidak ditemukan indikasi penggalangan dana pribadi atau ajakan transfer.',
    ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
  };
}

/* ---------- B. Misinformation Risk Detection ---------- */

const EXTRAORDINARY_CASUALTY_RE =
  /\b(?:ratusan|ribuan|puluhan\s+ribu|\d{3,5})\s+(?:korban\s+)?(?:meninggal|tewas|mati|wafat|hilang)\b/i;
const UNVERIFIED_EVACUATION_ORDER_RE =
  /\b(?:perintah\s+evakuasi\s+resmi|wajib\s+mengungsi\s+sekarang\s+juga|tsunami\s+pasti\s+menghantam|pengumuman\s+darurat\s+resmi\s+(?:bnpb|bmkg)\s+wajib)\b/i;
const PANIC_INDUCING_RE =
  /\b(?:sebarkan\s+sekarang|viralkan\s+secepatnya|kiamat|bendungan\s+pasti\s+jebol\s+malam\s+ini|seluruh\s+kota\s+akan\s+tenggelam)\b/i;
const UNSUPPORTED_AID_CLAIM_RE =
  /\b(?:bantuan\s+pemerintah\s+ditahan\s+total|seluruh\s+bantuan\s+dicuri|posko\s+resmi\s+menolak\s+semua\s+warga)\b/i;

function evaluateMisinformationCheck(input: {
  text: string;
  hasReferenceUrl: boolean;
  evidenceCount: number;
}): SafetyCheckEvaluation {
  if (UNVERIFIED_EVACUATION_ORDER_RE.test(input.text) || PANIC_INDUCING_RE.test(input.text)) {
    return {
      checkName: 'MISINFORMATION_CHECK',
      result: 'POTENTIALLY_MISLEADING',
      riskLevel: 'HIGH',
      reasonSummary:
        'Terdapat klaim perintah evakuasi atau pernyataan berisiko memicu kepanikan tanpa rujukan otoritas resmi (BMKG/BNPB).',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  if (EXTRAORDINARY_CASUALTY_RE.test(input.text) && !input.hasReferenceUrl) {
    return {
      checkName: 'MISINFORMATION_CHECK',
      result: 'POTENTIALLY_MISLEADING',
      riskLevel: 'HIGH',
      reasonSummary:
        'Klaim angka korban jiwa/hilang berskala besar membutuhkan rujukan resmi (BNPB/BPBD/Basarnas) sebelum dapat diverifikasi.',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  if (UNSUPPORTED_AID_CLAIM_RE.test(input.text) && !input.hasReferenceUrl) {
    return {
      checkName: 'MISINFORMATION_CHECK',
      result: 'INCONSISTENT_INFO',
      riskLevel: 'MEDIUM',
      reasonSummary:
        'Klaim mengenai penyaluran bantuan membutuhkan pemeriksaan lintas sumber dan bukti pendukung.',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  if (!input.hasReferenceUrl && input.evidenceCount === 0) {
    return {
      checkName: 'MISINFORMATION_CHECK',
      result: 'INSUFFICIENT_EVIDENCE',
      riskLevel: 'LOW',
      reasonSummary:
        'Bukti pendukung atau tautan referensi belum dilampirkan; tidak otomatis dianggap disinformasi, menunggu verifikasi moderator.',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  return {
    checkName: 'MISINFORMATION_CHECK',
    result: 'PASS',
    riskLevel: 'LOW',
    reasonSummary: 'Tidak terdeteksi pola klaim menyesatkan pada tinjauan awal.',
    ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
  };
}

/* ---------- C. Spam & Duplicate Detection (User-scoped, not IP-only) ---------- */

const URL_EXTRACT_RE = /https?:\/\/[^\s)]+/gi;

function evaluateSpamAndDuplicateCheck(input: {
  text: string;
  contentHash: string;
  existingContentHashes: Set<string>;
  recentUserSubmissionsCount: number;
}): SafetyCheckEvaluation {
  if (input.existingContentHashes.has(input.contentHash)) {
    return {
      checkName: 'SPAM_DUPLICATE_CHECK',
      result: 'DUPLICATE_REPORT',
      riskLevel: 'MEDIUM',
      reasonSummary: 'Laporan dengan judul dan isi identik sudah pernah diajukan sebelumnya.',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  const urls = input.text.match(URL_EXTRACT_RE) ?? [];
  if (urls.length >= 4 || (urls.length >= 2 && new Set(urls).size < urls.length)) {
    return {
      checkName: 'SPAM_DUPLICATE_CHECK',
      result: 'INCONSISTENT_INFO',
      riskLevel: 'MEDIUM',
      reasonSummary: 'Terdeteksi pengulangan tautan berlebihan dalam satu laporan.',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  if (input.recentUserSubmissionsCount >= 5) {
    return {
      checkName: 'SPAM_DUPLICATE_CHECK',
      result: 'INCONSISTENT_INFO',
      riskLevel: 'HIGH',
      reasonSummary: 'Frekuensi pengajuan oleh akun pemohon melampaui ambang wajar dalam 1 jam terakhir.',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    };
  }

  return {
    checkName: 'SPAM_DUPLICATE_CHECK',
    result: 'PASS',
    riskLevel: 'LOW',
    reasonSummary: 'Tidak terdeteksi duplikasi konten atau pola spam.',
    ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
  };
}

/* ---------- D. Privacy & Victim Protection (UU PDP No. 27 Tahun 2022) ---------- */

const PHONE_RE = /(?:\+62|62|0)8[1-9][0-9\s-]{7,12}\b/g;
const NIK_RE = /\b(?:nik|ktp|kk)\s*[:#-]?\s*\d{16}\b|\b\d{16}\b/gi;
const PRECISE_ADDRESS_RE =
  /\b(?:jl\.?|jalan)\s+[a-z0-9\s]{3,40}\s+no\.?\s*\d{1,4}(?:\s*rt\.?\s*\d+\s*\/?\s*rw\.?\s*\d+)?\b/gi;
const LICENSE_PLATE_RE =
  /\b(?:(?:plat|pelat)(?:\s+nomor)?|nopol|no\.?\s*pol(?:isi)?)\s*[:#-]?\s*[a-z]{1,2}\s*\d{1,4}\s*[a-z]{1,3}\b/gi;
const CHILD_OR_VICTIM_IMAGE_RE =
  /\b(?:foto\s+wajah\s+korban|foto\s+anak\s+korban|wajah\s+anak\s+jelas|identitas\s+korban|foto\s+ktp)\b/i;

function evaluatePrivacyCheck(text: string): {
  check: SafetyCheckEvaluation;
  privacyRedactionRequired: boolean;
  redactedText: string;
} {
  const issues: string[] = [];
  let redacted = text;

  const afterPhone = redacted.replace(PHONE_RE, '[NOMOR_TELEPON_DISENSOR]');
  if (afterPhone !== redacted) {
    issues.push('nomor telepon pribadi');
    redacted = afterPhone;
  }
  const afterNik = redacted.replace(NIK_RE, '[DATA_IDENTITAS_DISENSOR]');
  if (afterNik !== redacted) {
    issues.push('nomor identitas (NIK/KTP)');
    redacted = afterNik;
  }
  const afterAddress = redacted.replace(PRECISE_ADDRESS_RE, '[ALAMAT_PRESISI_DISENSOR]');
  if (afterAddress !== redacted) {
    issues.push('alamat rumah presisi');
    redacted = afterAddress;
  }
  const afterPlate = redacted.replace(LICENSE_PLATE_RE, '[PELAT_KENDARAAN_DISENSOR]');
  if (afterPlate !== redacted) {
    issues.push('nomor pelat kendaraan');
    redacted = afterPlate;
  }
  if (CHILD_OR_VICTIM_IMAGE_RE.test(text)) {
    issues.push('indikasi identitas visual korban/anak');
  }

  if (issues.length > 0) {
    return {
      privacyRedactionRequired: true,
      redactedText: redacted,
      check: {
        checkName: 'PRIVACY_CHECK',
        result: 'PRIVACY_REDACTION_REQUIRED',
        riskLevel: 'HIGH',
        reasonSummary: `Terdeteksi data pribadi sensitif sesuai UU PDP No. 27/2022 (${issues.join(', ')}). Wajib penyensoran atau penolakan sebelum publikasi.`,
        ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
      },
    };
  }

  return {
    privacyRedactionRequired: false,
    redactedText: text,
    check: {
      checkName: 'PRIVACY_CHECK',
      result: 'PASS',
      riskLevel: 'LOW',
      reasonSummary: 'Tidak ditemukan kebocoran data pribadi sensitif pada teks laporan.',
      ruleVersion: COMMUNITY_SAFETY_RULE_VERSION,
    },
  };
}

export function runAutomatedSafetyPipeline(input: {
  title: string;
  description: string;
  optionalReferenceUrl?: string;
  evidenceCount?: number;
  existingContentHashes?: Set<string>;
  recentUserSubmissionsCount?: number;
}): SafetyPipelineOutput {
  const combined = `${input.title}\n${input.description}\n${input.optionalReferenceUrl ?? ''}`;
  const contentHash = normalizeCommunityContentHash(input.title, input.description);

  const fundraisingCheck = evaluateFundraisingCheck(combined);
  const misinfoCheck = evaluateMisinformationCheck({
    text: combined,
    hasReferenceUrl: Boolean(input.optionalReferenceUrl?.trim()),
    evidenceCount: input.evidenceCount ?? 0,
  });
  const spamCheck = evaluateSpamAndDuplicateCheck({
    text: combined,
    contentHash,
    existingContentHashes: input.existingContentHashes ?? new Set<string>(),
    recentUserSubmissionsCount: input.recentUserSubmissionsCount ?? 0,
  });
  const privacyEval = evaluatePrivacyCheck(input.description);

  const checks: SafetyCheckEvaluation[] = [
    fundraisingCheck,
    misinfoCheck,
    spamCheck,
    privacyEval.check,
  ];

  let overallRiskLevel: SafetyRiskLevel = 'LOW';
  for (const ch of checks) {
    overallRiskLevel = maxRisk(overallRiskLevel, ch.riskLevel);
  }

  const restrictedQueue = fundraisingCheck.result === 'FUNDRAISING_RESTRICTED';
  const flagForHumanReview =
    restrictedQueue ||
    misinfoCheck.result === 'POTENTIALLY_MISLEADING' ||
    privacyEval.privacyRedactionRequired ||
    spamCheck.riskLevel === 'HIGH';

  return {
    checks,
    overallRiskLevel,
    restrictedQueue,
    flagForHumanReview,
    privacyRedactionRequired: privacyEval.privacyRedactionRequired,
    redactedDescription: privacyEval.redactedText,
    contentHash,
  };
}

/* ---------- Evidence Buffer Inspection (QRIS Markers, Duplicate Image Hash, Privacy Metadata) ---------- */

export interface EvidenceSafetyScanResult {
  validFile: boolean;
  invalidReason?: string;
  sha256: string;
  hasQrisMarker: boolean;
  isDuplicateImage: boolean;
  privacyRedactionRequired: boolean;
  safetySummary: string;
}

export function scanEvidenceBufferForSafety(input: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
  existingHashes?: Set<string>;
}): EvidenceSafetyScanResult {
  const fileCheck = validateEvidenceUpload({
    filename: input.filename,
    mimeType: input.mimeType,
    buffer: input.buffer,
  });
  const sha256 = crypto.createHash('sha256').update(input.buffer ?? Buffer.alloc(0)).digest('hex');

  if (!fileCheck.valid) {
    return {
      validFile: false,
      invalidReason: fileCheck.reason,
      sha256,
      hasQrisMarker: false,
      isDuplicateImage: false,
      privacyRedactionRequired: false,
      safetySummary: fileCheck.reason ?? 'Berkas tidak valid.',
    };
  }

  const asciiSample = input.buffer.toString('latin1').toLowerCase();
  const lowerFilename = input.filename.toLowerCase();

  // Detect EMVCo QRIS payload markers or explicit QRIS filename/embedded text
  const hasQrisMarker =
    asciiSample.includes('00020101') ||
    asciiSample.includes('id.co.qris') ||
    /\bqris\b/i.test(lowerFilename) ||
    /\bqris\b/i.test(asciiSample);

  const isDuplicateImage = Boolean(input.existingHashes?.has(sha256));

  const privacyRedactionRequired =
    /\b(?:ktp|nik|sim|paspor|wajah|anak|pelat|nopol)\b/i.test(lowerFilename) ||
    /\b(?:ktp|nik|wajah korban|foto anak|pelat nomor)\b/i.test(asciiSample);

  const notes: string[] = [];
  if (hasQrisMarker) notes.push('Terdeteksi penanda QRIS pada berkas');
  if (isDuplicateImage) notes.push('Hash gambar identik ditemukan pada laporan lain (duplikat)');
  if (privacyRedactionRequired) notes.push('Indikasi identitas/wajah/anak/pelat pada metadata atau berkas');

  return {
    validFile: true,
    sha256,
    hasQrisMarker,
    isDuplicateImage,
    privacyRedactionRequired,
    safetySummary: notes.length > 0 ? notes.join('; ') : 'Berkas lulus pemeriksaan awal signature & keamanan.',
  };
}
