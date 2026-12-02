import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  decideCommunityAppeal,
  hydrateCommunityStoreFromDb,
  persistCommunityStateToDb,
} from '@/lib/community-store';

const AppealDecisionSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'ACCEPTED', 'REJECTED']),
  decisionNotes: z.string().min(5).max(800),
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

  const parsed = AppealDecisionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Keputusan banding dan catatan wajib diisi.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateCommunityStoreFromDb();

  const res = decideCommunityAppeal({
    appealId: id,
    moderatorId: auth.session.userId,
    moderatorRole: auth.session.role,
    status: parsed.data.status,
    decisionNotes: parsed.data.decisionNotes,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistCommunityStateToDb();

  return NextResponse.json(
    { appeal: res.appeal },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
