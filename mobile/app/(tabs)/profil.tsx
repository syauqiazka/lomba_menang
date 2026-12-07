import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  PrimaryButton,
  SectionCard,
  StatusPill,
} from '../../src/components/UiPrimitives';
import { useApp } from '../../src/context/AppContext';
import { getApiBaseUrl } from '../../src/lib/api-client';
import { formatWibTimestamp } from '../../src/lib/offline-store';
import { COLORS, SPACING } from '../../src/theme/tokens';

const OFFICIAL_CHANNELS = [
  { name: 'Call Center BNPB', detail: '117 · Pusat Pengendalian Operasi Nasional', url: 'https://bnpb.go.id' },
  { name: 'Basarnas Darurat', detail: '115 · Pencarian dan Pertolongan', url: 'https://basarnas.go.id' },
  { name: 'Palang Merah Indonesia (PMI)', detail: 'Saluran Resmi Kemanusiaan', url: 'https://pmi.or.id' },
  { name: 'BMKG Peringatan Dini', detail: 'Informasi Gempa & Cuaca Resmi', url: 'https://www.bmkg.go.id' },
];

export default function ProfilScreen() {
  const router = useRouter();
  const { user, isOnline, lastSyncedAt, queue, refreshPublicData, logout } = useApp();

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <SectionCard>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Identitas Akun</Text>
          <StatusPill label={user ? user.role : 'TAMU'} tone={user ? 'safe' : 'neutral'} />
        </View>
        {user ? (
          <>
            <Text style={styles.userName}>{user.displayName}</Text>
            <Text style={styles.muted}>ID: {user.userId}</Text>
            {user.emailMasked ? (
              <Text style={styles.muted}>
                Email: {user.emailMasked} ({user.emailVerified ? 'Terverifikasi' : 'Belum terverifikasi'})
              </Text>
            ) : null}
            <View style={{ marginTop: SPACING.md, gap: 8 }}>
              {(user.role === 'MODERATOR' || user.role === 'ADMIN') && (
                <PrimaryButton
                  label="Buka Portal Verifikator"
                  onPress={() => router.push('/verifikasi')}
                />
              )}
              <PrimaryButton variant="danger" label="Keluar" onPress={() => void logout()} />
            </View>
          </>
        ) : (
          <>
            <Text style={styles.muted}>
              Anda menjelajah dalam mode publik. Masuk untuk mencatat kebutuhan wilayah, laporan
              lapangan, dan melacak riwayat verifikasi.
            </Text>
            <View style={{ marginTop: SPACING.md }}>
              <PrimaryButton label="Masuk / Daftar Akun" onPress={() => router.push('/auth')} />
            </View>
          </>
        )}
      </SectionCard>

      <SectionCard>
        <Text style={styles.sectionTitle}>Status Sinkronisasi &amp; Backend Bersama</Text>
        <Text style={styles.muted}>Server API: {getApiBaseUrl()}</Text>
        <Text style={styles.muted}>Koneksi: {isOnline ? 'Online' : 'Offline (Mode Snapshot)'}</Text>
        <Text style={styles.muted}>Sinkronisasi Terakhir: {formatWibTimestamp(lastSyncedAt)}</Text>
        <Text style={styles.muted}>Antrean Tertunda: {queue.length} laporan</Text>
        <View style={{ marginTop: SPACING.md, gap: 8 }}>
          <PrimaryButton
            variant="secondary"
            label="Segarkan Snapshot Publik Sekarang"
            onPress={() => void refreshPublicData()}
          />
          <PrimaryButton
            variant="secondary"
            label="Buka Asisten Analis AI (Read-Only)"
            onPress={() => router.push('/asisten')}
          />
        </View>
      </SectionCard>

      <SectionCard>
        <Text style={styles.sectionTitle}>Saluran Resmi Pemerintah (0% Donasi di Aplikasi)</Text>
        <Text style={styles.muted}>
          ResQMap tidak mengumpulkan donasi, tidak menampilkan rekening bank pribadi, dan tidak
          memproses transaksi pembayaran. Gunakan saluran resmi di bawah ini untuk bantuan langsung:
        </Text>
        <View style={{ marginTop: 10, gap: 8 }}>
          {OFFICIAL_CHANNELS.map((ch) => (
            <View key={ch.name} style={styles.channelRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.channelTitle}>{ch.name}</Text>
                <Text style={styles.muted}>{ch.detail}</Text>
              </View>
              <Text
                onPress={() => void Linking.openURL(ch.url)}
                style={styles.linkText}
              >
                Buka →
              </Text>
            </View>
          ))}
        </View>
      </SectionCard>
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
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.navyDark,
    marginBottom: 4,
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.navy,
    marginBottom: 4,
  },
  muted: {
    fontSize: 12,
    color: COLORS.muted,
    lineHeight: 18,
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  channelTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navyDark,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.teal,
    paddingLeft: 12,
  },
});
