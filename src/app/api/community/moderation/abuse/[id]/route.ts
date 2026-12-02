import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateCommunityStoreFromDb,
  persistCommunityStateToDb,
  resolveCommunityAbuseReport,
} from '@/lib/community-store';

const AbuseResolveSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'RESOLVED_VALID', 'DISMISSED']),
  resolutionNotes: z.string().min(5).max(800),
  flagOrArchiveReport: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['MODERATOR', 'ADMIN']);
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

  const parsed = AbuseResolveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Status dan catatan penyelesaian wajib diisi.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateCommunityStoreFromDb();

  const res = resolveCommunityAbuseReport({
    abuseReportId: id,
    moderatorId: auth.session.userId,
    moderatorRole: auth.session.role,
    status: parsed.data.status,
    resolutionNotes: parsed.data.resolutionNotes,
    flagOrArchiveReport: parsed.data.flagOrArchiveReport,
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
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
