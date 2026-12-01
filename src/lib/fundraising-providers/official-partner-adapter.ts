import { z } from 'zod';
import { validateExternalCampaignUrl } from '@/lib/donation-policy';
import type {
  FundraisingProvider,
  ProviderCredentials,
  ProviderSyncResult,
} from '@/lib/fundraising-providers/types';
import type { ExternalFundraisingPlatformRecord, FundraisingCampaignRecord } from '@/types/donation';

const OfficialPartnerCampaignResponseSchema = z.object({
  campaignId: z.string().min(1),
  status: z.enum(['ACTIVE', 'PAUSED', 'SUSPENDED', 'EXPIRED']),
  destinationUrl: z.string().url(),
  updatedAt: z.string().min(1),
  collectedAmountIdr: z.number().nonnegative().optional(),
  targetAmountIdr: z.number().positive().optional(),
  donorCount: z.number().int().nonnegative().optional(),
});

const DEFAULT_TIMEOUT_MS = 4_000;
const STALE_THRESHOLD_MS = 6 * 60 * 60 * 1000; // 6 hours

/**
 * Authorized partner API adapter for documented external fundraising APIs.
 * Enforces strict authorization & credential checks, retry/rate-limit/timeout handling,
 * schema validation, staleness detection, and graceful fallback to EXTERNAL_LINK.
 */
export class OfficialPartnerApiAdapter implements FundraisingProvider {
  readonly id = 'official-partner-api';
  readonly method = 'AUTHORIZED_API' as const;
  private readonly endpointUrl: string;
  private readonly timeoutMs: number;
  private readonly maxRetries: number;

  constructor(options: { endpointUrl: string; timeoutMs?: number; maxRetries?: number }) {
    this.endpointUrl = options.endpointUrl;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxRetries = options.maxRetries ?? 1;
  }

  async syncCampaign(input: {
    campaign: FundraisingCampaignRecord;
    platform: ExternalFundraisingPlatformRecord;
    credentials?: ProviderCredentials | null;
    fetcher?: typeof fetch;
    nowMs?: number;
  }): Promise<ProviderSyncResult> {
    const nowMs = input.nowMs ?? Date.now();
    const nowIso = new Date(nowMs).toISOString();

    if (
      input.platform.verificationStatus !== 'APPROVED' ||
      (input.platform.apiAuthorizationStatus !== 'PRODUCTION_AUTHORIZED' &&
        input.platform.apiAuthorizationStatus !== 'SANDBOX_AUTHORIZED')
    ) {
      return {
        ok: false,
        integrationMethod: 'EXTERNAL_LINK',
        publicStatus:
          input.platform.verificationStatus === 'APPROVED' ? input.campaign.publicStatus : 'SUSPENDED',
        isStale: true,
        fallbackToExternalLink: input.platform.verificationStatus === 'APPROVED',
        errorCode: 'UNAUTHORIZED_PROVIDER',
        errorSummary: `Platform ${input.platform.name} belum memiliki otorisasi integrasi API resmi.`,
      };
    }

    if (!input.credentials || !input.credentials.apiKey?.trim()) {
      return {
        ok: false,
        integrationMethod: 'EXTERNAL_LINK',
        publicStatus: input.campaign.publicStatus,
        isStale: true,
        fallbackToExternalLink: true,
        errorCode: 'MISSING_CREDENTIALS',
        errorSummary: 'Kredensial API partner tidak tersedia pada environment server.',
      };
    }

    if (input.credentials.expiresAt) {
      const credExpMs = new Date(input.credentials.expiresAt).getTime();
      if (!Number.isNaN(credExpMs) && credExpMs <= nowMs) {
        return {
          ok: false,
          integrationMethod: 'EXTERNAL_LINK',
          publicStatus: input.campaign.publicStatus,
          isStale: true,
          fallbackToExternalLink: true,
          errorCode: 'EXPIRED_CREDENTIALS',
          errorSummary: 'Kredensial API partner sudah kedaluwarsa.',
        };
      }
    }

    const doFetch = input.fetcher ?? fetch;
    const extId = encodeURIComponent(input.campaign.externalCampaignId ?? input.campaign.id);
    const targetUrl = `${this.endpointUrl.replace(/\/$/, '')}/campaigns/${extId}`;

    let lastErrorCode: ProviderSyncResult['errorCode'] = 'UPSTREAM_UNAVAILABLE';
    let lastErrorSummary = 'API partner eksternal tidak merespons.';

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const res = await doFetch(targetUrl, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${input.credentials.apiKey}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(this.timeoutMs),
        });

