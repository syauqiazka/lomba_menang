import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  adminUpdatePlatform,
  hydrateDonationStoreFromDb,
  persistDonationStateToDb,
} from '@/lib/donation-store';

const PlatformPatchSchema = z.object({
  verificationStatus: z
    .enum(['PENDING_REVIEW', 'APPROVED', 'SUSPENDED', 'REJECTED', 'EXPIRED'])
    .optional(),
  legalReviewStatus: z.enum(['PENDING', 'IN_REVIEW', 'CLEARED', 'BLOCKED']).optional(),
  apiAvailability: z
    .enum(['NONE', 'PRIVATE_B2B_ONLY', 'DOCUMENTED_SANDBOX', 'DOCUMENTED_PUBLIC'])
    .optional(),
  apiAuthorizationStatus: z
    .enum(['NOT_AUTHORIZED', 'SANDBOX_AUTHORIZED', 'PRODUCTION_AUTHORIZED', 'REVOKED'])
    .optional(),
  partnershipStatus: z.string().min(2).max(120).optional(),
  reason: z.string().min(5).max(800),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['ADMIN']);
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
      { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = PlatformPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: 'Parameter pembaruan platform tidak valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();

  try {
    const updated = adminUpdatePlatform({
      platformId: id,
      actorId: auth.session.userId,
      actorRole: auth.session.role,
      ...parsed.data,
    });
    await persistDonationStateToDb();
    return NextResponse.json(
      { platform: updated },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal memperbarui platform.';
    const status = msg.includes('PLATFORM_NOT_FOUND') ? 404 : 400;
    return NextResponse.json(
      { error: { code: 'PLATFORM_UPDATE_FAILED', message: msg } },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
