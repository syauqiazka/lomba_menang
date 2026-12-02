import { NextResponse } from 'next/server';
import { getAidMapGeoJson } from '@/lib/aid-store';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const includeSimulation = searchParams.get('includeSimulation') === '1';
  const geojson = await getAidMapGeoJson({ includeSimulation });
  return NextResponse.json(geojson, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
