import { validateExternalCampaignUrl } from '@/lib/donation-policy';
import type { FundraisingProvider, ProviderSyncResult } from '@/lib/fundraising-providers/types';
import type { ExternalFundraisingPlatformRecord, FundraisingCampaignRecord } from '@/types/donation';

/**
 * Default integration adapter: validates approved platform & HTTPS allowlisted destination URL.
 * Never fabricates financial figures or scrapes undocumented endpoints.
 */
export class ExternalLinkProviderAdapter implements FundraisingProvider {
  readonly id = 'external-link-default';
  readonly method = 'EXTERNAL_LINK' as const;

  async syncCampaign(input: {
    campaign: FundraisingCampaignRecord;
    platform: ExternalFundraisingPlatformRecord;
    nowMs?: number;
  }): Promise<ProviderSyncResult> {
    const nowMs = input.nowMs ?? Date.now();
    const expMs = new Date(input.campaign.expiresAt).getTime();

    if (input.platform.verificationStatus !== 'APPROVED') {
      return {
        ok: false,
        integrationMethod: 'EXTERNAL_LINK',
        publicStatus: 'SUSPENDED',
        isStale: false,
        fallbackToExternalLink: false,
        errorCode: 'UNAUTHORIZED_PROVIDER',
        errorSummary: `Platform ${input.platform.name} tidak berstatus APPROVED (${input.platform.verificationStatus}).`,
      };
    }

    if (!Number.isNaN(expMs) && expMs <= nowMs) {
      return {
        ok: true,
        integrationMethod: 'EXTERNAL_LINK',
        publicStatus: 'EXPIRED',
        isStale: false,
        fallbackToExternalLink: false,
      };
    }

    const urlCheck = validateExternalCampaignUrl(input.campaign.externalCampaignUrl, input.platform);
    if (!urlCheck.valid) {
      return {
        ok: false,
        integrationMethod: 'EXTERNAL_LINK',
        publicStatus: 'SUSPENDED',
        isStale: false,
        fallbackToExternalLink: false,
        errorCode: 'INVALID_DESTINATION',
        errorSummary: urlCheck.reason ?? 'URL tujuan gagal validasi keamanan.',
      };
    }

    return {
      ok: true,
      integrationMethod: 'EXTERNAL_LINK',
      publicStatus: input.campaign.publicStatus === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
      destinationUrl: urlCheck.normalizedUrl,
      financials: null,
      isStale: false,
      fallbackToExternalLink: false,
    };
  }
}
