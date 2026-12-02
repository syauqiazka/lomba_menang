import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  hydrateDonationStoreFromDb,
  persistDonationStateToDb,
  submitCampaignComplaint,
} from '@/lib/donation-store';

const ReportSchema = z.object({
  campaignId: z.string().min(3).max(64),
  category: z.enum([
    'SUSPECTED_FRAUD',
    'IMPERSONATION',
    'MISLEADING_CLAIMS',
    'UNAUTHORIZED_FUNDRAISING',
    'INCORRECT_DESTINATION',
    'PRIVACY_VIOLATION',
  ]),
  description: z.string().min(10).max(1500),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = ReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Kategori laporan dan deskripsi (min 10 karakter) wajib diisi.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();

  const res = submitCampaignComplaint({
    campaignId: parsed.data.campaignId,
    category: parsed.data.category,
    description: parsed.data.description,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistDonationStateToDb();

  return NextResponse.json(
    { complaint: res.complaint },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
