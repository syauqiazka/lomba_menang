import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import {
  EmptyStateCard,
  SectionCard,
  StatusPill,
} from '../../src/components/UiPrimitives';
import { fetchEventDetail } from '../../src/lib/api-client';
import {
  formatWibTimestamp,
  loadCachedEventDetail,
  saveCachedEventDetail,
} from '../../src/lib/offline-store';
import { COLORS, SPACING } from '../../src/theme/tokens';
import type { DisasterEventDetailDTO } from '../../src/types/api';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [detail, setDetail] = useState<DisasterEventDetailDTO | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    let active = true;

    async function load() {
      const cached = await loadCachedEventDetail(String(id));
      if (cached && active) {
        setDetail(cached);
        setFromCache(true);
        setLoading(false);
      }

      try {
        const fresh = await fetchEventDetail(String(id));
        await saveCachedEventDetail(fresh);
        if (active) {
          setDetail(fresh);
          setFromCache(false);
          setLoading(false);
        }
      } catch {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [id]);

  if (loading && !detail) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.navy} />
      </View>
    );
  }

  if (!detail) {
    return (
      <View style={[styles.root, { padding: SPACING.md }]}>
        <EmptyStateCard
          title="Detail kejadian belum tersedia"
          message="Pastikan koneksi tersedia untuk menyinkronkan profil kejadian ini."
        />
      </View>
    );
  }

  const { event, impacts, reconciliation, timeline } = detail;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <SectionCard>
        <View style={styles.rowBetween}>
          <StatusPill label={event.typeLabel} tone="navy" />
          {fromCache ? <StatusPill label="SNAPSHOT OFFLINE" tone="warn" /> : null}
        </View>
        <Text style={styles.title}>{event.name}</Text>
        <Text style={styles.meta}>
          Tanggal Kejadian: {formatWibTimestamp(event.occurredAt)}
        </Text>
        {event.description ? <Text style={styles.body}>{event.description}</Text> : null}
      </SectionCard>

      <SectionCard>
        <Text style={styles.sectionTitle}>Rekonsiliasi Kebutuhan vs Bantuan Terkonfirmasi</Text>
        {reconciliation.rows.length === 0 ? (
          <Text style={styles.body}>
            Belum cukup data untuk menghitung selisih kebutuhan. ({reconciliation.unverifiedNeedCount}{' '}
            kebutuhan menunggu verifikasi)
          </Text>
        ) : (
          reconciliation.rows.map((row) => (
            <View key={row.key} style={styles.recBox}>
              <View style={styles.rowBetween}>
                <Text style={styles.recTitle}>
                  {row.itemName} ({row.regionName})
                </Text>
                <StatusPill label={row.statusLabel} tone={row.remainingQuantity === 0 ? 'safe' : 'warn'} />
              </View>
              <Text style={styles.meta}>
                Kebutuhan Valid: {row.totalVerifiedNeed} {row.normalizedUnit} · Terkonfirmasi Diterima:{' '}
                {row.totalConfirmedReceived} {row.normalizedUnit}
              </Text>
              <Text style={styles.meta}>
                Dijanjikan/Jalan (tidak dihitung diterima): {row.pledgedOrInTransitQuantity}{' '}
                {row.normalizedUnit} · Sisa Kebutuhan: {row.remainingQuantity} {row.normalizedUnit}
                {row.surplusQuantity > 0
                  ? ` · Surplus: +${row.surplusQuantity} ${row.normalizedUnit}`
                  : ''}
              </Text>
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard>
        <Text style={styles.sectionTitle}>Wilayah Terdampak ({impacts.length})</Text>
        {impacts.length === 0 ? (
          <Text style={styles.meta}>Belum ada rincian wilayah dampak tercatat.</Text>
        ) : (
          impacts.slice(0, 12).map((imp) => (
            <View key={imp.id} style={styles.impRow}>
              <Text style={styles.recTitle}>
                {imp.regionName} ({imp.regionCode})
              </Text>
              <Text style={styles.meta}>
                {imp.status ?? 'BELUM_TERVERIFIKASI'} · Pengungsi: {imp.displacedCount ?? 0} · Sumber:{' '}
                {imp.sourcePublisher ?? imp.sourceTitle ?? 'Resmi'}
              </Text>
            </View>
          ))
        )}
      </SectionCard>

      <SectionCard>
        <Text style={styles.sectionTitle}>Timeline Sumber &amp; Verifikasi ({timeline.length})</Text>
        {timeline.slice(0, 10).map((t) => (
          <View key={t.id} style={styles.impRow}>
            <Text style={styles.recTitle}>{t.title}</Text>
            <Text style={styles.meta}>
              {formatWibTimestamp(t.timestamp)} · {t.statusLabel}
            </Text>
            <Text style={styles.body}>{t.detail}</Text>
          </View>
        ))}
      </SectionCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.canvas },
  content: { padding: SPACING.md, paddingBottom: 36 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  title: { fontSize: 19, fontWeight: '800', color: COLORS.navyDark, marginBottom: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.navyDark, marginBottom: 8 },
  body: { fontSize: 13, color: COLORS.text, lineHeight: 19, marginTop: 4 },
  meta: { fontSize: 12, color: COLORS.muted, lineHeight: 18 },
  recBox: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  recTitle: { fontSize: 13, fontWeight: '700', color: COLORS.navyDark, flex: 1 },
  impRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
});
