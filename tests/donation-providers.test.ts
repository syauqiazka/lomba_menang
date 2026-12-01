import { describe, it, expect, beforeEach } from 'vitest';
import { getRequiredVerificationCategories } from '@/lib/donation-policy';
import {
  adminUpdatePlatform,
  getPlatformById,
  listPublicCampaigns,
  recordVerificationCheck,
  resetDonationStoreForTests,
  submitCampaignApplication,
  transitionApplicationStatus,
} from '@/lib/donation-store';
import { OfficialPartnerApiAdapter } from '@/lib/fundraising-providers/official-partner-adapter';
import { syncCampaignWithProvider } from '@/lib/fundraising-providers/sync-service';

function setupApprovedCampaign() {
  const sub = submitCampaignApplication({
    applicantUserId: 'usr_partner_org',
    applicantType: 'OFFICIAL_ORGANIZATION',
    organizationLegalName: 'Yayasan Resmi Nusantara',
    authorizedRepresentative: 'Rudi Hartono',
    title: 'Bantuan Air Bersih Sulawesi',
    description: 'Distribusi tangki air bersih dan filter air minum bagi penyintas gempa di Sulawesi.',
    purpose: 'Akses air minum bersih di pengungsian.',
    disasterContext: 'Gempa Sulawesi',
    beneficiaryDescription: '400 jiwa di posko pengungsian.',
    relationshipToBeneficiaries: 'Koordinator logistik lapangan.',
    externalPlatformId: 'plat_pmi',
    externalCampaignUrl: 'https://pmi.or.id/air-bersih-sulawesi',
    campaignExpiresAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000).toISOString(),
    accountabilityPlan: 'Publikasi bukti distribusi mingguan.',
  });
  if (!sub.ok) throw new Error('Setup submit failed');

  for (const cat of getRequiredVerificationCategories('OFFICIAL_ORGANIZATION')) {
    recordVerificationCheck({
      applicationId: sub.application.id,
      reviewerId: 'mod_1',
      reviewerRole: 'MODERATOR',
      verificationCategory: cat,
      decision: 'PASSED',
    });
  }
  const res = transitionApplicationStatus({
    applicationId: sub.application.id,
    reviewerId: 'mod_1',
    reviewerRole: 'MODERATOR',
    nextStatus: 'APPROVED',
    reason: 'Setup approved',
  });
  if (!res.ok || !res.campaign) throw new Error('Setup publish failed');
  return res.campaign;
}

