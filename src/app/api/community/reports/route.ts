import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateCommunityStoreFromDb,
  listCommunityReportsForUser,
  listPublicCommunityReports,
  persistCommunityStateToDb,
  submitCommunityReport,
} from '@/lib/community-store';
import type { CommunityReportCategory } from '@/types/community';

const VALID_CATEGORIES = new Set<CommunityReportCategory>([
  'DISASTER_CONDITION',
  'INFRASTRUCTURE_DAMAGE',
  'ROAD_ACCESS',
  'EVACUATION_SHELTER',
  'COMMUNITY_NEEDS',
  'PUBLIC_FACILITY',
  'VERIFIED_FIELD_UPDATE',
]);

const SubmitCommunityReportSchema = z.object({
  category: z.enum([
    'DISASTER_CONDITION',
    'INFRASTRUCTURE_DAMAGE',
    'ROAD_ACCESS',
    'EVACUATION_SHELTER',
    'COMMUNITY_NEEDS',
    'PUBLIC_FACILITY',
    'VERIFIED_FIELD_UPDATE',
  ]),
  title: z.string().min(5).max(160),
  description: z.string().min(15).max(3000),
  provinceCode: z.string().min(2).max(6),
  provinceName: z.string().min(2).max(100),
  regencyName: z.string().min(2).max(100),
  districtName: z.string().max(100).optional(),
  villageName: z.string().max(100).optional(),
  observedAt: z.string().max(64).optional(),
  optionalReferenceUrl: z.string().max(600).optional(),
  claims: z.array(z.string().min(3).max(300)).max(5).optional(),
  honestyConfirmed: z.literal(true),
});

export async function GET(request: Request) {
  await hydrateCommunityStoreFromDb();
  const { searchParams } = new URL(request.url);
  const scope = searchParams.get('scope')?.trim();

  if (scope === 'mine') {
    const session = getSessionFromRequest(request);
    const auth = assertAuthorizedRole(session, ['APPLICANT', 'MODERATOR', 'ADMIN']);
    if (!auth.ok) {
      return NextResponse.json(
        { error: { code: auth.code, message: auth.message } },
        { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const reports = listCommunityReportsForUser(auth.session.userId);
    return NextResponse.json(
      { reports },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const rawCategory = searchParams.get('category')?.trim() as CommunityReportCategory | undefined;
  const provinceCode = searchParams.get('province')?.trim() || undefined;
  const reports = listPublicCommunityReports({
    category: rawCategory && VALID_CATEGORIES.has(rawCategory) ? rawCategory : undefined,
    provinceCode,
  });

  return NextResponse.json(
    {
      updatedAt: new Date().toISOString(),
      sourcePolicy: 'COMMUNITY_SEPARATE_FROM_OFFICIAL_DATA',
      totalCount: reports.length,
      reports,
    },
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: { code: 'INVALID_JSON', message: 'Body permintaan harus berupa JSON valid.' } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const parsed = SubmitCommunityReportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data laporan belum lengkap atau konfirmasi kejujuran belum dicentang.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateCommunityStoreFromDb();

  const res = submitCommunityReport({
    submitterUserId: auth.session.userId,
    submitterRole: auth.session.role,
    ...parsed.data,
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: { code: res.code, message: res.message } },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistCommunityStateToDb();

  return NextResponse.json(
    {
      report: {
        id: res.report.id,
        category: res.report.category,
        title: res.report.title,
        moderationStatus: res.report.moderationStatus,
        verificationLabel: res.report.verificationLabel,
        overallRiskLevel: res.report.overallRiskLevel,
        restrictedQueue: res.report.restrictedQueue,
        submittedAt: res.report.submittedAt,
      },
      safetyChecks: res.safetyChecks,
    },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
