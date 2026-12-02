import { NextResponse } from 'next/server';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateCommunityStoreFromDb,
  persistCommunityStateToDb,
  uploadCommunityEvidence,
} from '@/lib/community-store';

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

  const reportId = String(formData.get('reportId') ?? '').trim();
  const fileEntry = formData.get('file');
  if (!reportId || !(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'reportId dan file bukti wajib disertakan.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateCommunityStoreFromDb();

  const buffer = Buffer.from(await fileEntry.arrayBuffer());
  const res = uploadCommunityEvidence({
    reportId,
    submitterUserId: auth.session.userId,
    filename: fileEntry.name || 'evidence.bin',
    mimeType: fileEntry.type || 'application/octet-stream',
    buffer,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistCommunityStateToDb();

  return NextResponse.json(
    {
      evidence: {
        id: res.evidence.id,
        reportId: res.evidence.reportId,
        originalFilename: res.evidence.originalFilename,
        mimeType: res.evidence.mimeType,
        sizeBytes: res.evidence.sizeBytes,
        hasQrisMarker: res.evidence.hasQrisMarker,
        isDuplicateImage: res.evidence.isDuplicateImage,
        privacyRedactionRequired: res.evidence.privacyRedactionRequired,
        isPublicApproved: res.evidence.isPublicApproved,
        safetySummary: res.evidence.safetySummary,
        createdAt: res.evidence.createdAt,
      },
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
