import Constants from 'expo-constants';
import type {
  AidNeedDTO,
  AidReconciliationSummaryDTO,
  DisasterEventDetailDTO,
  DisasterEventSummaryDTO,
  DisasterIncidentDTO,
  PublicCommunityReportDTO,
  SessionUser,
  UserRole,
} from '../types/api';
import type { QueuedCommunityPayload, QueuedNeedPayload } from './offline-store';

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 0, code = 'NETWORK_ERROR') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  const extraUrl = Constants.expoConfig?.extra?.apiBaseUrl as string | undefined;
  if (extraUrl?.trim()) return extraUrl.trim().replace(/\/+$/, '');
  return 'https://lombamenang.vercel.app';
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  token?: string | null;
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000);

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.idempotencyKey) {
    headers['X-Idempotency-Key'] = options.idempotencyKey;
  }

  try {
    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    let json: Record<string, unknown> = {};
    try {
      json = (await res.json()) as Record<string, unknown>;
    } catch {
      json = {};
    }

    if (!res.ok) {
      const errObj = json.error as { code?: string; message?: string } | undefined;
      const msg =
        errObj?.message ||
        (typeof json.error === 'string' ? json.error : undefined) ||
        `Permintaan gagal (HTTP ${res.status}).`;
      throw new ApiClientError(msg, res.status, errObj?.code ?? `HTTP_${res.status}`);
    }

    return json as T;
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiClientError('Koneksi ke server melebihi batas waktu.', 408, 'TIMEOUT');
    }
    throw new ApiClientError(
      'Tidak dapat terhubung ke server ResQMap. Periksa koneksi internet Anda.',
      0,
      'NETWORK_UNAVAILABLE'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function loginMobileSession(params: {
  email?: string;
  password?: string;
  displayName?: string;
  role?: UserRole;
  accessKey?: string;
}): Promise<{ user: SessionUser; sessionToken: string }> {
  const data = await apiRequest<{
    authenticated: boolean;
    user: SessionUser;
    sessionToken?: string;
  }>('/api/auth/session', {
    method: 'POST',
    body: {
      mode: 'login',
      clientType: 'mobile',
      role: params.role ?? 'APPLICANT',
      ...(params.email ? { email: params.email } : {}),
      ...(params.password ? { password: params.password } : {}),
      ...(params.displayName ? { displayName: params.displayName } : {}),
      ...(params.accessKey ? { accessKey: params.accessKey } : {}),
    },
  });

  if (!data.authenticated || !data.sessionToken) {
    throw new ApiClientError('Server tidak mengembalikan token sesi mobile.', 500, 'TOKEN_MISSING');
  }
  return { user: data.user, sessionToken: data.sessionToken };
}

export async function requestMobileRegisterOtp(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{ emailMasked: string; message: string }> {
  return apiRequest<{ emailMasked: string; message: string }>('/api/auth/session', {
    method: 'POST',
    body: {
      mode: 'register_request_otp',
      role: 'APPLICANT',
      clientType: 'mobile',
      ...params,
    },
  });
}

export async function confirmMobileRegisterOtp(params: {
  displayName: string;
  email: string;
  password: string;
  otpCode: string;
}): Promise<{ user: SessionUser; sessionToken: string }> {
  const data = await apiRequest<{
    authenticated: boolean;
    user: SessionUser;
    sessionToken?: string;
  }>('/api/auth/session', {
    method: 'POST',
    body: {
      mode: 'register_confirm_otp',
      role: 'APPLICANT',
      clientType: 'mobile',
      ...params,
    },
  });

  if (!data.authenticated || !data.sessionToken) {
    throw new ApiClientError('Gagal membuat token sesi setelah verifikasi OTP.', 500, 'TOKEN_MISSING');
  }
  return { user: data.user, sessionToken: data.sessionToken };
}

export async function fetchSessionStatus(token: string): Promise<{
  authenticated: boolean;
  user: SessionUser | null;
}> {
  return apiRequest<{ authenticated: boolean; user: SessionUser | null }>('/api/auth/session', {
    token,
  });
}

export async function fetchPublicEvents(): Promise<{
  events: DisasterEventSummaryDTO[];
  updatedAt: string;
}> {
  return apiRequest<{ events: DisasterEventSummaryDTO[]; updatedAt: string }>(
    '/api/events?limit=25'
  );
}

export async function fetchEventDetail(eventId: string): Promise<DisasterEventDetailDTO> {
  return apiRequest<DisasterEventDetailDTO>(`/api/events/${encodeURIComponent(eventId)}`);
}

export async function fetchReconciliationSummary(): Promise<{
  reconciliation: AidReconciliationSummaryDTO;
  updatedAt: string;
}> {
  return apiRequest<{ reconciliation: AidReconciliationSummaryDTO; updatedAt: string }>(
    '/api/aid/reconciliation'
  );
}

export async function fetchMapIncidents(): Promise<{
  incidents: DisasterIncidentDTO[];
  updatedAt: string;
}> {
  return apiRequest<{ incidents: DisasterIncidentDTO[]; updatedAt: string }>(
    '/api/map/incidents?limit=100'
  );
}

export async function fetchMySubmissions(token: string): Promise<{
  needs: AidNeedDTO[];
  reports: PublicCommunityReportDTO[];
}> {
  const [needsRes, reportsRes] = await Promise.all([
    apiRequest<{ needs: AidNeedDTO[] }>('/api/aid/needs?scope=mine&limit=30', { token }),
    apiRequest<{ reports: PublicCommunityReportDTO[] }>(
      '/api/community/reports?scope=mine&limit=30',
      { token }
    ),
  ]);
  return {
    needs: needsRes.needs ?? [],
    reports: reportsRes.reports ?? [],
  };
}

export async function submitAidNeed(
  token: string,
  payload: Omit<QueuedNeedPayload, 'kind'>,
  clientSubmissionId: string
): Promise<{ id: string }> {
  const res = await apiRequest<{ ok: boolean; need: { id: string } }>('/api/aid/needs', {
    method: 'POST',
    token,
    idempotencyKey: clientSubmissionId,
    body: {
      ...payload,
      clientSubmissionId,
    },
  });
  return { id: res.need.id };
}

export async function submitCommunityReport(
  token: string,
  payload: Omit<QueuedCommunityPayload, 'kind'>,
  clientSubmissionId: string
): Promise<{ id: string }> {
  const res = await apiRequest<{ report: { id: string } }>('/api/community/reports', {
    method: 'POST',
    token,
    idempotencyKey: clientSubmissionId,
    body: {
      ...payload,
      clientSubmissionId,
    },
  });
  return { id: res.report.id };
}

export async function askDisasterAssistant(message: string): Promise<{
  answer: string;
  model: string;
  toolsUsed: string[];
  mode: string;
}> {
  return apiRequest<{
    answer: string;
    model: string;
    toolsUsed: string[];
    mode: string;
  }>('/api/agent', {
    method: 'POST',
    timeoutMs: 25_000,
    body: { message },
  });
}
