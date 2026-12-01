import { describe, it, expect, beforeEach } from 'vitest';
import {
  attemptAuditMutation,
  listPublicCampaigns,
  recordVerificationCheck,
  resetDonationStoreForTests,
  resolveCampaignComplaint,
  storePrivateEvidence,
  submitCampaignApplication,
  submitCampaignComplaint,
  transitionApplicationStatus,
} from '@/lib/donation-store';
import { getRequiredVerificationCategories as getCats } from '@/lib/donation-policy';
import { createSignedSessionToken } from '@/lib/donation-auth';
import { GET as evidenceGet } from '@/app/api/donations/evidence/[id]/route';
import { PATCH as platformPatch } from '@/app/api/moderation/platforms/[id]/route';
import { PATCH as appModerationPatch } from '@/app/api/moderation/applications/[id]/route';

const PDF_MAGIC = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');

describe('Donation Workflows — Applicant Eligibility, Privacy & Authorization', () => {
  beforeEach(() => {
    resetDonationStoreForTests();
  });

  it('Applicant eligibility: supports Official Org, Community Group, and Individual with strict gating & blocks self-approval', () => {
    // 1. Official organization application
    const orgApp = submitCampaignApplication({
      applicantUserId: 'usr_org',
      applicantType: 'OFFICIAL_ORGANIZATION',
      organizationLegalName: 'Yayasan Kemanusiaan Nusantara',
      organizationRegNumber: 'AHU-0001',
      authorizedRepresentative: 'Dewi Sartika',
      title: 'Respon Darurat Banjir Sumatra',
      description: 'Penyediaan paket sanitasi, air bersih, dan selimut bagi warga terdampak banjir.',
      purpose: 'Bantuan kemanusiaan posko banjir.',
      disasterContext: 'Banjir Sumatra 2026',
      beneficiaryDescription: '300 KK terdampak banjir.',
      relationshipToBeneficiaries: 'Penyaluran melalui relawan cabang resmi.',
      externalPlatformId: 'plat_pmi',
      externalCampaignUrl: 'https://pmi.or.id/banjir-sumatra',
      campaignExpiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      accountabilityPlan: 'Laporan penyaluran berkala.',
      legalBasisNotes: 'Izin PUB Kemensos.',
    });
    expect(orgApp.ok).toBe(true);

    // 2. Community group application
    const grpApp = submitCampaignApplication({
      applicantUserId: 'usr_grp',
      applicantType: 'COMMUNITY_GROUP',
      groupName: 'Relawan Siaga Desa Sikka',
      authorizedRepresentative: 'Yohanes',
      title: 'Dapur Umum Pengungsi Gempa Sikka',
      description: 'Pengadaan bahan pangan pokok dan air bersih untuk posko pengungsi warga.',
      purpose: 'Dapur umum warga terdampak gempa.',
      disasterContext: 'Gempa Flores NTT 2026',
      beneficiaryDescription: '90 KK penyintas gempa.',
      relationshipToBeneficiaries: 'Warga dan pengurus posko desa terdampak.',
      externalPlatformId: 'plat_baznas',
      externalCampaignUrl: 'https://baznas.go.id/tanggap-bencana-ntt',
      campaignExpiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      accountabilityPlan: 'Berita acara serah terima ke RT/RW.',
    });
    expect(grpApp.ok).toBe(true);

    // 3. Individual application — must NOT publish when identity/beneficiary/legal checks are incomplete
    const indApp = submitCampaignApplication({
      applicantUserId: 'usr_ind',
      applicantType: 'INDIVIDUAL',
      authorizedRepresentative: 'Budi Santoso',
      title: 'Bantuan Alat Sekolah Anak Terdampak Longsor',
      description: 'Pengadaan tas, buku, dan seragam sekolah bagi anak terdampak longsor di Sumedang.',
      purpose: 'Pemulihan pendidikan dasar pasca-longsor.',
      disasterContext: 'Longsor Sumedang',
      beneficiaryDescription: '45 siswa sekolah dasar terdampak longsor.',
      relationshipToBeneficiaries: 'Guru sekolah setempat yang ditunjuk komite sekolah.',
      externalPlatformId: 'plat_pmi',
      externalCampaignUrl: 'https://pmi.or.id/pendidikan-sumedang',
      campaignExpiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      accountabilityPlan: 'Dokumentasi penyerahan ke kepala sekolah.',
    });
    expect(indApp.ok).toBe(true);
    if (!indApp.ok) return;

    // Attempting self-approval is strictly rejected
    const selfCheck = recordVerificationCheck({
      applicationId: indApp.application.id,
      reviewerId: 'usr_ind',
      reviewerRole: 'MODERATOR',
      verificationCategory: 'APPLICANT_IDENTITY',
      decision: 'PASSED',
    });
    expect(selfCheck.ok).toBe(false);
    if (!selfCheck.ok) expect(selfCheck.code).toBe('SELF_APPROVAL_FORBIDDEN');

    const selfApprove = transitionApplicationStatus({
      applicationId: indApp.application.id,
      reviewerId: 'usr_ind',
      reviewerRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Self approval attempt',
    });
    expect(selfApprove.ok).toBe(false);
    if (!selfApprove.ok) expect(selfApprove.code).toBe('SELF_APPROVAL_FORBIDDEN');

    // Missing identity evidence & missing beneficiary authorization & unresolved legal review block approval
    const missingEvidenceAttempt = transitionApplicationStatus({
      applicationId: indApp.application.id,
      reviewerId: 'mod_reviewer',
      reviewerRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Attempt premature approval',
    });
    expect(missingEvidenceAttempt.ok).toBe(false);
    if (!missingEvidenceAttempt.ok) {
      expect(missingEvidenceAttempt.message).toContain('Bukti identitas privat wajib');
      expect(missingEvidenceAttempt.message).toContain('Bukti otorisasi penerima manfaat');
      expect(missingEvidenceAttempt.message).toContain('LEGAL_ELIGIBILITY');
    }

    // Upload private evidence, pass all categories EXCEPT LEGAL_ELIGIBILITY -> still blocked!
    storePrivateEvidence({
      applicationId: indApp.application.id,
      applicantUserId: 'usr_ind',
      documentType: 'IDENTITY_DOC',
      filename: 'id-budi.pdf',
      mimeType: 'application/pdf',
      buffer: PDF_MAGIC,
    });
    storePrivateEvidence({
      applicationId: indApp.application.id,
      applicantUserId: 'usr_ind',
      documentType: 'BENEFICIARY_AUTHORIZATION',
      filename: 'surat-komite.pdf',
      mimeType: 'application/pdf',
      buffer: PDF_MAGIC,
    });

    const cats = getCats('INDIVIDUAL');
    for (const cat of cats) {
      if (cat === 'LEGAL_ELIGIBILITY') continue;
      recordVerificationCheck({
        applicationId: indApp.application.id,
        reviewerId: 'mod_reviewer',
        reviewerRole: 'MODERATOR',
        verificationCategory: cat,
        decision: 'PASSED',
      });
    }

    const unresolvedLegalAttempt = transitionApplicationStatus({
      applicationId: indApp.application.id,
      reviewerId: 'mod_reviewer',
      reviewerRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Legal unresolved',
    });
    expect(unresolvedLegalAttempt.ok).toBe(false);
    if (!unresolvedLegalAttempt.ok) {
      expect(unresolvedLegalAttempt.message).toContain('LEGAL_ELIGIBILITY');
    }

    // Complete legal eligibility -> now eligible and published
    recordVerificationCheck({
      applicationId: indApp.application.id,
      reviewerId: 'mod_reviewer',
      reviewerRole: 'MODERATOR',
      verificationCategory: 'LEGAL_ELIGIBILITY',
      decision: 'PASSED',
    });

    const approved = transitionApplicationStatus({
      applicationId: indApp.application.id,
      reviewerId: 'mod_reviewer',
      reviewerRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Seluruh 14 pos verifikasi terpenuhi.',
    });
    expect(approved.ok).toBe(true);
    expect(listPublicCampaigns()).toHaveLength(1);
  });

  it('Privacy & authorization: blocks public/IDOR document access, unauthorized approvals, and audit log tampering', async () => {
    const appRes = submitCampaignApplication({
      applicantUserId: 'usr_alice',
      applicantType: 'INDIVIDUAL',
      authorizedRepresentative: 'Alice',
      title: 'Bantuan Medis Warga Terdampak',
      description: 'Pengadaan perlengkapan P3K dan obat dasar di posko kesehatan desa.',
      purpose: 'Layanan kesehatan darurat warga.',
      disasterContext: 'Banjir Kalimantan',
      beneficiaryDescription: '60 warga posko kesehatan.',
      relationshipToBeneficiaries: 'Tenaga medis posko desa.',
      externalPlatformId: 'plat_pmi',
      externalCampaignUrl: 'https://pmi.or.id/kesehatan-kalimantan',
      campaignExpiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      accountabilityPlan: 'Laporan puskesmas setempat.',
    });
    if (!appRes.ok) throw new Error('Expected appRes ok');

    const evRes = storePrivateEvidence({
      applicationId: appRes.application.id,
      applicantUserId: 'usr_alice',
      documentType: 'IDENTITY_DOC',
      filename: 'ktp-alice.pdf',
      mimeType: 'application/pdf',
      buffer: PDF_MAGIC,
    });
    if (!evRes.ok) throw new Error('Expected evRes ok');

    // 1. Public unauthenticated access to identity document -> 401
    const unauthDownload = await evidenceGet(
      new Request(`http://localhost/api/donations/evidence/${evRes.record.id}`),
      { params: Promise.resolve({ id: evRes.record.id }) }
    );
    expect(unauthDownload.status).toBe(401);

    // 2. Another applicant attempting IDOR download -> 403
    const bobToken = createSignedSessionToken({
      userId: 'usr_bob',
      displayName: 'Bob',
      role: 'APPLICANT',
    });
    const idorDownload = await evidenceGet(
      new Request(`http://localhost/api/donations/evidence/${evRes.record.id}`, {
        headers: { cookie: `bismillah_session=${bobToken}` },
      }),
      { params: Promise.resolve({ id: evRes.record.id }) }
    );
    expect(idorDownload.status).toBe(403);

    // 3. Owner Alice & Moderator CAN download
    const aliceToken = createSignedSessionToken({
      userId: 'usr_alice',
      displayName: 'Alice',
      role: 'APPLICANT',
    });
    const ownerDownload = await evidenceGet(
      new Request(`http://localhost/api/donations/evidence/${evRes.record.id}`, {
        headers: { cookie: `bismillah_session=${aliceToken}` },
      }),
      { params: Promise.resolve({ id: evRes.record.id }) }
    );
    expect(ownerDownload.status).toBe(200);

    // 4. Unauthorized campaign approval by APPLICANT -> 403
    const unauthApproval = await appModerationPatch(
      new Request(`http://localhost/api/moderation/applications/${appRes.application.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `bismillah_session=${bobToken}`,
        },
        body: JSON.stringify({
          action: 'TRANSITION_STATUS',
          nextStatus: 'APPROVED',
          reason: 'Unauthorized attempt',
        }),
      }),
      { params: Promise.resolve({ id: appRes.application.id }) }
    );
    expect(unauthApproval.status).toBe(403);

    // 5. Unauthorized platform approval by MODERATOR (must be ADMIN only) -> 403
    const modToken = createSignedSessionToken({
      userId: 'mod_1',
      displayName: 'Moderator',
      role: 'MODERATOR',
    });
    const modPlatformAttempt = await platformPatch(
      new Request('http://localhost/api/moderation/platforms/plat_kitabisa', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: `bismillah_session=${modToken}`,
        },
        body: JSON.stringify({
          verificationStatus: 'APPROVED',
          reason: 'Moderator cannot approve platforms',
        }),
      }),
      { params: Promise.resolve({ id: 'plat_kitabisa' }) }
    );
    expect(modPlatformAttempt.status).toBe(403);

    // 6. Audit log modification attempt throws AUDIT_LOG_IMMUTABLE
    expect(() => attemptAuditMutation()).toThrow(/AUDIT_LOG_IMMUTABLE/);
  });

  it('Complaints & moderation resolution can suspend an active campaign and disable public CTA', () => {
    const sub = submitCampaignApplication({
      applicantUserId: 'usr_org_comp',
      applicantType: 'OFFICIAL_ORGANIZATION',
      organizationLegalName: 'Organisasi Amanah',
      authorizedRepresentative: 'Rina',
      title: 'Bantuan Selimut Pengungsi',
      description: 'Pengadaan selimut hangat dan matras tidur bagi warga pengungsi bencana.',
      purpose: 'Perlengkapan tidur darurat.',
      disasterContext: 'Banjir Bandang',
      beneficiaryDescription: '100 KK di posko.',
      relationshipToBeneficiaries: 'Relawan posko resmi.',
      externalPlatformId: 'plat_pmi',
      externalCampaignUrl: 'https://pmi.or.id/selimut-pengungsi',
      campaignExpiresAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
      accountabilityPlan: 'Laporan posko mingguan.',
    });
    if (!sub.ok) throw new Error('Expected sub ok');

    for (const cat of getCats('OFFICIAL_ORGANIZATION')) {
      recordVerificationCheck({
        applicationId: sub.application.id,
        reviewerId: 'mod_1',
        reviewerRole: 'MODERATOR',
        verificationCategory: cat,
        decision: 'PASSED',
      });
    }
    const pub = transitionApplicationStatus({
      applicationId: sub.application.id,
      reviewerId: 'mod_1',
      reviewerRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Terverifikasi.',
    });
    if (!pub.ok || !pub.campaign) throw new Error('Expected published campaign');

    const comp = submitCampaignComplaint({
      campaignId: pub.campaign.id,
      category: 'MISLEADING_CLAIMS',
      description: 'Terdapat indikasi klaim jumlah penerima tidak sesuai laporan BPBD terbaru.',
    });
    expect(comp.ok).toBe(true);
    if (!comp.ok) return;

    const resolved = resolveCampaignComplaint({
      complaintId: comp.complaint.id,
      actorId: 'mod_1',
      actorRole: 'MODERATOR',
      status: 'RESOLVED_VALID',
      resolutionNotes: 'Kampanye ditangguhkan sampai pemohon memperjelas klaim penerima.',
      suspendCampaign: true,
    });
    expect(resolved.ok).toBe(true);

    const campaigns = listPublicCampaigns();
    expect(campaigns[0].publicStatus).toBe('SUSPENDED');
    expect(campaigns[0].actionEnabled).toBe(false);
  });
});
