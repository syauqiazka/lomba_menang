import { NextResponse } from 'next/server';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateDonationStoreFromDb,
  persistDonationStateToDb,
  storePrivateEvidence,
} from '@/lib/donation-store';
import type { PrivateEvidenceRecord } from '@/types/donation';

const VALID_DOC_TYPES = new Set<PrivateEvidenceRecord['documentType']>([
  'IDENTITY_DOC',
  'BENEFICIARY_AUTHORIZATION',
  'LEGAL_REGISTRATION',
  'NEED_PROOF',
]);

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['APPLICANT', 'MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_MULTIPART', message: 'Permintaan harus berupa multipart/form-data.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const applicationId = String(formData.get('applicationId') ?? '').trim();
  const rawDocType = String(formData.get('documentType') ?? '').trim() as PrivateEvidenceRecord['documentType'];
  const fileEntry = formData.get('file');

  if (!applicationId || !VALID_DOC_TYPES.has(rawDocType) || !(fileEntry instanceof File)) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'applicationId, documentType valid, dan berkas (PDF/JPG/PNG/WEBP) wajib disertakan.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const stored = storePrivateEvidence({
    applicationId,
    applicantUserId: auth.session.userId,
    documentType: rawDocType,
    filename: fileEntry.name || 'evidence.bin',
    mimeType: fileEntry.type || 'application/octet-stream',
    buffer,
  });

  if (!stored.ok) {
    return NextResponse.json(
      { error: { code: stored.code, message: stored.message } },
      { status: stored.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistDonationStateToDb();

  return NextResponse.json(
    {
      evidence: {
        id: stored.record.id,
        applicationId: stored.record.applicationId,
        documentType: stored.record.documentType,
        originalFilename: stored.record.originalFilename,
        mimeType: stored.record.mimeType,
        sizeBytes: stored.record.sizeBytes,
        sha256: stored.record.sha256,
        retentionUntil: stored.record.retentionUntil,
        createdAt: stored.record.createdAt,
      },
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
