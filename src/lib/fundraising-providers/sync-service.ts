import { applyProviderSyncUpdate, getCampaignById, getPlatformById } from '@/lib/donation-store';
import { ExternalLinkProviderAdapter } from '@/lib/fundraising-providers/external-link-adapter';
import { OfficialPartnerApiAdapter } from '@/lib/fundraising-providers/official-partner-adapter';
import type {
  FundraisingProvider,
  ProviderCredentials,
  ProviderSyncResult,
} from '@/lib/fundraising-providers/types';
import type { FundraisingPlatformSyncLogRecord, UserRole } from '@/types/donation';

/**
 * Resolves credentials strictly from server-side environment variables.
 * Never logs or serializes credential strings.
 */
export function resolveServerProviderCredentials(platformId: string): ProviderCredentials | null {
  const normalized = platformId.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase();
  const key = process.env[`PARTNER_API_KEY_${normalized}`]?.trim();
  const expiresAt = process.env[`PARTNER_API_EXPIRES_${normalized}`]?.trim();
  if (!key) return null;
  return { apiKey: key, expiresAt };
}

export function selectProviderAdapter(input: {
  platformId: string;
  apiEndpointOverride?: string;
}): FundraisingProvider {
  const platform = getPlatformById(input.platformId);
  const endpoint =
    input.apiEndpointOverride ??
    process.env[`PARTNER_API_ENDPOINT_${input.platformId.replace(/[^a-zA-Z0-9]/g, '_').toUpperCase()}`]?.trim();

  if (
    platform &&
    (platform.apiAuthorizationStatus === 'PRODUCTION_AUTHORIZED' ||
      platform.apiAuthorizationStatus === 'SANDBOX_AUTHORIZED') &&
    endpoint
  ) {
    return new OfficialPartnerApiAdapter({ endpointUrl: endpoint });
  }

  return new ExternalLinkProviderAdapter();
}

export async function syncCampaignWithProvider(input: {
  campaignId: string;
  actorId: string;
  actorRole: UserRole;
  adapter?: FundraisingProvider;
  credentials?: ProviderCredentials | null;
  fetcher?: typeof fetch;
  nowMs?: number;
}): Promise<
  | { ok: true; result: ProviderSyncResult; log: FundraisingPlatformSyncLogRecord }
  | { ok: false; status: number; code: string; message: string }
> {
  if (input.actorRole !== 'ADMIN' && input.actorRole !== 'MODERATOR') {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN_ROLE',
      message: 'Akses sinkronisasi provider hanya untuk administrator/moderator.',
    };
  }

  const campaign = getCampaignById(input.campaignId);
  if (!campaign) {
    return { ok: false, status: 404, code: 'CAMPAIGN_NOT_FOUND', message: 'Kampanye tidak ditemukan.' };
  }

  const platform = getPlatformById(campaign.externalPlatformId);
  if (!platform) {
    return { ok: false, status: 404, code: 'PLATFORM_NOT_FOUND', message: 'Platform eksternal tidak ditemukan.' };
  }

  const adapter = input.adapter ?? selectProviderAdapter({ platformId: platform.id });
  const credentials =
    input.credentials !== undefined ? input.credentials : resolveServerProviderCredentials(platform.id);

  const result = await adapter.syncCampaign({
    campaign,
    platform,
    credentials,
    fetcher: input.fetcher,
    nowMs: input.nowMs,
  });

  const syncStatus: FundraisingPlatformSyncLogRecord['syncStatus'] = result.ok
    ? result.publicStatus === 'SUSPENDED'
      ? 'SUSPENDED_UPSTREAM'
      : result.isStale
        ? 'STALE'
        : 'SUCCESS'
    : result.fallbackToExternalLink
      ? 'FALLBACK_EXTERNAL_LINK'
      : 'FAILED';

  const log = applyProviderSyncUpdate({
    campaignId: campaign.id,
    platformId: platform.id,
    syncStatus,
    nextPublicStatus: result.publicStatus,
    syncedFinancials: result.financials,
    lastSyncedAt: result.syncedAt,
    markStale: result.isStale,
    fallbackToExternalLink: result.fallbackToExternalLink,
    errorCode: result.errorCode,
    errorSummary: result.errorSummary,
    actorId: input.actorId,
    actorRole: input.actorRole,
  });

  return { ok: true, result, log };
}
