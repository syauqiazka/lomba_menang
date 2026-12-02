import { NextResponse } from 'next/server';
import { getAidEvidenceForDownload } from '@/lib/aid-store';
import { getSessionFromRequest } from '@/lib/session-auth';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = getSessionFromRequest(request);
  const res = await getAidEvidenceForDownload(session, id);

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
      'Content-Length': String(res.bytes.length),
      'Content-Disposition': `attachment; filename="${res.record.fileName.replace(/"/g, '')}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
    },
  });
}
