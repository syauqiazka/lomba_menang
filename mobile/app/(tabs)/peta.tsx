import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import {
  EmptyStateCard,
  OfflineBanner,
  PrimaryButton,
  SectionCard,
  StatusPill,
} from '../../src/components/UiPrimitives';
import { useApp } from '../../src/context/AppContext';
import { INDONESIAN_PROVINCES } from '../../src/data/provinces';
import { getApiBaseUrl } from '../../src/lib/api-client';
import { formatWibTimestamp } from '../../src/lib/offline-store';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';
import type { DisasterIncidentDTO, IncidentCategory } from '../../src/types/api';

const CATEGORIES: Array<{ id: 'ALL' | IncidentCategory; label: string }> = [
  { id: 'ALL', label: 'Semua' },
  { id: 'EARTHQUAKE', label: 'Gempa' },
  { id: 'FLOOD', label: 'Banjir' },
  { id: 'LANDSLIDE', label: 'Longsor' },
  { id: 'EXTREME_WEATHER', label: 'Cuaca Ekstrem' },
  { id: 'VOLCANO', label: 'Gunung Api' },
  { id: 'OTHER', label: 'Karhutla' },
];

export default function PetaScreen() {
  const router = useRouter();
  const { isOnline, isUsingCachedData, lastSyncedAt, incidents, events, queue } = useApp();

  const [category, setCategory] = useState<'ALL' | IncidentCategory>('ALL');
  const [selectedProv, setSelectedProv] = useState<string>('');
  const [viewMode, setViewMode] = useState<'list' | 'webview'>('list');
  const [selectedIncident, setSelectedIncident] = useState<DisasterIncidentDTO | null>(null);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (category !== 'ALL' && inc.category !== category) return false;
      if (selectedProv && inc.provinceCode !== selectedProv) return false;
      return true;
    });
  }, [category, incidents, selectedProv]);

  const mapUrl = useMemo(() => {
    const base = getApiBaseUrl();
    return selectedProv ? `${base}/peta?prov=${encodeURIComponent(selectedProv)}` : `${base}/peta`;
  }, [selectedProv]);

  return (
    <View style={styles.root}>
      <View style={styles.topControls}>
        <OfflineBanner
          isOnline={isOnline}
          isUsingCachedData={isUsingCachedData}
          lastSyncedAt={lastSyncedAt}
          pendingCount={queue.length}
        />

        <View style={styles.modeSwitch}>
          <Pressable
            onPress={() => setViewMode('list')}
            style={[styles.modeBtn, viewMode === 'list' && styles.modeBtnActive]}
          >
            <Ionicons
              name="list-outline"
              size={15}
              color={viewMode === 'list' ? '#ffffff' : COLORS.navy}
            />
            <Text style={[styles.modeBtnText, viewMode === 'list' && { color: '#ffffff' }]}>
              Ringan &amp; Offline ({filteredIncidents.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setViewMode('webview')}
            disabled={!isOnline}
            style={[
              styles.modeBtn,
              viewMode === 'webview' && styles.modeBtnActive,
              !isOnline && { opacity: 0.45 },
            ]}
          >
            <Ionicons
              name="map-outline"
              size={15}
              color={viewMode === 'webview' ? '#ffffff' : COLORS.navy}
            />
            <Text style={[styles.modeBtnText, viewMode === 'webview' && { color: '#ffffff' }]}>
              Peta Vektor WebView
            </Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => {
              const active = category === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCategory(c.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && { color: '#ffffff' }]}>{c.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      </View>

      {viewMode === 'webview' && isOnline ? (
        <View style={{ flex: 1 }}>
          <WebView source={{ uri: mapUrl }} style={{ flex: 1 }} startInLoadingState />
        </View>
      ) : (
        <FlatList
          data={filteredIncidents}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View style={{ marginBottom: SPACING.sm }}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.chipRow}>
                  <Pressable
                    onPress={() => setSelectedProv('')}
                    style={[styles.provChip, !selectedProv && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, !selectedProv && { color: '#ffffff' }]}>
                      Semua Provinsi (38)
                    </Text>
                  </Pressable>
                  {INDONESIAN_PROVINCES.map((p) => {
                    const active = selectedProv === p.code;
                    return (
                      <Pressable
                        key={p.code}
                        onPress={() => setSelectedProv(active ? '' : p.code)}
                        style={[styles.provChip, active && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, active && { color: '#ffffff' }]}>
                          {p.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </View>
          }
          ListEmptyComponent={
            <EmptyStateCard
              title="Belum ada kejadian pada filter ini"
              message="Tidak adanya laporan pada daftar ini tidak membuktikan wilayah bebas risiko bencana."
              icon="compass-outline"
            />
          }
          renderItem={({ item }) => (
            <Pressable onPress={() => setSelectedIncident(item)}>
              <SectionCard>
                <View style={styles.cardTop}>
                  <StatusPill
                    label={item.categoryLabel}
                    tone={item.severity === 'high' ? 'danger' : 'warn'}
                  />
                  <Text style={styles.precisionText}>{item.precisionLabel}</Text>
                </View>
                <Text style={styles.itemTitle}>{item.title}</Text>
                <Text style={styles.itemLoc}>{item.locationText}</Text>
                <Text style={styles.itemMeta}>
                  {formatWibTimestamp(item.occurredAt)} · Sumber: {item.source?.publisher ?? item.source?.title ?? 'Resmi'}
                </Text>
              </SectionCard>
            </Pressable>
          )}
        />
      )}

      <Modal
        visible={Boolean(selectedIncident)}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedIncident(null)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheet}>
            {selectedIncident ? (
              <>
                <View style={styles.cardTop}>
                  <StatusPill label={selectedIncident.categoryLabel} tone="navy" />
                  <Pressable
                    onPress={() => setSelectedIncident(null)}
                    style={{ minWidth: 44, minHeight: 44, alignItems: 'flex-end' }}
                  >
                    <Ionicons name="close" size={24} color={COLORS.navy} />
                  </Pressable>
                </View>
                <Text style={styles.sheetTitle}>{selectedIncident.title}</Text>
                <Text style={styles.sheetBody}>{selectedIncident.summary}</Text>
                <Text style={styles.itemMeta}>
                  Lokasi: {selectedIncident.locationText} ({selectedIncident.coordinates[1].toFixed(3)},{' '}
                  {selectedIncident.coordinates[0].toFixed(3)})
                </Text>
                <Text style={styles.itemMeta}>
                  Waktu Kejadian: {formatWibTimestamp(selectedIncident.occurredAt)}
                </Text>
                <Text style={styles.itemMeta}>
                  Sumber: {selectedIncident.source?.publisher ?? selectedIncident.source?.title ?? 'Instansi Resmi'}
                </Text>
                <View style={{ marginTop: SPACING.md, gap: 8 }}>
                  {events[0] ? (
                    <PrimaryButton
                      label="Lihat Rekonsiliasi Kebutuhan Kejadian"
                      onPress={() => {
                        setSelectedIncident(null);
                        router.push({
                          pathname: '/kejadian/[id]',
                          params: { id: events[0].id },
                        });
                      }}
                    />
                  ) : null}
                  <PrimaryButton
                    variant="secondary"
                    label="Catat Kebutuhan untuk Wilayah Ini"
                    onPress={() => {
                      setSelectedIncident(null);
                      router.push('/(tabs)/laporan');
                    }}
                  />
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  topControls: {
    padding: SPACING.md,
    paddingBottom: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  modeSwitch: {
    flexDirection: 'row',
    gap: 8,
  },
  modeBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.canvas,
  },
  modeBtnActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.navy,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
  },
  provChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  chipActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.navy,
  },
  listContent: {
    padding: SPACING.md,
    paddingBottom: 32,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  precisionText: {
    fontSize: 11,
    color: COLORS.muted,
    fontWeight: '600',
  },
  itemTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navyDark,
  },
  itemLoc: {
    fontSize: 13,
    color: COLORS.text,
    marginTop: 2,
  },
  itemMeta: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8,19,27,0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: SPACING.lg,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.navyDark,
    marginBottom: 6,
  },
  sheetBody: {
    fontSize: 13,
    color: COLORS.text,
    lineHeight: 20,
    marginBottom: 8,
  },
});
