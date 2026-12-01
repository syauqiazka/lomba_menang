import { describe, it, expect, beforeEach } from 'vitest';
import {
  buildPublicVerificationLabels,
  scanCampaignContentForAbuse,
  validateEvidenceUpload,
  validateExternalCampaignUrl,
} from '@/lib/donation-policy';
import {
  adminUpdatePlatform,
  getPlatformById,
  listPublicCampaigns,
  recordVerificationCheck,
  resetDonationStoreForTests,
  submitCampaignApplication,
  transitionApplicationStatus,
  updateCampaignStateFromModeration,
} from '@/lib/donation-store';
import { getRequiredVerificationCategories } from '@/lib/donation-policy';

describe('Donation Policy — External Links, Fraud/Abuse & Regressions', () => {
  beforeEach(() => {
    resetDonationStoreForTests();
  });

  const approvedPlatform = {
    officialDomain: 'pmi.or.id',
    verificationStatus: 'APPROVED' as const,
    name: 'Palang Merah Indonesia (PMI)',
  };

  it('External links: allows approved HTTPS domain and rejects unapproved/lookalike/HTTP/shortener/open-redirect', () => {
    const ok = validateExternalCampaignUrl('https://pmi.or.id/donasi-aceh-2026', approvedPlatform);
    expect(ok.valid).toBe(true);

    const wwwOk = validateExternalCampaignUrl('https://www.pmi.or.id/donasi-aceh-2026', approvedPlatform);
    expect(wwwOk.valid).toBe(true);

    // Unapproved domain
    const unapprovedDomain = validateExternalCampaignUrl('https://evil.example.org/donasi', approvedPlatform);
    expect(unapprovedDomain.valid).toBe(false);
    expect(unapprovedDomain.code).toBe('DOMAIN_NOT_ALLOWLISTED');

    // Lookalike & homograph/punycode domains
    const lookalike = validateExternalCampaignUrl('https://pmi-bantuan.or.id/donasi', approvedPlatform);
    expect(lookalike.valid).toBe(false);
    expect(lookalike.code).toBe('DOMAIN_NOT_ALLOWLISTED');

    const subdomainTrap = validateExternalCampaignUrl('https://pmi.or.id.evil.com/donasi', approvedPlatform);
    expect(subdomainTrap.valid).toBe(false);

    const punycode = validateExternalCampaignUrl('https://xn--pmi-9qa.or.id/donasi', approvedPlatform);
    expect(punycode.valid).toBe(false);
    expect(punycode.code).toBe('HOMOGRAPH_OR_PUNYCODE_BLOCKED');

    const homograph = validateExternalCampaignUrl('https://рmi.or.id/donasi', approvedPlatform);
    expect(homograph.valid).toBe(false);
    expect(homograph.code).toBe('HOMOGRAPH_OR_PUNYCODE_BLOCKED');

    // HTTP destination
    const httpDest = validateExternalCampaignUrl('http://pmi.or.id/donasi', approvedPlatform);
    expect(httpDest.valid).toBe(false);
    expect(httpDest.code).toBe('NON_HTTPS');

    // URL shortener
    const shortener = validateExternalCampaignUrl('https://bit.ly/bantuan-aceh', approvedPlatform);
    expect(shortener.valid).toBe(false);
    expect(shortener.code).toBe('URL_SHORTENER_BLOCKED');

    // Open redirect
    const openRedirect = validateExternalCampaignUrl(
      'https://pmi.or.id/keluar?redirect=https://evil.example.org/phish',
      approvedPlatform
    );
    expect(openRedirect.valid).toBe(false);
    expect(openRedirect.code).toBe('OPEN_REDIRECT_BLOCKED');

    // Pending/Suspended platform rejection
    const pendingPlatform = getPlatformById('plat_kitabisa')!;
    expect(pendingPlatform.verificationStatus).toBe('PENDING_REVIEW');
    const pendingRes = validateExternalCampaignUrl('https://kitabisa.com/campaign/abc', pendingPlatform);
    expect(pendingRes.valid).toBe(false);
    expect(pendingRes.code).toBe('PLATFORM_NOT_APPROVED');
  });

  it('External links: blocks manipulated campaign destination, expired campaign, and suspended platform', () => {
    const sub = submitCampaignApplication({
      applicantUserId: 'usr_org_1',
      applicantType: 'OFFICIAL_ORGANIZATION',
      organizationLegalName: 'Yayasan Tanggap Bencana',
      authorizedRepresentative: 'Siti Aminah',
      title: 'Bantuan Logistik Banjir Aceh',
      description: 'Pengadaan air bersih, tenda pengungsian, dan selimut bagi warga terdampak banjir di Aceh.',
      purpose: 'Bantuan logistik darurat posko resmi BPBD/PMI Aceh.',
      disasterContext: 'Banjir Aceh 2026',
      beneficiaryDescription: '200 kepala keluarga di posko darurat.',
      relationshipToBeneficiaries: 'Cabang koordinator relawan daerah resmi.',
      provinceCode: '11',
      externalPlatformId: 'plat_pmi',
      externalCampaignUrl: 'https://pmi.or.id/bantuan-aceh-2026',
      campaignExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      accountabilityPlan: 'Laporan penyaluran berkala setiap minggu.',
    });
    expect(sub.ok).toBe(true);
    if (!sub.ok) return;

    for (const cat of getRequiredVerificationCategories('OFFICIAL_ORGANIZATION')) {
      recordVerificationCheck({
        applicationId: sub.application.id,
        reviewerId: 'mod_1',
        reviewerRole: 'MODERATOR',
        verificationCategory: cat,
        decision: 'PASSED',
      });
    }

    const approved = transitionApplicationStatus({
      applicationId: sub.application.id,
      reviewerId: 'mod_1',
      reviewerRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Verifikasi lengkap.',
    });
    expect(approved.ok).toBe(true);
    if (!approved.ok || !approved.campaign) return;

    // Manipulated campaign destination rejected
    const badDestUpdate = updateCampaignStateFromModeration({
      campaignId: approved.campaign.id,
      actorId: 'mod_1',
      actorRole: 'MODERATOR',
      externalCampaignUrl: 'https://evil-phishing.example.com/fake',
      reason: 'Attempt redirect',
    });
    expect(badDestUpdate.ok).toBe(false);

    // Expired campaign automatically becomes EXPIRED and disables CTA
    const futureNowMs = Date.now() + 30 * 24 * 60 * 60 * 1000;
    const expiredList = listPublicCampaigns({ nowMs: futureNowMs });
    expect(expiredList[0].publicStatus).toBe('EXPIRED');
    expect(expiredList[0].actionEnabled).toBe(false);

    // Reset back to active and suspend platform -> campaign auto-suspended
    resetDonationStoreForTests();
    const sub2 = submitCampaignApplication({
      applicantUserId: 'usr_org_2',
      applicantType: 'OFFICIAL_ORGANIZATION',
      organizationLegalName: 'Lembaga Resmi',
      authorizedRepresentative: 'Ahmad',
      title: 'Bantuan Gempa NTT',
      description: 'Pengadaan tenda dan sanitasi bagi penyintas gempa bumi di Flores NTT.',
      purpose: 'Pemenuhan kebutuhan dasar pengungsi gempa.',
      disasterContext: 'Gempa NTT 2026',
      beneficiaryDescription: '150 KK penyintas gempa di Sikka.',
      relationshipToBeneficiaries: 'Tim relawan cabang resmi.',
      provinceCode: '53',
      externalPlatformId: 'plat_pmi',
      externalCampaignUrl: 'https://pmi.or.id/gempa-ntt',
      campaignExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      accountabilityPlan: 'Audit publik dan berita acara penyerahan.',
    });
    if (!sub2.ok) throw new Error('Expected sub2 ok');
    for (const cat of getRequiredVerificationCategories('OFFICIAL_ORGANIZATION')) {
      recordVerificationCheck({
        applicationId: sub2.application.id,
        reviewerId: 'mod_1',
        reviewerRole: 'MODERATOR',
        verificationCategory: cat,
        decision: 'PASSED',
      });
    }
    transitionApplicationStatus({
      applicationId: sub2.application.id,
      reviewerId: 'mod_1',
      reviewerRole: 'MODERATOR',
      nextStatus: 'APPROVED',
      reason: 'Verifikasi lengkap.',
    });

    adminUpdatePlatform({
      platformId: 'plat_pmi',
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      verificationStatus: 'SUSPENDED',
      reason: 'Simulasi penangguhan platform.',
    });
    const afterPlatSuspend = listPublicCampaigns();
    expect(afterPlatSuspend[0].publicStatus).toBe('SUSPENDED');
    expect(afterPlatSuspend[0].actionEnabled).toBe(false);
  });

  it('Fraud & Abuse scanner catches personal bank, QRIS, e-wallet, impersonation, unverified progress, and leaked NIK', () => {
    expect(
      scanCampaignContentForAbuse({
        title: 'Bantuan Cepat',
        description: 'Silakan transfer langsung ke rekening pribadi BCA 1234567890 a/n pribadi.',
        purpose: 'Penggalangan dana',
      }).flags.map((f) => f.code)
    ).toContain('PERSONAL_BANK_ACCOUNT');

    expect(
      scanCampaignContentForAbuse({
        title: 'Donasi Darurat',
        description: 'Scan QRIS pribadi kami untuk membantu korban banjir hari ini.',
        purpose: 'Bantuan banjir',
      }).flags.map((f) => f.code)
    ).toContain('PERSONAL_QRIS');

    expect(
      scanCampaignContentForAbuse({
        title: 'Bantuan Relawan',
        description: 'Kirim donasi ke GoPay 081234567890 secepatnya.',
        purpose: 'Bantuan logistik',
      }).flags.map((f) => f.code)
    ).toContain('PERSONAL_EWALLET');

    expect(
      scanCampaignContentForAbuse({
        title: 'Program Resmi',
        description: 'Kampanye ini merupakan mitra resmi Bismillah Menang yang mengumpulkan dana.',
        purpose: 'Bantuan sosial',
      }).flags.map((f) => f.code)
    ).toContain('IMPERSONATION_PARTNERSHIP');

    expect(
      scanCampaignContentForAbuse({
        title: 'Bantuan Transparan',
        description: 'Dana 100% sudah tersalurkan dan terkumpul Rp 500.000.000 secara manual di luar sistem.',
        purpose: 'Bantuan bencana',
      }).flags.map((f) => f.code)
    ).toContain('UNVERIFIED_PROGRESS_CLAIM');

    expect(
      scanCampaignContentForAbuse({
        title: 'Bantuan Korban',
        description: 'Identitas koordinator NIK: 3201011205900001 dan alamat rumah pribadi: Jl. Melati 10.',
        purpose: 'Bantuan logistik',
      }).flags.map((f) => f.code)
    ).toContain('EXPOSED_PII_SENSITIVE');
  });

  it('Regression: normal community report mentioning humanitarian assistance is NOT rejected and never uses 100% verified label', () => {
    const legitimate = scanCampaignContentForAbuse({
      title: 'Bantuan Logistik & Air Bersih Warga Terdampak Banjir Aceh',
      description:
        'Warga terdampak banjir di Aceh membutuhkan bantuan kemanusiaan berupa makanan siap saji, air bersih, dan selimut yang dikoordinasikan melalui posko BPBD dan PMI setempat.',
      purpose: 'Pemenuhan kebutuhan mendesak pengungsi banjir.',
      beneficiaryDescription: '120 KK di dua desa terisolir.',
    });
    expect(legitimate.flagged).toBe(false);
    expect(legitimate.flags).toHaveLength(0);

    const labels = buildPublicVerificationLabels(
      ['APPLICANT_IDENTITY', 'LEGAL_ELIGIBILITY', 'EXTERNAL_PLATFORM', 'DESTINATION_URL_SAFETY'],
      'INDIVIDUAL',
      'EXTERNAL_LINK'
    );
    expect(labels.some((l) => l.includes('100%'))).toBe(false);
    expect(labels).toContain('Identitas diperiksa');
    expect(labels).toContain('Kelayakan hukum ditinjau');
  });

  it('Evidence upload validates binary file signatures and rejects spoofed MIME types or HTML/scripts', () => {
    const validPdf = validateEvidenceUpload({
      filename: 'ktp-privat.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 mock content'),
    });
    expect(validPdf.valid).toBe(true);

    const spoofedPdf = validateEvidenceUpload({
      filename: 'malicious.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('<script>alert(1)</script>'),
    });
    expect(spoofedPdf.valid).toBe(false);

    const blockedHtml = validateEvidenceUpload({
      filename: 'page.html',
      mimeType: 'text/html',
      buffer: Buffer.from('<html></html>'),
    });
    expect(blockedHtml.valid).toBe(false);
  });
});
