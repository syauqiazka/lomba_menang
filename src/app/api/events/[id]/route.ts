import { NextResponse } from 'next/server';
import { getDisasterEventDetailWithTimeline } from '@/lib/aid-store';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const includeSimulation = searchParams.get('includeSimulation') === '1';

  const detail = await getDisasterEventDetailWithTimeline(id, { includeSimulation });
  if (!detail) {
    return NextResponse.json(
      { error: { code: 'EVENT_NOT_FOUND', message: 'Kejadian bencana tidak ditemukan.' } },
      { status: 404, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  return NextResponse.json(detail, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
