import { NextResponse } from 'next/server';
import { z } from 'zod';
import { assertAuthorizedRole, getSessionFromRequest } from '@/lib/donation-auth';
import {
  hydrateDonationStoreFromDb,
  listApplicationsForApplicant,
  persistDonationStateToDb,
  submitCampaignApplication,
} from '@/lib/donation-store';

const ApplicationSubmitSchema = z.object({
  applicantType: z.enum(['OFFICIAL_ORGANIZATION', 'COMMUNITY_GROUP', 'INDIVIDUAL']),
  organizationId: z.string().max(64).optional(),
  organizationLegalName: z.string().max(160).optional(),
  organizationRegNumber: z.string().max(120).optional(),
  groupName: z.string().max(160).optional(),
  authorizedRepresentative: z.string().min(2).max(120),
  title: z.string().min(5).max(160),
  description: z.string().min(20).max(3000),
  purpose: z.string().min(10).max(800),
  disasterContext: z.string().min(3).max(160),
  beneficiaryDescription: z.string().min(10).max(1000),
  relationshipToBeneficiaries: z.string().min(5).max(600),
  provinceCode: z.string().max(10).optional(),
  regencyCode: z.string().max(10).optional(),
  externalPlatformId: z.string().min(2).max(64),
  externalCampaignUrl: z.string().url().max(600),
  campaignExpiresAt: z.string().min(4).max(64),
  accountabilityPlan: z.string().min(10).max(1200),
  legalBasisNotes: z.string().max(800).optional(),
  acceptedDisclosures: z.literal(true),
});

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  const auth = assertAuthorizedRole(session, ['APPLICANT', 'MODERATOR', 'ADMIN']);
  if (!auth.ok) {
    return NextResponse.json(
      { error: { code: auth.code, message: auth.message } },
      { status: auth.status, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();
  const applications = listApplicationsForApplicant(auth.session.userId);
  return NextResponse.json(
    { applications },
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

  const parsed = ApplicationSubmitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data pengajuan belum lengkap atau pernyataan kepatuhan belum disetujui.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const data = parsed.data;
  if (data.applicantType === 'OFFICIAL_ORGANIZATION' && !data.organizationLegalName?.trim()) {
    return NextResponse.json(
      {
        error: {
          code: 'MISSING_ORGANIZATION_LEGAL_NAME',
          message: 'Nama legal organisasi wajib diisi untuk pemohon organisasi resmi.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (data.applicantType === 'COMMUNITY_GROUP' && !data.groupName?.trim()) {
    return NextResponse.json(
      {
        error: {
          code: 'MISSING_GROUP_NAME',
          message: 'Nama kelompok komunitas/relawan wajib diisi.',
        },
      },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await hydrateDonationStoreFromDb();

  const result = submitCampaignApplication({
    applicantUserId: auth.session.userId,
    applicantType: data.applicantType,
    organizationId: data.organizationId,
    organizationLegalName: data.organizationLegalName,
    organizationRegNumber: data.organizationRegNumber,
    groupName: data.groupName,
    authorizedRepresentative: data.authorizedRepresentative,
    title: data.title,
    description: data.description,
    purpose: data.purpose,
    disasterContext: data.disasterContext,
    beneficiaryDescription: data.beneficiaryDescription,
    relationshipToBeneficiaries: data.relationshipToBeneficiaries,
    provinceCode: data.provinceCode,
    regencyCode: data.regencyCode,
    externalPlatformId: data.externalPlatformId,
    externalCampaignUrl: data.externalCampaignUrl,
    campaignExpiresAt: data.campaignExpiresAt,
    accountabilityPlan: data.accountabilityPlan,
    legalBasisNotes: data.legalBasisNotes,
  });

  if (!result.ok) {
    return NextResponse.json(
      { error: { code: result.code, message: result.message } },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  await persistDonationStateToDb();

  return NextResponse.json(
    { application: result.application },
    { status: 201, headers: { 'Cache-Control': 'no-store' } }
  );
}
