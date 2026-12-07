import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import NetInfo from '@react-native-community/netinfo';
import {
  ApiClientError,
  confirmMobileRegisterOtp,
  fetchMapIncidents,
  fetchMySubmissions,
  fetchPublicEvents,
  fetchReconciliationSummary,
  fetchSessionStatus,
  loginMobileSession,
  requestMobileRegisterOtp,
  submitAidDelivery,
  submitAidNeed,
  submitCommunityReport,
  uploadAidEvidenceMobile,
  uploadCommunityEvidenceMobile,
} from '../lib/api-client';
import {
  createClientSubmissionId,
  enqueueSubmission,
  hasCompletedOnboarding,
  loadCachedPublicSnapshot,
  loadSubmissionQueue,
  markOnboardingCompleted,
  replaceSubmissionQueue,
  saveCachedPublicSnapshot,
  type QueuedSubmission,
  type QueuedSubmissionPayload,
} from '../lib/offline-store';
import {
  clearStoredSessionToken,
  getStoredSessionToken,
  saveStoredSessionToken,
} from '../lib/secure-storage';
import type {
  AidDeliveryDTO,
  AidNeedDTO,
  AidReconciliationSummaryDTO,
  DisasterEventSummaryDTO,
  DisasterIncidentDTO,
  PublicCommunityReportDTO,
  SessionUser,
  UserRole,
} from '../types/api';

