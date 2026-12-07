import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PrimaryButton } from '../src/components/UiPrimitives';
import { useApp } from '../src/context/AppContext';
import { COLORS, RADII, SPACING } from '../src/theme/tokens';

const SLIDES = [
  {
    icon: 'earth-outline' as const,
    title: 'Transparansi Kebutuhan & Bantuan Terkonfirmasi',
    body: 'ResQMap membantu warga, relawan, dan pemantau melihat di mana bencana terjadi, apa yang dibutuhkan warga terdampak, bantuan apa yang benar-benar telah diterima, dan selisih kebutuhan yang masih kurang.',
  },
  {
    icon: 'shield-checkmark-outline' as const,
    title: 'Janji Bantuan Tidak Dihitung sebagai Diterima',
    body: 'Hanya penyaluran berstatus Terkonfirmasi Diterima dan telah lolos verifikasi bukti manusia yang mengurangi total kebutuhan. ResQMap tidak mengumpulkan donasi atau uang.',
  },
  {
    icon: 'lock-closed-outline' as const,
    title: 'Perlindungan Privasi & Mode Offline Lapangan',
    body: 'Sesuai UU PDP No. 27/2022, nomor telepon, alamat rumah, dan identitas pribadi korban tidak dipublikasikan. Anda tetap dapat mencatat draf di area sinyal lemah dan menyinkronkan saat koneksi kembali.',
  },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { completeOnboarding } = useApp();
  const [step, setStep] = useState(0);
  const current = SLIDES[step];

  async function handleNext() {
    if (step < SLIDES.length - 1) {
      setStep(step + 1);
      return;
    }
    await completeOnboarding();
    router.replace('/(tabs)');
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.topTag}>
        <Text style={styles.topTagText}>RESQMAP MOBILE · INDONESIA</Text>
      </View>

      <View style={styles.center}>
        <View style={styles.iconCircle}>
          <Ionicons name={current.icon} size={42} color="#ffffff" />
        </View>
        <Text style={styles.title}>{current.title}</Text>
        <Text style={styles.body}>{current.body}</Text>
      </View>

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((_, idx) => (
            <View
              key={idx}
              style={[styles.dot, idx === step && styles.dotActive]}
            />
          ))}
        </View>
        <PrimaryButton
          label={step === SLIDES.length - 1 ? 'Mulai Gunakan ResQMap' : 'Lanjut'}
          onPress={() => void handleNext()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.canvas,
    padding: SPACING.xl,
    justifyContent: 'space-between',
  },
  topTag: {
    alignSelf: 'flex-start',
    backgroundColor: '#e6eff3',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  topTagText: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  center: {
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.sm,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.navyDark,
    lineHeight: 31,
  },
  body: {
    fontSize: 15,
    color: COLORS.muted,
    lineHeight: 23,
  },
  footer: {
    gap: SPACING.lg,
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.border,
  },
  dotActive: {
    width: 24,
    backgroundColor: COLORS.navy,
  },
});
