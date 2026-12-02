import { NextResponse } from 'next/server';
import { uploadAidEvidence } from '@/lib/aid-store';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/session-auth';
import type { AidEvidencePrivacy, AidTargetType } from '@/types/aid';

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
      { error: { code: 'INVALID_FORM_DATA', message: 'Unggahan bukti wajib berformat multipart/form-data.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const targetType = formData.get('targetType')?.toString().trim() as AidTargetType | undefined;
  const targetId = formData.get('targetId')?.toString().trim() ?? '';
  const evidenceType = formData.get('evidenceType')?.toString().trim() ?? 'DOKUMEN_LAPANGAN';
  const description = formData.get('description')?.toString().trim() || undefined;
  const privacyRaw = formData.get('privacyLevel')?.toString().trim();
  const privacyLevel: AidEvidencePrivacy =
    privacyRaw === 'PUBLIC_REDACTED' ? 'PUBLIC_REDACTED' : 'RESTRICTED_VERIFIER';
  const file = formData.get('file');

  if (targetType !== 'AID_NEED' && targetType !== 'AID_DELIVERY') {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'targetType harus AID_NEED atau AID_DELIVERY.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!targetId) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'targetId wajib diisi.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: { code: 'FILE_REQUIRED', message: 'Berkas bukti wajib dilampirkan.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const res = await uploadAidEvidence({
    targetType,
    targetId,
    evidenceType,
    description,
    privacyLevel,
    filename: file.name,
    mimeType: file.type,
    buffer,
    uploadedByUserId: auth.session.userId,
    uploaderRole: auth.session.role,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    { ok: true, evidence: res.evidence },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
