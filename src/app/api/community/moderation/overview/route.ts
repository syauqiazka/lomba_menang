import { NextResponse } from 'next/server';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import { getCommunityModerationOverview, hydrateCommunityStoreFromDb } from '@/lib/community-store';
import type { CommunityReportCategory, SafetyRiskLevel } from '@/types/community';

const VALID_CATS = new Set<CommunityReportCategory>([
  'DISASTER_CONDITION',
  'INFRASTRUCTURE_DAMAGE',
  'ROAD_ACCESS',
  'EVACUATION_SHELTER',
  'COMMUNITY_NEEDS',
  'PUBLIC_FACILITY',
  'VERIFIED_FIELD_UPDATE',
]);
const VALID_RISKS = new Set<SafetyRiskLevel>(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawCat = searchParams.get('category')?.trim() as CommunityReportCategory | undefined;
  const provinceCode = searchParams.get('province')?.trim() || undefined;
  const rawRisk = searchParams.get('riskLevel')?.trim() as SafetyRiskLevel | undefined;

  await hydrateCommunityStoreFromDb();
  const overview = getCommunityModerationOverview({
    category: rawCat && VALID_CATS.has(rawCat) ? rawCat : undefined,
    provinceCode,
    riskLevel: rawRisk && VALID_RISKS.has(rawRisk) ? rawRisk : undefined,
  });

  return NextResponse.json(overview, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
