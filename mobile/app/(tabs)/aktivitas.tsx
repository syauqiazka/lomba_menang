import React from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  EmptyStateCard,
  OfflineBanner,
  PrimaryButton,
  SectionCard,
  StatusPill,
} from '../../src/components/UiPrimitives';
import { useApp } from '../../src/context/AppContext';
import { formatWibTimestamp } from '../../src/lib/offline-store';
import { COLORS, SPACING } from '../../src/theme/tokens';
import { AID_DELIVERY_STAGE_LABELS } from '../../src/types/api';

function statusTone(status: string): 'safe' | 'warn' | 'danger' | 'neutral' {
  if (status === 'VERIFIED' || status === 'APPROVED' || status === 'CONFIRMED') return 'safe';
  if (status === 'NEEDS_REVISION' || status === 'NEEDS_MORE_INFORMATION') return 'warn';
  if (status === 'REJECTED') return 'danger';
  return 'neutral';
}

export default function AktivitasScreen() {
  const router = useRouter();
  const {
    user,
    isOnline,
    isUsingCachedData,
    lastSyncedAt,
    loadingData,
    syncingQueue,
    queue,
    myNeeds,
    myDeliveries,
    myReports,
    refreshMySubmissions,
    syncOfflineQueue,
  } = useApp();

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={loadingData} onRefresh={() => void refreshMySubmissions()} />
      }
    >
      <OfflineBanner
        isOnline={isOnline}
        isUsingCachedData={isUsingCachedData}
        lastSyncedAt={lastSyncedAt}
        pendingCount={queue.length}
      />

      {queue.length > 0 && (
        <SectionCard>
          <View style={styles.rowBetween}>
            <Text style={styles.sectionTitle}>Antrean Sinkronisasi Offline ({queue.length})</Text>
            <StatusPill label="PENDING" tone="warn" />
          </View>
          <Text style={styles.mutedText}>
            Setiap item membawa ID idempotensi unik agar sinkronisasi ulang tidak pernah menggandakan data di server.
          </Text>
          {queue.map((item) => (
            <View key={item.clientSubmissionId} style={styles.queueItem}>
              <Text style={styles.itemTitle}>
                {item.payload.kind === 'need'
                  ? `Kebutuhan: ${item.payload.itemName}`
                  : item.payload.kind === 'delivery'
                    ? `Penyaluran: ${item.payload.itemName}`
                    : `Laporan: ${item.payload.title}`}
              </Text>
              <Text style={styles.itemMeta}>
                Ref: {item.clientSubmissionId} · Dibuat {formatWibTimestamp(item.createdAt)}
              </Text>
              {item.lastError ? <Text style={styles.errText}>{item.lastError}</Text> : null}
            </View>
          ))}
          <View style={{ marginTop: 10 }}>
            <PrimaryButton
              label={syncingQueue ? 'Menyinkronkan…' : 'Sinkronkan Sekarang'}
              disabled={!isOnline || syncingQueue}
              onPress={() => void syncOfflineQueue()}
            />
          </View>
        </SectionCard>
      )}

      {!user ? (
        <EmptyStateCard
          title="Masuk untuk Melihat Riwayat Verifikasi Anda"
          message="Catatan kebutuhan dan laporan lapangan yang Anda ajukan akan tampil lengkap beserta catatan reviewer di sini."
          icon="document-text-outline"
        />
      ) : null}

      {!user ? (
        <View style={{ marginTop: SPACING.md }}>
          <PrimaryButton label="Masuk Akun ResQMap" onPress={() => router.push('/auth')} />
        </View>
      ) : (
        <>
          <Text style={styles.groupTitle}>Kebutuhan Tercatat Saya ({myNeeds.length})</Text>
          {myNeeds.length === 0 ? (
            <EmptyStateCard
              title="Belum ada pengajuan kebutuhan"
              message="Catatan kebutuhan yang Anda kirim akan muncul beserta hasil tinjauan verifikator."
            />
          ) : (
            myNeeds.map((n) => (
              <SectionCard key={n.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>
                    {n.itemName} ({n.quantity} {n.unit})
                  </Text>
                  <StatusPill label={n.verificationStatus} tone={statusTone(n.verificationStatus)} />
                </View>
                <Text style={styles.itemMeta}>
                  {n.regionName} · {formatWibTimestamp(n.reportedAt)}
                </Text>
                {n.latestReviewNotes ? (
                  <Text style={styles.reviewNote}>Catatan Reviewer: {n.latestReviewNotes}</Text>
                ) : null}
              </SectionCard>
            ))
          )}

          <Text style={[styles.groupTitle, { marginTop: SPACING.md }]}>
            Penyaluran Bantuan Saya ({myDeliveries.length})
          </Text>
          {myDeliveries.length === 0 ? (
            <EmptyStateCard
              title="Belum ada catatan penyaluran bantuan"
              message="Catatan penyaluran berstatus PLEDGED, IN_TRANSIT, maupun CONFIRMED_RECEIVED akan muncul beserta status verifikasinya."
            />
          ) : (
            myDeliveries.map((d) => (
              <SectionCard key={d.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>
                    {d.itemName} ({d.quantity} {d.unit})
                  </Text>
                  <StatusPill label={d.verificationStatus} tone={statusTone(d.verificationStatus)} />
                </View>
                <Text style={styles.itemMeta}>
                  {AID_DELIVERY_STAGE_LABELS[d.deliveryStage]} · {d.regionName} · {d.providerName}
                </Text>
                {d.latestReviewNotes ? (
                  <Text style={styles.reviewNote}>Catatan Reviewer: {d.latestReviewNotes}</Text>
                ) : null}
              </SectionCard>
            ))
          )}

          <Text style={[styles.groupTitle, { marginTop: SPACING.md }]}>
            Laporan Komunitas Saya ({myReports.length})
          </Text>
          {myReports.length === 0 ? (
            <EmptyStateCard
              title="Belum ada laporan komunitas"
              message="Laporan lapangan Anda diproses melalui pre-moderasi sebelum dipublikasikan."
            />
          ) : (
            myReports.map((rep) => (
              <SectionCard key={rep.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>{rep.title}</Text>
                  <StatusPill
                    label={rep.moderationStatus ?? rep.verificationLabel}
                    tone={statusTone(rep.moderationStatus ?? rep.verificationLabel)}
                  />
                </View>
                <Text style={styles.itemMeta}>
                  {rep.regencyName}, {rep.provinceName} · {formatWibTimestamp(rep.submittedAt)}
                </Text>
                {rep.verificationSummary ? (
                  <Text style={styles.reviewNote}>Ringkasan: {rep.verificationSummary}</Text>
                ) : null}
              </SectionCard>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  content: {
    padding: SPACING.md,
    paddingBottom: 36,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navyDark,
  },
  groupTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.navyDark,
    marginBottom: SPACING.sm,
  },
  mutedText: {
    fontSize: 12,
    color: COLORS.muted,
    marginBottom: 8,
  },
  queueItem: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  itemTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.navyDark,
  },
  itemMeta: {
    fontSize: 12,
    color: COLORS.muted,
  },
  errText: {
    fontSize: 12,
    color: COLORS.danger,
    marginTop: 4,
  },
  reviewNote: {
    fontSize: 12,
    color: COLORS.navy,
    marginTop: 6,
    backgroundColor: '#f1f5f7',
    padding: 8,
    borderRadius: 8,
  },
});
