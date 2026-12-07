import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  EmptyStateCard,
  PrimaryButton,
  SectionCard,
  StatusPill,
} from '../src/components/UiPrimitives';
import { useApp } from '../src/context/AppContext';
import {
  fetchVerificationQueue,
  submitVerificationDecision,
} from '../src/lib/api-client';
import { formatWibTimestamp } from '../src/lib/offline-store';
import { COLORS, RADII, SPACING } from '../src/theme/tokens';
import {
  AID_DELIVERY_STAGE_LABELS,
  type AidVerificationQueueDTO,
  type AidVerificationStatus,
} from '../src/types/api';

export default function VerifikasiScreen() {
  const router = useRouter();
  const { token, user, refreshPublicData } = useApp();

  const [queueData, setQueueData] = useState<AidVerificationQueueDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [notesByTarget, setNotesByTarget] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isStaff = user?.role === 'MODERATOR' || user?.role === 'ADMIN';

  const loadQueue = useCallback(async () => {
    if (!token || !isStaff) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetchVerificationQueue(token);
      setQueueData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat antrean verifikasi.');
    } finally {
      setLoading(false);
    }
  }, [isStaff, token]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  async function handleDecision(
    targetType: 'AID_NEED' | 'AID_DELIVERY',
    targetId: string,
    nextStatus: Exclude<AidVerificationStatus, 'UNVERIFIED'>
  ) {
    if (!token) return;
    const notes = (notesByTarget[targetId] ?? '').trim();
    if (notes.length < 5) {
      setError('Catatan alasan verifikasi wajib minimal 5 karakter.');
      return;
    }

    setSubmittingId(targetId);
    setError(null);
    setNotice(null);
    try {
      const res = await submitVerificationDecision(token, {
        targetType,
        targetId,
        nextStatus,
        notes,
      });
      setNotice(`Keputusan ${res.currentStatus} tersimpan ke audit trail resmi.`);
      setNotesByTarget((prev) => ({ ...prev, [targetId]: '' }));
      await Promise.all([loadQueue(), refreshPublicData()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan keputusan verifikasi.');
    } finally {
      setSubmittingId(null);
    }
  }

  if (!user || !isStaff) {
    return (
      <View style={[styles.root, { padding: SPACING.md }]}>
        <EmptyStateCard
          title="Akses Khusus Verifikator / Administrator"
          message="Portal ini memeriksa catatan kebutuhan dan bukti penyaluran bantuan secara server-side (RBAC & anti-self-approval)."
          icon="shield-checkmark-outline"
        />
        <View style={{ marginTop: SPACING.md }}>
          <PrimaryButton label="Masuk sebagai Petugas" onPress={() => router.push('/auth')} />
        </View>
      </View>
    );
  }

  if (loading && !queueData) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.navy} />
      </View>
    );
  }

  const pendingNeeds = (queueData?.needs ?? []).filter(
    (n) => n.verificationStatus === 'UNVERIFIED' || n.verificationStatus === 'NEEDS_REVISION'
  );
  const pendingDeliveries = (queueData?.deliveries ?? []).filter(
    (d) => d.verificationStatus === 'UNVERIFIED' || d.verificationStatus === 'NEEDS_REVISION'
  );

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={() => void loadQueue()} />}
    >
      <SectionCard>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Portal Verifikasi Manusia</Text>
          <StatusPill label={user.role} tone="navy" />
        </View>
        <Text style={styles.meta}>
          Petugas: {user.displayName} · Aturan anti-self-approval dan audit log permanen aktif di server.
        </Text>
      </SectionCard>

      {error ? <Text style={styles.errorBox}>{error}</Text> : null}
      {notice ? <Text style={styles.noticeBox}>{notice}</Text> : null}

      <Text style={styles.groupHeading}>Antrean Kebutuhan ({pendingNeeds.length})</Text>
      {pendingNeeds.length === 0 ? (
        <EmptyStateCard
          title="Tidak ada kebutuhan menunggu tinjauan"
          message="Seluruh catatan kebutuhan terbaru telah ditinjau oleh tim verifikator."
        />
      ) : (
        pendingNeeds.map((need) => (
          <SectionCard key={need.id}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>
                {need.itemName} ({need.quantity} {need.unit})
              </Text>
              <StatusPill label={need.verificationStatus} tone="warn" />
            </View>
            <Text style={styles.meta}>
              {need.regionName} · Sumber: {need.sourceName} · Bukti:{' '}
              {need.evidences?.length ?? need.evidenceCount ?? 0} berkas
            </Text>
            <Text style={styles.body}>{need.description}</Text>

            <TextInput
              value={notesByTarget[need.id] ?? ''}
              onChangeText={(txt) => setNotesByTarget((prev) => ({ ...prev, [need.id]: txt }))}
              placeholder="Wajib isi alasan/hasil pemeriksaan (min. 5 karakter)..."
              style={styles.noteInput}
            />

            <View style={styles.actionRow}>
              <Pressable
                disabled={submittingId === need.id}
                onPress={() => void handleDecision('AID_NEED', need.id, 'VERIFIED')}
                style={[styles.actBtn, { backgroundColor: COLORS.forest }]}
              >
                <Text style={styles.actBtnText}>Verifikasi</Text>
              </Pressable>
              <Pressable
                disabled={submittingId === need.id}
                onPress={() => void handleDecision('AID_NEED', need.id, 'NEEDS_REVISION')}
                style={[styles.actBtn, { backgroundColor: COLORS.amber }]}
              >
                <Text style={styles.actBtnText}>Revisi</Text>
              </Pressable>
              <Pressable
                disabled={submittingId === need.id}
                onPress={() => void handleDecision('AID_NEED', need.id, 'REJECTED')}
                style={[styles.actBtn, { backgroundColor: COLORS.danger }]}
              >
                <Text style={styles.actBtnText}>Tolak</Text>
              </Pressable>
            </View>
          </SectionCard>
        ))
      )}

      <Text style={[styles.groupHeading, { marginTop: SPACING.md }]}>
        Antrean Penyaluran ({pendingDeliveries.length})
      </Text>
      {pendingDeliveries.length === 0 ? (
        <EmptyStateCard
          title="Tidak ada penyaluran menunggu tinjauan"
          message="Seluruh catatan penyaluran terbaru telah ditinjau oleh tim verifikator."
        />
      ) : (
        pendingDeliveries.map((deliv) => (
          <SectionCard key={deliv.id}>
            <View style={styles.rowBetween}>
              <Text style={styles.itemTitle}>
                {deliv.itemName} ({deliv.quantity} {deliv.unit})
              </Text>
              <StatusPill label={AID_DELIVERY_STAGE_LABELS[deliv.deliveryStage]} tone="navy" />
            </View>
            <Text style={styles.meta}>
              {deliv.regionName} · Penyedia: {deliv.providerName} · Bukti:{' '}
              {deliv.evidences?.length ?? deliv.evidenceCount ?? 0} berkas
            </Text>
            <Text style={styles.body}>{deliv.recipientDescription}</Text>

            <TextInput
              value={notesByTarget[deliv.id] ?? ''}
              onChangeText={(txt) => setNotesByTarget((prev) => ({ ...prev, [deliv.id]: txt }))}
              placeholder="Wajib isi alasan/hasil pemeriksaan bukti (min. 5 karakter)..."
              style={styles.noteInput}
            />

            <View style={styles.actionRow}>
              <Pressable
                disabled={submittingId === deliv.id}
                onPress={() => void handleDecision('AID_DELIVERY', deliv.id, 'VERIFIED')}
                style={[styles.actBtn, { backgroundColor: COLORS.forest }]}
              >
                <Text style={styles.actBtnText}>Verifikasi</Text>
              </Pressable>
              <Pressable
                disabled={submittingId === deliv.id}
                onPress={() => void handleDecision('AID_DELIVERY', deliv.id, 'NEEDS_REVISION')}
                style={[styles.actBtn, { backgroundColor: COLORS.amber }]}
              >
                <Text style={styles.actBtnText}>Revisi</Text>
              </Pressable>
              <Pressable
                disabled={submittingId === deliv.id}
                onPress={() => void handleDecision('AID_DELIVERY', deliv.id, 'REJECTED')}
                style={[styles.actBtn, { backgroundColor: COLORS.danger }]}
              >
                <Text style={styles.actBtnText}>Tolak</Text>
              </Pressable>
            </View>
          </SectionCard>
        ))
      )}

      {(queueData?.auditTrail ?? []).length > 0 && (
        <SectionCard style={{ marginTop: SPACING.md }}>
          <Text style={styles.title}>Jejak Audit Terbaru</Text>
          {(queueData?.auditTrail ?? []).slice(0, 6).map((rec) => (
            <View key={rec.id} style={styles.auditRow}>
              <Text style={styles.meta}>
                {rec.targetType} · {rec.previousStatus} → {rec.newStatus} ({rec.verifierRole})
              </Text>
              <Text style={styles.body}>{rec.notes}</Text>
              <Text style={styles.meta}>{formatWibTimestamp(rec.verifiedAt)}</Text>
            </View>
          ))}
        </SectionCard>
      )}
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
  title: { fontSize: 16, fontWeight: '800', color: COLORS.navyDark },
  groupHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.navyDark,
    marginBottom: SPACING.sm,
  },
  itemTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: COLORS.navyDark },
  meta: { fontSize: 12, color: COLORS.muted, lineHeight: 18 },
  body: { fontSize: 13, color: COLORS.text, lineHeight: 19, marginTop: 4 },
  noteInput: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    fontSize: 13,
    marginTop: 10,
    marginBottom: 8,
  },
  actionRow: { flexDirection: 'row', gap: 8 },
  actBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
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
  auditRow: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
});