interface AppContextValue {
  bootstrapped: boolean;
  onboarded: boolean;
  isOnline: boolean;
  isUsingCachedData: boolean;
  lastSyncedAt: string | null;
  loadingData: boolean;
  syncingQueue: boolean;
  user: SessionUser | null;
  token: string | null;
  events: DisasterEventSummaryDTO[];
  reconciliation: AidReconciliationSummaryDTO | null;
  incidents: DisasterIncidentDTO[];
  myNeeds: AidNeedDTO[];
  myDeliveries: AidDeliveryDTO[];
  myReports: PublicCommunityReportDTO[];
  queue: QueuedSubmission[];
  completeOnboarding: () => Promise<void>;
  refreshPublicData: () => Promise<void>;
  refreshMySubmissions: () => Promise<void>;
  login: (params: {
    email?: string;
    password?: string;
    displayName?: string;
    role?: UserRole;
    accessKey?: string;
  }) => Promise<void>;
  requestRegisterOtp: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<{ emailMasked: string; message: string }>;
  confirmRegisterOtp: (params: {
    displayName: string;
    email: string;
    password: string;
    otpCode: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  submitFieldReport: (
    payload: QueuedSubmissionPayload
  ) => Promise<{
    queued: boolean;
    referenceId: string;
    evidenceUploaded?: boolean;
    evidenceWarning?: string;
  }>;
  syncOfflineQueue: () => Promise<{ synced: number; failed: number }>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [bootstrapped, setBootstrapped] = useState(false);
  const [onboarded, setOnboarded] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [isUsingCachedData, setIsUsingCachedData] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [events, setEvents] = useState<DisasterEventSummaryDTO[]>([]);
  const [reconciliation, setReconciliation] = useState<AidReconciliationSummaryDTO | null>(null);
  const [incidents, setIncidents] = useState<DisasterIncidentDTO[]>([]);
  const [myNeeds, setMyNeeds] = useState<AidNeedDTO[]>([]);
  const [myDeliveries, setMyDeliveries] = useState<AidDeliveryDTO[]>([]);
  const [myReports, setMyReports] = useState<PublicCommunityReportDTO[]>([]);
  const [queue, setQueue] = useState<QueuedSubmission[]>([]);

  const syncInFlightRef = useRef(false);

  const refreshMySubmissions = useCallback(
    async (explicitToken?: string | null) => {
      const activeToken = explicitToken ?? token;
      if (!activeToken) {
        setMyNeeds([]);
        setMyDeliveries([]);
        setMyReports([]);
        return;
      }
      try {
        const res = await fetchMySubmissions(activeToken);
        setMyNeeds(res.needs);
        setMyDeliveries(res.deliveries);
        setMyReports(res.reports);
      } catch {
        // Keep previously loaded list when offline/interrupted
      }
    },
    [token]
  );

  const refreshPublicData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [evRes, recRes, incRes] = await Promise.all([
        fetchPublicEvents(),
        fetchReconciliationSummary(),
        fetchMapIncidents(),
      ]);
      const syncedAt = new Date().toISOString();
      const saved = await saveCachedPublicSnapshot({
        events: evRes.events ?? [],
        reconciliation: recRes.reconciliation ?? null,
        incidents: incRes.incidents ?? [],
        syncedAt,
      });
      setEvents(saved.events);
      setReconciliation(saved.reconciliation);
      setIncidents(saved.incidents);
      setLastSyncedAt(saved.syncedAt);
      setIsUsingCachedData(false);
    } catch {
      const cached = await loadCachedPublicSnapshot();
      if (cached) {
        setEvents(cached.events);
        setReconciliation(cached.reconciliation);
        setIncidents(cached.incidents);
        setLastSyncedAt(cached.syncedAt);
        setIsUsingCachedData(true);
      }
    } finally {
      setLoadingData(false);
    }
  }, []);

  const syncOfflineQueue = useCallback(async (): Promise<{ synced: number; failed: number }> => {
    if (syncInFlightRef.current) return { synced: 0, failed: 0 };
    if (!token || !isOnline) return { synced: 0, failed: 0 };

    const currentQueue = await loadSubmissionQueue();
    if (currentQueue.length === 0) return { synced: 0, failed: 0 };

    syncInFlightRef.current = true;
    setSyncingQueue(true);
    let synced = 0;
    let failed = 0;
    const remaining: QueuedSubmission[] = [];

    try {
      for (const item of currentQueue) {
        try {
          if (item.payload.kind === 'need') {
            const { kind: _k, evidencePhoto, ...needData } = item.payload;
            const created = await submitAidNeed(token, needData, item.clientSubmissionId);
            if (evidencePhoto) {
              await uploadAidEvidenceMobile(token, {
                targetType: 'AID_NEED',
                targetId: created.id,
                photo: evidencePhoto,
              }).catch(() => undefined);
            }
          } else if (item.payload.kind === 'delivery') {
            const { kind: _k, evidencePhoto, ...deliveryData } = item.payload;
            const created = await submitAidDelivery(token, deliveryData, item.clientSubmissionId);
            if (evidencePhoto) {
              await uploadAidEvidenceMobile(token, {
                targetType: 'AID_DELIVERY',
                targetId: created.id,
                photo: evidencePhoto,
              }).catch(() => undefined);
            }
          } else {
            const { kind: _k, evidencePhoto, ...repData } = item.payload;
            const created = await submitCommunityReport(token, repData, item.clientSubmissionId);
            if (evidencePhoto) {
              await uploadCommunityEvidenceMobile(token, {
                reportId: created.id,
                photo: evidencePhoto,
              }).catch(() => undefined);
            }
          }
          synced += 1;
        } catch (err) {
          failed += 1;
          const msg =
            err instanceof Error ? err.message : 'Gagal mengirim ulang data saat sinkronisasi.';
          remaining.push({
            ...item,
            status: 'FAILED',
            attempts: item.attempts + 1,
            lastError: msg,
            updatedAt: new Date().toISOString(),
          });
        }
      }
      await replaceSubmissionQueue(remaining);
      setQueue(remaining);
      if (synced > 0) {
        await Promise.all([refreshMySubmissions(token), refreshPublicData()]);
      }
      return { synced, failed };
    } finally {
      syncInFlightRef.current = false;
      setSyncingQueue(false);
    }
  }, [isOnline, refreshMySubmissions, refreshPublicData, token]);

  useEffect(() => {
    let mounted = true;

    async function init() {
      const [doneOnboard, cachedSnapshot, storedQueue, savedToken, netState] =
        await Promise.all([
          hasCompletedOnboarding(),
          loadCachedPublicSnapshot(),
          loadSubmissionQueue(),
          getStoredSessionToken(),
          NetInfo.fetch(),
        ]);

      if (!mounted) return;
      setOnboarded(doneOnboard);
      setQueue(storedQueue);
      setIsOnline(Boolean(netState.isConnected ?? true));

      if (cachedSnapshot) {
        setEvents(cachedSnapshot.events);
        setReconciliation(cachedSnapshot.reconciliation);
        setIncidents(cachedSnapshot.incidents);
        setLastSyncedAt(cachedSnapshot.syncedAt);
        setIsUsingCachedData(true);
      }

      if (savedToken) {
        setToken(savedToken);
        try {
          const sessionInfo = await fetchSessionStatus(savedToken);
          if (mounted && sessionInfo.authenticated && sessionInfo.user) {
            setUser(sessionInfo.user);
            void refreshMySubmissions(savedToken);
          } else if (mounted) {
            await clearStoredSessionToken();
            setToken(null);
            setUser(null);
          }
        } catch {
          // Offline restore: keep token until connectivity returns
        }
      }

      setBootstrapped(true);
      void refreshPublicData();
    }

    void init();

    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = state.isConnected !== false;
      setIsOnline(online);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [refreshMySubmissions, refreshPublicData]);

  useEffect(() => {
    if (isOnline && token && queue.length > 0) {
      void syncOfflineQueue();
    }
  }, [isOnline, queue.length, syncOfflineQueue, token]);

  const completeOnboarding = useCallback(async () => {
    await markOnboardingCompleted();
    setOnboarded(true);
  }, []);

  const login = useCallback(
    async (params: {
      email?: string;
      password?: string;
      displayName?: string;
      role?: UserRole;
      accessKey?: string;
    }) => {
      const res = await loginMobileSession(params);
      await saveStoredSessionToken(res.sessionToken);
      setToken(res.sessionToken);
      setUser(res.user);
      await refreshMySubmissions(res.sessionToken);
    },
    [refreshMySubmissions]
  );

  const requestRegisterOtp = useCallback(
    async (params: { displayName: string; email: string; password: string }) => {
      return requestMobileRegisterOtp(params);
    },
    []
  );

  const confirmRegisterOtp = useCallback(
    async (params: {
      displayName: string;
      email: string;
      password: string;
      otpCode: string;
    }) => {
      const res = await confirmMobileRegisterOtp(params);
      await saveStoredSessionToken(res.sessionToken);
      setToken(res.sessionToken);
      setUser(res.user);
      await refreshMySubmissions(res.sessionToken);
    },
    [refreshMySubmissions]
  );

  const logout = useCallback(async () => {
    await clearStoredSessionToken();
    setToken(null);
    setUser(null);
    setMyNeeds([]);
    setMyDeliveries([]);
    setMyReports([]);
  }, []);

  const submitFieldReport = useCallback(
    async (
      payload: QueuedSubmissionPayload
    ): Promise<{
      queued: boolean;
      referenceId: string;
      evidenceUploaded?: boolean;
      evidenceWarning?: string;
    }> => {
      if (!token) {
        throw new ApiClientError('Masuk terlebih dahulu sebelum mengirim laporan.', 401, 'AUTH_REQUIRED');
      }
      const submissionId = createClientSubmissionId('mob');

      if (!isOnline) {
        const nextQueue = await enqueueSubmission(payload, submissionId);
        setQueue(nextQueue);
        return { queued: true, referenceId: submissionId };
      }

      try {
        let recordId = '';
        let evidenceUploaded = false;
        let evidenceWarning: string | undefined;

        if (payload.kind === 'need') {
          const { kind: _k, evidencePhoto, ...needData } = payload;
          const res = await submitAidNeed(token, needData, submissionId);
          recordId = res.id;
          if (evidencePhoto) {
            try {
              await uploadAidEvidenceMobile(token, {
                targetType: 'AID_NEED',
                targetId: recordId,
                photo: evidencePhoto,
              });
              evidenceUploaded = true;
            } catch (evErr) {
              evidenceWarning =
                evErr instanceof Error
                  ? evErr.message
                  : 'Catatan kebutuhan tersimpan, tetapi foto bukti gagal diunggah.';
            }
          }
        } else if (payload.kind === 'delivery') {
          const { kind: _k, evidencePhoto, ...deliveryData } = payload;
          const res = await submitAidDelivery(token, deliveryData, submissionId);
          recordId = res.id;
          if (evidencePhoto) {
            try {
              await uploadAidEvidenceMobile(token, {
                targetType: 'AID_DELIVERY',
                targetId: recordId,
                photo: evidencePhoto,
              });
              evidenceUploaded = true;
            } catch (evErr) {
              evidenceWarning =
                evErr instanceof Error
                  ? evErr.message
                  : 'Catatan penyaluran tersimpan, tetapi foto bukti gagal diunggah.';
            }
          }
        } else {
          const { kind: _k, evidencePhoto, ...repData } = payload;
          const res = await submitCommunityReport(token, repData, submissionId);
          recordId = res.id;
          if (evidencePhoto) {
            try {
              await uploadCommunityEvidenceMobile(token, {
                reportId: recordId,
                photo: evidencePhoto,
              });
              evidenceUploaded = true;
            } catch (evErr) {
              evidenceWarning =
                evErr instanceof Error
                  ? evErr.message
                  : 'Laporan tersimpan, tetapi foto bukti gagal diunggah.';
            }
          }
        }

        await refreshMySubmissions(token);
        return { queued: false, referenceId: recordId, evidenceUploaded, evidenceWarning };
      } catch (err) {
        // Queue automatically only on network / timeout failure — never swallow validation or auth errors
        if (err instanceof ApiClientError && (err.status === 0 || err.status === 408)) {
          const nextQueue = await enqueueSubmission(payload, submissionId);
          setQueue(nextQueue);
          return { queued: true, referenceId: submissionId };
        }
        throw err;
      }
    },
    [isOnline, refreshMySubmissions, token]
  );

  return (
    <AppContext.Provider
      value={{
        bootstrapped,
        onboarded,
        isOnline,
        isUsingCachedData,
        lastSyncedAt,
        loadingData,
        syncingQueue,
        user,
        token,
        events,
        reconciliation,
        incidents,
        myNeeds,
        myDeliveries,
        myReports,
        queue,
        completeOnboarding,
        refreshPublicData,
        refreshMySubmissions: () => refreshMySubmissions(token),
        login,
        requestRegisterOtp,
        confirmRegisterOtp,
        logout,
        submitFieldReport,
        syncOfflineQueue,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider.');
  return ctx;
}
