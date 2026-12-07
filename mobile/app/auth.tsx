import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { PrimaryButton, SectionCard } from '../src/components/UiPrimitives';
import { useApp } from '../src/context/AppContext';
import { apiRequest } from '../src/lib/api-client';
import { COLORS, RADII, SPACING } from '../src/theme/tokens';

type AuthMode = 'login' | 'register' | 'reset' | 'staff';

export default function AuthScreen() {
  const router = useRouter();
  const { login, requestRegisterOtp, confirmRegisterOtp } = useApp();

  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [staffRole, setStaffRole] = useState<'MODERATOR' | 'ADMIN'>('MODERATOR');
  const [accessKey, setAccessKey] = useState('');
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [resetRequested, setResetRequested] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleLogin() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await login({ email: email.trim(), password, role: 'APPLICANT' });
      router.replace('/(tabs)/profil');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestOtp() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const res = await requestRegisterOtp({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
      });
      setOtpSentTo(res.emailMasked);
      setNotice(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim OTP.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmOtp() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await confirmRegisterOtp({
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        otpCode: otpCode.trim(),
      });
      router.replace('/(tabs)/profil');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kode OTP tidak valid.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestReset() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/password-reset', {
        method: 'POST',
        body: { action: 'request', email: email.trim() },
      });
      setResetRequested(true);
      setNotice('Jika email terdaftar, kode OTP pemulihan kata sandi telah dikirim.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal meminta reset sandi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmReset() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/auth/password-reset', {
        method: 'POST',
        body: {
          action: 'confirm',
          email: email.trim(),
          code: otpCode.trim(),
          newPassword: password,
        },
      });
      setNotice('Kata sandi berhasil diperbarui. Silakan masuk.');
      setMode('login');
      setResetRequested(false);
      setOtpCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mereset kata sandi.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStaffLogin() {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await login({
        displayName: displayName.trim(),
        role: staffRole,
        accessKey: accessKey.trim(),
      });
      router.replace('/verifikasi');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kunci akses petugas tidak valid.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: COLORS.canvas }}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.tabRow}>
          {[
            { id: 'login' as const, label: 'Masuk' },
            { id: 'register' as const, label: 'Daftar OTP' },
            { id: 'reset' as const, label: 'Reset' },
            { id: 'staff' as const, label: 'Petugas' },
          ].map((tab) => (
            <Pressable
              key={tab.id}
              onPress={() => {
                setMode(tab.id);
                setError(null);
                setNotice(null);
              }}
              style={[styles.tabBtn, mode === tab.id && styles.tabBtnActive]}
            >
              <Text style={[styles.tabText, mode === tab.id && { color: '#ffffff' }]}>
                {tab.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <SectionCard>
          <Text style={styles.title}>
            {mode === 'login'
              ? 'Masuk Akun Pelapor ResQMap'
              : mode === 'register'
                ? 'Pendaftaran Akun + Verifikasi Email'
                : mode === 'staff'
                  ? 'Masuk Portal Verifikator / Admin'
                  : 'Pemulihan Kata Sandi via OTP'}
          </Text>
          <Text style={styles.subtitle}>
            Token sesi disimpan aman di Android Keystore / iOS Keychain via Expo SecureStore.
          </Text>

          {(mode === 'register' || mode === 'staff') && (
            <View style={styles.field}>
              <Text style={styles.label}>
                {mode === 'staff' ? 'Nama Petugas / Verifikator *' : 'Nama Lengkap / Organisasi *'}
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder={
                  mode === 'staff' ? 'Nama Reviewer / Administrator' : 'Contoh: Relawan Posko Flores Timur'
                }
                style={styles.input}
              />
            </View>
          )}

          {mode === 'staff' ? (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Peran Akses *</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['MODERATOR', 'ADMIN'] as const).map((r) => (
                    <Pressable
                      key={r}
                      onPress={() => setStaffRole(r)}
                      style={[
                        styles.tabBtn,
                        staffRole === r && styles.tabBtnActive,
                      ]}
                    >
                      <Text style={[styles.tabText, staffRole === r && { color: '#ffffff' }]}>
                        {r}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={styles.field}>
                <Text style={styles.label}>Kunci Akses Server *</Text>
                <TextInput
                  value={accessKey}
                  onChangeText={setAccessKey}
                  secureTextEntry
                  placeholder="Masukkan kunci akses petugas"
                  style={styles.input}
                />
              </View>
            </>
          ) : (
            <>
              <View style={styles.field}>
                <Text style={styles.label}>Email *</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="nama@domain.id"
                  style={styles.input}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>
                  {mode === 'reset' ? 'Kata Sandi Baru (min. 8 karakter) *' : 'Kata Sandi *'}
                </Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  placeholder="Minimal 8 karakter"
                  style={styles.input}
                />
              </View>
            </>
          )}

          {((mode === 'register' && otpSentTo) || (mode === 'reset' && resetRequested)) && (
            <View style={styles.field}>
              <Text style={styles.label}>Kode OTP 6 Digit *</Text>
              <TextInput
                value={otpCode}
                onChangeText={setOtpCode}
                keyboardType="number-pad"
                maxLength={6}
                placeholder="123456"
                style={styles.input}
              />
            </View>
          )}

          {error ? <Text style={styles.errorBox}>{error}</Text> : null}
          {notice ? <Text style={styles.noticeBox}>{notice}</Text> : null}

          {mode === 'login' && (
            <PrimaryButton
              label={submitting ? 'Memverifikasi…' : 'Masuk Sekarang'}
              disabled={submitting}
              onPress={() => void handleLogin()}
            />
          )}

          {mode === 'staff' && (
            <PrimaryButton
              label={submitting ? 'Memverifikasi Kunci…' : 'Masuk Portal Verifikator'}
              disabled={submitting}
              onPress={() => void handleStaffLogin()}
            />
          )}

          {mode === 'register' && !otpSentTo && (
            <PrimaryButton
              label={submitting ? 'Mengirim OTP…' : 'Kirim Kode OTP Pendaftaran'}
              disabled={submitting}
              onPress={() => void handleRequestOtp()}
            />
          )}

          {mode === 'register' && otpSentTo && (
            <PrimaryButton
              label={submitting ? 'Memverifikasi OTP…' : 'Konfirmasi OTP & Daftar'}
              disabled={submitting}
              onPress={() => void handleConfirmOtp()}
            />
          )}

          {mode === 'reset' && !resetRequested && (
            <PrimaryButton
              label={submitting ? 'Mengirim…' : 'Minta Kode OTP Reset Sandi'}
              disabled={submitting}
              onPress={() => void handleRequestReset()}
            />
          )}

          {mode === 'reset' && resetRequested && (
            <PrimaryButton
              label={submitting ? 'Menyimpan…' : 'Simpan Kata Sandi Baru'}
              disabled={submitting}
              onPress={() => void handleConfirmReset()}
            />
          )}
        </SectionCard>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: SPACING.lg,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: SPACING.md,
  },
  tabBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.navy,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.navyDark,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
  field: {
    marginBottom: SPACING.md,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
    marginBottom: 6,
  },
  input: {
    minHeight: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    color: COLORS.text,
  },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    color: COLORS.danger,
    padding: 10,
    borderRadius: RADII.sm,
    fontSize: 12,
    marginBottom: SPACING.md,
  },
  noticeBox: {
    backgroundColor: COLORS.forestBg,
    color: COLORS.forest,
    padding: 10,
    borderRadius: RADII.sm,
    fontSize: 12,
    marginBottom: SPACING.md,
  },
});
