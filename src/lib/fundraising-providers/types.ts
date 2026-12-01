import type {
  CampaignPublicStatus,
  ExternalFundraisingPlatformRecord,
  FundraisingCampaignRecord,
  SyncedFinancialsDTO,
} from '@/types/donation';

export type ProviderErrorCode =
  | 'UNAUTHORIZED_PROVIDER'
  | 'MISSING_CREDENTIALS'
  | 'EXPIRED_CREDENTIALS'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'INVALID_RESPONSE'
  | 'UPSTREAM_UNAVAILABLE'
  | 'INVALID_DESTINATION';

export interface ProviderCredentials {
  apiKey: string;
  expiresAt?: string;
}

export interface ProviderSyncResult {
  ok: boolean;
  integrationMethod: 'EXTERNAL_LINK' | 'AUTHORIZED_API';
  publicStatus: CampaignPublicStatus;
  destinationUrl?: string;
  financials?: SyncedFinancialsDTO | null;
  syncedAt?: string;
  isStale: boolean;
  fallbackToExternalLink: boolean;
  errorCode?: ProviderErrorCode;
  errorSummary?: string;
}

export interface FundraisingProvider {
  readonly id: string;
  readonly method: 'EXTERNAL_LINK' | 'AUTHORIZED_API';
  syncCampaign(input: {
    campaign: FundraisingCampaignRecord;
    platform: ExternalFundraisingPlatformRecord;
    credentials?: ProviderCredentials | null;
    fetcher?: typeof fetch;
    nowMs?: number;
  }): Promise<ProviderSyncResult>;
}
