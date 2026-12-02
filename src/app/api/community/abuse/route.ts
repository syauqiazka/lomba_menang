import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateCommunityStoreFromDb,
  persistCommunityStateToDb,
  submitCommunityAbuseReport,
} from '@/lib/community-store';

const AbuseSchema = z.object({
  reportId: z.string().min(3).max(64),
  category: z.enum([
    'PERSONAL_FUNDRAISING',
    'FRAUDULENT_CLAIM',
    'DELIBERATE_MISINFORMATION',
    'HARASSMENT',
    'VICTIM_IDENTITY_EXPOSURE',
    'REPEATED_SPAM',
    'MALICIOUS_LINK',
  ]),
  description: z.string().min(10).max(1200),
});

export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['APPLICANT', 'MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = AbuseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Kategori dan uraian pelanggaran wajib diisi.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateCommunityStoreFromDb();

  const res = submitCommunityAbuseReport({
    reportId: parsed.data.reportId,
    reporterUserId: auth.session.userId,
    category: parsed.data.category,
    description: parsed.data.description,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistCommunityStateToDb();

  return NextResponse.json(
    { abuseReport: res.abuseReport },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
