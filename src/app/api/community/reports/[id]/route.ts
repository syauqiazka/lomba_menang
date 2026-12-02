import { NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/donation-auth';
import { getPublicCommunityReportDetail, hydrateCommunityStoreFromDb } from '@/lib/community-store';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await hydrateCommunityStoreFromDb();
  const { id } = await context.params;
  const session = getSessionFromRequest(request);
  const res = getPublicCommunityReportDetail(id, session);

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(
    {
      report: res.detail,
      moderationStatus: res.moderationStatus,
      isOwnerOrStaffPreview: res.isOwnerOrStaffPreview,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
