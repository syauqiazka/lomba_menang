import { NextResponse } from 'next/server';
import { hydrateDonationStoreFromDb, listPublicCampaigns } from '@/lib/donation-store';
import type { ApplicantType, CampaignPublicStatus } from '@/types/donation';

const VALID_APPLICANTS = new Set<ApplicantType>([
  'OFFICIAL_ORGANIZATION',
  'COMMUNITY_GROUP',
  'INDIVIDUAL',
]);
const VALID_STATUSES = new Set<CampaignPublicStatus>([
  'ACTIVE',
  'PAUSED',
  'SUSPENDED',
  'EXPIRED',
  'ARCHIVED',
]);

export async function GET(request: Request) {
  await hydrateDonationStoreFromDb();
  const { searchParams } = new URL(request.url);
  const province = searchParams.get('province')?.trim() || undefined;
  const rawType = searchParams.get('applicantType')?.trim() as ApplicantType | undefined;
  const rawStatus = searchParams.get('status')?.trim() as CampaignPublicStatus | undefined;
  const platformId = searchParams.get('platformId')?.trim() || undefined;
  const context = searchParams.get('context')?.trim() || undefined;

  const campaigns = listPublicCampaigns({
    province,
    applicantType: rawType && VALID_APPLICANTS.has(rawType) ? rawType : undefined,
    status: rawStatus && VALID_STATUSES.has(rawStatus) ? rawStatus : undefined,
    platformId,
    context,
  });

  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      totalCount: campaigns.length,
      campaigns,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
