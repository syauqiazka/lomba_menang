import { NextResponse } from 'next/server';
import { listPlatformsPublic } from '@/lib/donation-store';

export async function GET() {
  const platforms = listPlatformsPublic();
  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      platforms,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
