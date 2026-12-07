import React from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  EmptyStateCard,
  OfflineBanner,
  PrimaryButton,
  SectionCard,
  StatusPill,
} from '../../src/components/UiPrimitives';
import { useApp } from '../../src/context/AppContext';
import { formatWibTimestamp } from '../../src/lib/offline-store';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';

export default function BerandaScreen() {
  const router = useRouter();
  const {
    isOnline,
    isUsingCachedData,
    lastSyncedAt,
    loadingData,
    events,
    reconciliation,
    incidents,
    queue,
    refreshPublicData,
  } = useApp();

  const summaryStatusAvailable = reconciliation?.summaryStatus === 'AVAILABLE';

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={loadingData} onRefresh={() => void refreshPublicData()} />
      }
    >
      <OfflineBanner
        isOnline={isOnline}
        isUsingCachedData={isUsingCachedData}
        lastSyncedAt={lastSyncedAt}
        pendingCount={queue.length}
      />

      <View style={styles.heroCard}>
        <Text style={styles.eyebrow}>TRANSAPARANSI KEBENCANAAN INDONESIA</Text>
        <Text style={styles.heroTitle}>
          Ketahui di mana bencana terjadi, apa yang dibutuhkan, dan bantuan apa yang benar-benar diterima.
        </Text>
        <Text style={styles.heroSub}>
          Janji bantuan dan bantuan dalam perjalanan dicatat terpisah dan tidak pernah mengurangi total sisa kebutuhan.
        </Text>
        <View style={styles.heroActions}>
          <Pressable
            onPress={() => router.push('/(tabs)/peta')}
            style={styles.heroBtnPrimary}
          >
            <Ionicons name="map-outline" size={16} color={COLORS.navy} />
            <Text style={styles.heroBtnPrimaryText}>Buka Peta</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/asisten')}
            style={styles.heroBtnGhost}
          >
            <Ionicons name="sparkles-outline" size={16} color="#ffffff" />
            <Text style={styles.heroBtnGhostText}>Analis AI (Read-Only)</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.kpiRow}>
        <SectionCard style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Kejadian Resmi</Text>
          <Text style={styles.kpiValue}>{events.length}</Text>
          <Text style={styles.kpiNote}>Terdaftar di sistem</Text>
        </SectionCard>
        <SectionCard style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Feed Titik Bencana</Text>
          <Text style={styles.kpiValue}>{incidents.length}</Text>
          <Text style={styles.kpiNote}>BMKG / BNPB / MAGMA</Text>
        </SectionCard>
      </View>

      <SectionCard>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Ringkasan Rekonsiliasi Bantuan</Text>
          <StatusPill
            label={summaryStatusAvailable ? 'VERIFIED ONLY' : 'BELUM CUKUP DATA'}
            tone={summaryStatusAvailable ? 'safe' : 'warn'}
          />
        </View>

        {!reconciliation ? (
          <Text style={styles.mutedText}>
            Belum ada data rekonsiliasi yang tersinkronkan. Tarik ke bawah untuk menyegarkan.
          </Text>
        ) : reconciliation.rows.length === 0 ? (
          <EmptyStateCard
            title="Belum cukup data untuk menghitung selisih kebutuhan"
            message={`Antrean verifikasi saat ini: ${reconciliation.unverifiedNeedCount} kebutuhan & ${reconciliation.unverifiedDeliveryCount} bantuan menunggu pemeriksaan verifikator manusia.`}
            icon="shield-checkmark-outline"
          />
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={styles.mutedText}>{reconciliation.summaryLabel}</Text>
            {reconciliation.rows.slice(0, 4).map((row) => (
              <Pressable
                key={row.key}
                onPress={() =>
                  router.push({
                    pathname: '/kejadian/[id]',
                    params: { id: row.disasterEventId },
                  })
                }
                style={styles.reconcileRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>{row.itemName}</Text>
                  <Text style={styles.rowSub}>
                    {row.regionName} · Butuh {row.totalVerifiedNeed} {row.normalizedUnit} · Diterima{' '}
                    {row.totalConfirmedReceived} {row.normalizedUnit}
                  </Text>
                </View>
                <Text style={styles.gapText}>
                  Sisa {row.remainingQuantity} {row.normalizedUnit}
                  {row.surplusQuantity > 0
                    ? ` (+${row.surplusQuantity})`
                    : ''}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </SectionCard>

      <Text style={styles.groupHeading}>Kejadian Bencana Prioritas</Text>
      {events.length === 0 ? (
        <EmptyStateCard
          title="Belum ada data kejadian yang tersedia"
          message="Tidak adanya catatan pada halaman ini bukan berarti wilayah bebas risiko bencana."
        />
      ) : (
        events.slice(0, 6).map((ev) => (
          <Pressable
            key={ev.id}
            onPress={() =>
              router.push({
                pathname: '/kejadian/[id]',
                params: { id: ev.id },
              })
            }
          >
            <SectionCard>
              <View style={styles.sectionHeader}>
                <StatusPill
                  label={ev.typeLabel}
                  tone={ev.nature === 'GEOLOGICAL' ? 'warn' : 'navy'}
                />
                {ev.isSimulation ? <StatusPill label="SIMULASI" tone="warn" /> : null}
              </View>
              <Text style={styles.eventTitle}>{ev.name}</Text>
              <Text style={styles.rowSub}>
                {ev.impactedRegionsCount} wilayah terdampak · {ev.verifiedNeedsCount} kebutuhan terverifikasi ·{' '}
                {ev.confirmedDeliveriesCount} bantuan terkonfirmasi diterima
              </Text>
              <Text style={styles.metaTime}>
                Pembaruan: {formatWibTimestamp(ev.updatedAt)}
              </Text>
            </SectionCard>
          </Pressable>
        ))
      )}

      <View style={{ marginTop: SPACING.sm }}>
        <PrimaryButton
          label="+ Laporkan Kebutuhan / Kondisi Lapangan"
          onPress={() => router.push('/(tabs)/laporan')}
        />
      </View>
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
  heroCard: {
    backgroundColor: COLORS.navy,
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    gap: 10,
  },
  eyebrow: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 19,
    fontWeight: '800',
    lineHeight: 26,
  },
  heroSub: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 13,
    lineHeight: 19,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  heroBtnPrimary: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.md,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroBtnPrimaryText: {
    color: COLORS.navy,
    fontWeight: '700',
    fontSize: 13,
  },
  heroBtnGhost: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroBtnGhostText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
  },
  kpiLabel: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '600',
  },
  kpiValue: {
    fontSize: 26,
    fontWeight: '800',
    color: COLORS.navyDark,
    marginVertical: 4,
  },
  kpiNote: {
    fontSize: 11,
    color: COLORS.muted,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navyDark,
  },
  mutedText: {
    fontSize: 13,
    color: COLORS.muted,
    lineHeight: 19,
  },
  reconcileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 10,
    borderRadius: RADII.md,
    backgroundColor: COLORS.canvas,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.navyDark,
  },
  rowSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
    lineHeight: 17,
  },
  gapText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.danger,
  },
  groupHeading: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.navyDark,
    marginTop: SPACING.xs,
    marginBottom: SPACING.sm,
  },
  eventTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.navyDark,
    marginBottom: 4,
  },
  metaTime: {
    fontSize: 11,
    color: COLORS.muted,
    marginTop: 6,
  },
});