        if (res.status === 429) {
          lastErrorCode = 'RATE_LIMITED';
          lastErrorSummary = 'API partner mengembalikan batas laju permintaan (HTTP 429).';
          break;
        }

        if (res.status === 401 || res.status === 403) {
          lastErrorCode = 'UNAUTHORIZED_PROVIDER';
          lastErrorSummary = `API partner menolak otorisasi (HTTP ${res.status}).`;
          break;
        }

        if (res.status >= 500) {
          lastErrorCode = 'UPSTREAM_UNAVAILABLE';
          lastErrorSummary = `Server partner mengalami gangguan sementara (HTTP ${res.status}).`;
          continue;
        }

        if (!res.ok) {
          lastErrorCode = 'INVALID_RESPONSE';
          lastErrorSummary = `Respons HTTP tidak diharapkan (${res.status}).`;
          break;
        }

        let rawJson: unknown;
        try {
          rawJson = await res.json();
        } catch {
          return {
            ok: false,
            integrationMethod: 'EXTERNAL_LINK',
            publicStatus: input.campaign.publicStatus,
            isStale: true,
            fallbackToExternalLink: true,
            errorCode: 'INVALID_RESPONSE',
            errorSummary: 'Payload JSON API partner tidak dapat diparsing.',
          };
        }

        const parsed = OfficialPartnerCampaignResponseSchema.safeParse(rawJson);
        if (!parsed.success) {
          return {
            ok: false,
            integrationMethod: 'EXTERNAL_LINK',
            publicStatus: input.campaign.publicStatus,
            isStale: true,
            fallbackToExternalLink: true,
            errorCode: 'INVALID_RESPONSE',
            errorSummary: 'Skema respons API partner tidak valid atau tidak lengkap.',
          };
        }

        const urlCheck = validateExternalCampaignUrl(parsed.data.destinationUrl, input.platform);
        if (!urlCheck.valid) {
          return {
            ok: false,
            integrationMethod: 'EXTERNAL_LINK',
            publicStatus: 'SUSPENDED',
            isStale: false,
            fallbackToExternalLink: false,
            errorCode: 'INVALID_DESTINATION',
            errorSummary: urlCheck.reason ?? 'Destination URL dari API gagal validasi keamanan.',
          };
        }

        const updatedMs = new Date(parsed.data.updatedAt).getTime();
        const isStale = Number.isNaN(updatedMs) || nowMs - updatedMs > STALE_THRESHOLD_MS;

        const hasFinancials =
          parsed.data.collectedAmountIdr !== undefined ||
          parsed.data.targetAmountIdr !== undefined ||
          parsed.data.donorCount !== undefined;

        return {
          ok: true,
          integrationMethod: 'AUTHORIZED_API',
          publicStatus: parsed.data.status,
          destinationUrl: urlCheck.normalizedUrl,
          financials: hasFinancials
            ? {
                collectedAmountIdr: parsed.data.collectedAmountIdr,
                targetAmountIdr: parsed.data.targetAmountIdr,
                donorCount: parsed.data.donorCount,
                currency: 'IDR',
                sourceName: input.platform.name,
                syncedAt: nowIso,
                isStale,
              }
            : null,
          syncedAt: nowIso,
          isStale,
          fallbackToExternalLink: false,
        };
      } catch (err) {
        const isTimeout =
          err instanceof Error &&
          (err.name === 'TimeoutError' ||
            err.name === 'AbortError' ||
            /timeout|aborted/i.test(err.message));
        if (isTimeout) {
          lastErrorCode = 'TIMEOUT';
          lastErrorSummary = 'Permintaan ke API partner melewati batas waktu (timeout).';
        } else {
          lastErrorCode = 'UPSTREAM_UNAVAILABLE';
          lastErrorSummary = 'Koneksi ke API partner gagal atau layanan sedang tidak tersedia.';
        }
      }
    }

    return {
      ok: false,
      integrationMethod: 'EXTERNAL_LINK',
      publicStatus: input.campaign.publicStatus,
      isStale: true,
      fallbackToExternalLink: true,
      errorCode: lastErrorCode,
      errorSummary: lastErrorSummary,
    };
  }
}
