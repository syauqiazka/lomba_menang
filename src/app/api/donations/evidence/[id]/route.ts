import { NextResponse } from 'next/server';
import { assertEvidenceAccess, getSessionFromRequest } from '@/lib/donation-auth';
import {
  getPrivateEvidenceRecord,
  hydrateDonationStoreFromDb,
  readPrivateEvidenceBytesWithDb,
} from '@/lib/donation-store';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await hydrateDonationStoreFromDb();
  const { id } = await context.params;
  const session = getSessionFromRequest(request);
  const record = getPrivateEvidenceRecord(id);

  if (!record) {
    // Still enforce auth first so unauthenticated probes get 401 consistently
    if (!session) {
      return NextResponse.json(
        { error: { code: 'AUTHENTICATION_REQUIRED', message: 'Autentikasi diperlukan.' } },
        { status: 401, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    return NextResponse.json(
      { error: { code: 'NOT_FOUND', message: 'Dokumen bukti tidak ditemukan.' } },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const access = assertEvidenceAccess(session, record);
  if (!access.ok) {
    return NextResponse.json(
      { error: { code: access.code, message: access.message } },
      { status: access.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const bytes = await readPrivateEvidenceBytesWithDb(record);
  if (!bytes) {
    return NextResponse.json(
      { error: { code: 'EVIDENCE_BYTES_MISSING', message: 'Berkas fisik tidak tersedia.' } },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return new NextResponse(new Uint8Array(bytes), {
    status: 200,
    headers: {
      'Content-Type': record.mimeType,
      'Content-Disposition': `attachment; filename="${record.originalFilename}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Referrer-Policy': 'no-referrer',
    },
  });
}
