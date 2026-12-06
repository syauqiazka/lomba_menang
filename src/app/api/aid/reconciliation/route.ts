import { NextResponse } from 'next/server';
import { getReconciliationOverview } from '@/lib/aid-store';
import type { AidCategory } from '@/types/aid';

const VALID_CATEGORIES = new Set<AidCategory>([
  'FOOD',
  'CLEAN_WATER',
  'SHELTER',
  'MEDICAL',
  'SANITATION',
  'CLOTHING',
  'LOGISTICS',
  'ACCESS_EQUIPMENT',
  'OTHER',
]);

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const eventId = searchParams.get('eventId')?.trim() || undefined;
  const regionCode = searchParams.get('regionCode')?.trim() || undefined;
  const rawCat = searchParams.get('category')?.trim() as AidCategory | undefined;
  const includeSimulation = searchParams.get('includeSimulation') === '1';

  const summary = await getReconciliationOverview({
    eventId,
    regionCode,
    category: rawCat && VALID_CATEGORIES.has(rawCat) ? rawCat : undefined,
    includeSimulation,
  });

  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      includeSimulation,
      reconciliation: summary,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=120',
      },
    }
  );
}