describe('Fundraising API Providers — Authorized Integration, Error Handling & External Link Fallback', () => {
  beforeEach(() => {
    resetDonationStoreForTests();
  });

  const adapter = new OfficialPartnerApiAdapter({
    endpointUrl: 'https://api.partner.example/v1',
    timeoutMs: 1000,
    maxRetries: 0,
  });

  it('rejects unauthorized provider and missing or expired credentials while falling back cleanly', async () => {
    const campaign = setupApprovedCampaign();
    const unauthorizedPlatform = getPlatformById('plat_pmi')!;

    // Unauthorized provider
    const unauthRes = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: { apiKey: 'dummy-key' },
    });
    expect(unauthRes.ok).toBe(true);
    if (!unauthRes.ok) return;
    expect(unauthRes.result.errorCode).toBe('UNAUTHORIZED_PROVIDER');
    expect(unauthRes.result.fallbackToExternalLink).toBe(true);

    // Authorize platform API officially as ADMIN
    adminUpdatePlatform({
      platformId: 'plat_pmi',
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      apiAvailability: 'DOCUMENTED_SANDBOX',
      apiAuthorizationStatus: 'PRODUCTION_AUTHORIZED',
      reason: 'Simulasi otorisasi sandbox/produksi resmi.',
    });

    // Missing credentials
    const missingCreds = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: null,
    });
    expect(missingCreds.ok).toBe(true);
    if (missingCreds.ok) {
      expect(missingCreds.result.errorCode).toBe('MISSING_CREDENTIALS');
      expect(missingCreds.result.fallbackToExternalLink).toBe(true);
      expect(missingCreds.result.isStale).toBe(true);
    }

    // Expired credentials
    const expiredCreds = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: {
        apiKey: 'secret-token',
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      },
    });
    expect(expiredCreds.ok).toBe(true);
    if (expiredCreds.ok) {
      expect(expiredCreds.result.errorCode).toBe('EXPIRED_CREDENTIALS');
      expect(expiredCreds.result.fallbackToExternalLink).toBe(true);
    }

    // Non-admin/non-moderator attempting credential/sync access -> 403
    const forbiddenSync = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'usr_attacker',
      actorRole: 'APPLICANT',
      adapter,
      credentials: { apiKey: 'secret-token' },
    });
    expect(forbiddenSync.ok).toBe(false);
    if (!forbiddenSync.ok) expect(forbiddenSync.status).toBe(403);
    expect(unauthorizedPlatform.name).toBeDefined();
  });

  it('handles rate limit (429), timeout, invalid response, and API unavailability with external-link fallback', async () => {
    const campaign = setupApprovedCampaign();
    adminUpdatePlatform({
      platformId: 'plat_pmi',
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      apiAvailability: 'DOCUMENTED_SANDBOX',
      apiAuthorizationStatus: 'PRODUCTION_AUTHORIZED',
      reason: 'Otorisasi pengujian API.',
    });

    // Rate limit 429
    const rateRes = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: { apiKey: 'valid-key' },
      fetcher: async () => new Response('Too Many Requests', { status: 429 }),
    });
    expect(rateRes.ok && rateRes.result.errorCode).toBe('RATE_LIMITED');
    expect(rateRes.ok && rateRes.result.fallbackToExternalLink).toBe(true);

    // Timeout
    const timeoutRes = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: { apiKey: 'valid-key' },
      fetcher: async () => {
        const err = new Error('The operation timed out');
        err.name = 'TimeoutError';
        throw err;
      },
    });
    expect(timeoutRes.ok && timeoutRes.result.errorCode).toBe('TIMEOUT');
    expect(timeoutRes.ok && timeoutRes.result.fallbackToExternalLink).toBe(true);

    // Invalid API response payload
    const invalidRes = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: { apiKey: 'valid-key' },
      fetcher: async () => new Response(JSON.stringify({ unexpected: true }), { status: 200 }),
    });
    expect(invalidRes.ok && invalidRes.result.errorCode).toBe('INVALID_RESPONSE');
    expect(invalidRes.ok && invalidRes.result.fallbackToExternalLink).toBe(true);

    // Verify campaign still works as EXTERNAL_LINK fallback even after API errors
    const listed = listPublicCampaigns();
    expect(listed[0].integrationMethod).toBe('EXTERNAL_LINK');
    expect(listed[0].actionEnabled).toBe(true);
  });

  it('syncs authorized provider metrics cleanly, flags stale data (>6h), and propagates upstream campaign suspension', async () => {
    const campaign = setupApprovedCampaign();
    adminUpdatePlatform({
      platformId: 'plat_pmi',
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      apiAvailability: 'DOCUMENTED_SANDBOX',
      apiAuthorizationStatus: 'PRODUCTION_AUTHORIZED',
      reason: 'Otorisasi pengujian API.',
    });

    const nowMs = Date.now();
    const staleUpdatedAt = new Date(nowMs - 8 * 60 * 60 * 1000).toISOString();

    const syncRes = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: { apiKey: 'valid-key' },
      nowMs,
      fetcher: async () =>
        new Response(
          JSON.stringify({
            campaignId: campaign.id,
            status: 'ACTIVE',
            destinationUrl: 'https://pmi.or.id/air-bersih-sulawesi',
            updatedAt: staleUpdatedAt,
            collectedAmountIdr: 15_000_000,
            targetAmountIdr: 50_000_000,
            donorCount: 42,
          }),
          { status: 200 }
        ),
    });
    expect(syncRes.ok).toBe(true);
    if (syncRes.ok) {
      expect(syncRes.result.ok).toBe(true);
      expect(syncRes.result.isStale).toBe(true);
      expect(syncRes.result.financials?.collectedAmountIdr).toBe(15_000_000);
      expect(syncRes.result.financials?.sourceName).toBe('Palang Merah Indonesia (PMI)');
    }

    // Upstream campaign suspension disables public donation CTA automatically
    const suspRes = await syncCampaignWithProvider({
      campaignId: campaign.id,
      actorId: 'admin_1',
      actorRole: 'ADMIN',
      adapter,
      credentials: { apiKey: 'valid-key' },
      nowMs,
      fetcher: async () =>
        new Response(
          JSON.stringify({
            campaignId: campaign.id,
            status: 'SUSPENDED',
            destinationUrl: 'https://pmi.or.id/air-bersih-sulawesi',
            updatedAt: new Date(nowMs).toISOString(),
          }),
          { status: 200 }
        ),
    });
    expect(suspRes.ok && suspRes.result.publicStatus).toBe('SUSPENDED');
    const afterSusp = listPublicCampaigns();
    expect(afterSusp[0].publicStatus).toBe('SUSPENDED');
    expect(afterSusp[0].actionEnabled).toBe(false);
  });
});
