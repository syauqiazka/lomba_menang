import { NextResponse } from 'next/server';
import { listDisasterEventsWithSummary } from '@/lib/aid-store';

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = parsePositiveInt(searchParams.get('page'), 1);
  const limit = Math.min(50, parsePositiveInt(searchParams.get('limit'), 20));
  const includeSimulation = searchParams.get('includeSimulation') === '1';

  const result = await listDisasterEventsWithSummary({
    includeSimulation,
    page,
    limit,
  });

  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      includeSimulation,
      ...result,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
      },
    }
  );
}
