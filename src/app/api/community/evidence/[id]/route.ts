import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/donation-auth';
import { getCommunityEvidenceForDownloadWithDb } from '@/lib/community-store';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = getSessionFromRequest(request);
  const res = await getCommunityEvidenceForDownloadWithDb(session, id);

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return new NextResponse(new Uint8Array(res.bytes), {
    status: 200,
    headers: {
      'Content-Type': res.record.mimeType,
      'Content-Disposition': `inline; filename="${res.record.originalFilename}"`,
      'Cache-Control': res.record.isPublicApproved ? 'public, max-age=300' : 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Referrer-Policy': 'no-referrer',
    },
  });
}
