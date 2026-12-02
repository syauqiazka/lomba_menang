export const MAX_EVIDENCE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'application/pdf']);

function matchesMagicHeader(mimeType: string, buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  return false;
}

export function validateEvidenceUpload(input: {
  filename: string;
  mimeType: string;
  buffer: Buffer;
}): { valid: boolean; reason?: string; sanitizedFilename?: string } {
  const filename = input.filename?.trim() ?? '';
  if (!filename || filename.length > 160 || filename.includes('\0') || filename.includes('..')) {
    return { valid: false, reason: 'Nama berkas bukti tidak valid atau berisiko.' };
  }

  const mimeType = input.mimeType?.trim().toLowerCase() ?? '';
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return {
      valid: false,
      reason: 'Tipe berkas tidak diizinkan. Gunakan JPEG, PNG, atau PDF.',
    };
  }

  if (!Buffer.isBuffer(input.buffer) || input.buffer.length === 0) {
    return { valid: false, reason: 'Berkas bukti kosong atau tidak dapat dibaca.' };
  }

  if (input.buffer.length > MAX_EVIDENCE_UPLOAD_BYTES) {
    return {
      valid: false,
      reason: 'Ukuran berkas melebihi batas maksimum 5 MB.',
    };
  }

  if (!matchesMagicHeader(mimeType, input.buffer)) {
    return {
      valid: false,
      reason: 'Isi berkas (magic bytes) tidak cocok dengan tipe MIME yang dideklarasikan.',
    };
  }

  const sanitizedFilename = filename
    .replace(/[/\\]/g, '_')
    .replace(/[^a-zA-Z0-9._-]/g, '_');

  return { valid: true, sanitizedFilename };
}
