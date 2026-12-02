import { NextResponse } from 'next/server';
import { getApprovedCommunityMapGeoJson, hydrateCommunityStoreFromDb } from '@/lib/community-store';

export async function GET() {
  await hydrateCommunityStoreFromDb();
  const geojson = getApprovedCommunityMapGeoJson();
  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      sourcePolicy: 'COMMUNITY_REPORTS_SEPARATE_GENERAL_LOCATION_ONLY',
      geojson,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
