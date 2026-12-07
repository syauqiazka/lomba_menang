import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createAidDelivery, listAidDeliveriesPaginated } from '@/lib/aid-store';
import { safeRevalidateTag } from '@/lib/cache-invalidation';
import {
  extractIdempotencyKey,
  getIdempotentReplay,
  storeIdempotentResponse,
} from '@/lib/idempotency';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/session-auth';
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

const CreateAidDeliverySchema = z.object({
  disasterEventId: z.string().trim().min(3).max(80),
  regionCode: z.string().trim().min(2).max(12),
  regionName: z.string().trim().min(2).max(120),
  category: z.enum([
    'FOOD',
    'CLEAN_WATER',
    'SHELTER',
    'MEDICAL',
    'SANITATION',
    'CLOTHING',
    'LOGISTICS',
    'ACCESS_EQUIPMENT',
    'OTHER',
  ]),
  itemName: z.string().trim().min(2).max(120),
  quantity: z.number().finite().positive().max(10_000_000),
  unit: z.string().trim().min(1).max(32),
  deliveryStage: z.enum(['PLEDGED', 'IN_TRANSIT', 'CONFIRMED_RECEIVED']),
  deliveryDate: z.string().trim().min(4).max(64),
  receivedDate: z.string().trim().max(64).optional(),
  recipientDescription: z.string().trim().min(8).max(800),
  providerName: z.string().trim().min(2).max(160),
  sourceUrl: z.string().trim().url().max(600).optional(),
  isSimulation: z.boolean().optional(),
  clientSubmissionId: z.string().trim().min(8).max(128).optional(),
});

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope')?.trim();
  const eventId = searchParams.get('eventId')?.trim() || undefined;
  const regionCode = searchParams.get('regionCode')?.trim() || undefined;
  const rawCategory = searchParams.get('category')?.trim() as AidCategory | undefined;
  const includeSimulation = searchParams.get('includeSimulation') === '1';
  const page = parsePositiveInt(searchParams.get('page'), 1);
  const limit = Math.min(50, parsePositiveInt(searchParams.get('limit'), 20));

  if (scope === 'mine') {
    const session = getSessionFromRequest(request);
    const auth = assertAuthorizedRole(session, ['APPLICANT', 'MODERATOR', 'ADMIN']);
    if (!auth.ok) {
      return NextResponse.json(
        { error: { code: auth.code, message: auth.message } },
        { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const res = await listAidDeliveriesPaginated({
      eventId,
      regionCode,
      category: rawCategory && VALID_CATEGORIES.has(rawCategory) ? rawCategory : undefined,
      reportedByUserId: auth.session.userId,
      includeSimulation: true,
      page,
      limit,
    });
    return NextResponse.json(
      { deliveries: res.items, pagination: res.pagination },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const res = await listAidDeliveriesPaginated({
    eventId,
    regionCode,
    category: rawCategory && VALID_CATEGORIES.has(rawCategory) ? rawCategory : undefined,
    onlyVerified: true,
    includeSimulation,
    page,
    limit,
  });

  return NextResponse.json(
    { deliveries: res.items, pagination: res.pagination },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['APPLICANT', 'MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = CreateAidDeliverySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? 'Data penyaluran bantuan tidak valid.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const idempotencyKey = extractIdempotencyKey(request, parsed.data.clientSubmissionId);
  const replayed = getIdempotentReplay({
    userId: auth.session.userId,
    endpoint: 'POST:/api/aid/deliveries',
    key: idempotencyKey,
  });
  if (replayed) {
    return NextResponse.json(replayed.body, {
      status: replayed.status,
      headers: {
        'Cache-Control': 'no-store',
        'X-Idempotency-Replayed': 'true',
      },
    });
  }

  const res = await createAidDelivery({
    ...parsed.data,
    reportedByUserId: auth.session.userId,
    reportedByName: auth.session.displayName,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const responseBody = { ok: true, delivery: res.delivery };
  storeIdempotentResponse({
    userId: auth.session.userId,
    endpoint: 'POST:/api/aid/deliveries',
    key: idempotencyKey,
    status: 201,
    body: responseBody,
  });
  safeRevalidateTag('aid-data');

  return NextResponse.json(
    responseBody,
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
