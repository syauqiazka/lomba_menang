import React, { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import {
  EmptyStateCard,
  OfflineBanner,
  PickerField,
  PrimaryButton,
  SectionCard,
} from '../../src/components/UiPrimitives';
import { useApp } from '../../src/context/AppContext';
import { INDONESIAN_PROVINCES } from '../../src/data/provinces';
import {
  clearReportDraft,
  loadReportDraft,
  saveReportDraft,
} from '../../src/lib/offline-store';
import { COLORS, RADII, SPACING } from '../../src/theme/tokens';
import {
  AID_CATEGORY_LABELS,
  COMMUNITY_CATEGORY_LABELS,
  type AidCategory,
  type AidPriority,
  type CommunityReportCategory,
} from '../../src/types/api';

const PRIORITY_OPTIONS = [
  { value: 'CRITICAL', label: 'Kritis / Mendesak' },
  { value: 'HIGH', label: 'Prioritas Tinggi' },
  { value: 'MEDIUM', label: 'Prioritas Sedang' },
  { value: 'LOW', label: 'Prioritas Rendah' },
];

export default function LaporanScreen() {
  const router = useRouter();
  const { user, events, isOnline, isUsingCachedData, lastSyncedAt, queue, submitFieldReport } =
    useApp();

  const [mode, setMode] = useState<'need' | 'community'>('need');
  const [disasterEventId, setDisasterEventId] = useState(events[0]?.id ?? '');
  const [provinceCode, setProvinceCode] = useState('53');
  const [regencyName, setRegencyName] = useState('Kab. Flores Timur');
  const [aidCategory, setAidCategory] = useState<AidCategory>('CLEAN_WATER');
  const [communityCategory, setCommunityCategory] =
    useState<CommunityReportCategory>('ROAD_ACCESS');
  const [priority, setPriority] = useState<AidPriority>('CRITICAL');

  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('liter');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sourceName, setSourceName] = useState('Relawan Posko Lapangan');
  const [honestyConfirmed, setHonestyConfirmed] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    void loadReportDraft().then((draft) => {
      if (!draft) return;
      setMode(draft.mode);
      if (draft.disasterEventId) setDisasterEventId(draft.disasterEventId);
      if (draft.provinceCode) setProvinceCode(draft.provinceCode);
      if (draft.regencyName) setRegencyName(draft.regencyName);
      setAidCategory(draft.aidCategory);
      setCommunityCategory(draft.communityCategory);
      setPriority(draft.priority);
      setItemName(draft.itemName);
      setQuantity(draft.quantity);
      setUnit(draft.unit);
      setTitle(draft.title);
      setDescription(draft.description);
      setSourceName(draft.sourceName);
      setHonestyConfirmed(draft.honestyConfirmed);
    });
  }, []);

  useEffect(() => {
    if (!disasterEventId && events[0]?.id) {
      setDisasterEventId(events[0].id);
    }
  }, [disasterEventId, events]);

  useEffect(() => {
    const t = setTimeout(() => {
      void saveReportDraft({
        mode,
        disasterEventId,
        provinceCode,
        regencyName,
        aidCategory,
        communityCategory,
        priority,
        itemName,
        quantity,
        unit,
        title,
        description,
        sourceName,
        honestyConfirmed,
        savedAt: new Date().toISOString(),
      });
    }, 350);
    return () => clearTimeout(t);
  }, [
    aidCategory,
    communityCategory,
    description,
    disasterEventId,
    honestyConfirmed,
    itemName,
    mode,
    priority,
    provinceCode,
    quantity,
    regencyName,
    sourceName,
    title,
    unit,
  ]);

  async function pickEvidencePhoto() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Izin akses galeri diperlukan untuk memilih foto pendukung.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.75,
      exif: false,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setPhotoUri(result.assets[0].uri);
    }
  }

  async function handleSubmit() {
    setError(null);
    setSuccessMsg(null);
    const prov = INDONESIAN_PROVINCES.find((p) => p.code === provinceCode);
    const provName = prov?.name ?? `Wilayah ${provinceCode}`;

    if (description.trim().length < 15) {
      setError('Deskripsi kondisi/kebutuhan wajib minimal 15 karakter.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'need') {
        const parsedQty = Number.parseFloat(quantity);
        if (!disasterEventId) {
          setError('Pilih kejadian bencana terlebih dahulu.');
          return;
        }
        if (itemName.trim().length < 2 || !Number.isFinite(parsedQty) || parsedQty <= 0) {
          setError('Nama barang dan jumlah positif wajib diisi dengan benar.');
          return;
        }

        const res = await submitFieldReport({
          kind: 'need',
          disasterEventId,
          regionCode: provinceCode,
          regionName: provName,
          category: aidCategory,
          itemName: itemName.trim(),
          quantity: parsedQty,
          unit: unit.trim() || 'unit',
          priority,
          description: description.trim(),
          sourceName: sourceName.trim() || user?.displayName || 'Pelapor Lapangan',
        });

        await clearReportDraft();
        setItemName('');
        setQuantity('');
        setDescription('');
        setPhotoUri(null);
        setSuccessMsg(
          res.queued
            ? `Mode offline aktif: Catatan kebutuhan disimpan ke antrean sinkronisasi (${res.referenceId}) dan akan dikirim otomatis saat internet tersedia.`
            : `Kebutuhan berhasil tercatat (ID: ${res.referenceId}) dengan status Belum Diverifikasi.`
        );
      } else {
        if (title.trim().length < 5 || regencyName.trim().length < 3 || !honestyConfirmed) {
          setError('Judul, kab/kota, deskripsi, dan pernyataan kejujuran wajib diisi.');
          return;
        }

        const res = await submitFieldReport({
          kind: 'community',
          category: communityCategory,
          title: title.trim(),
          description: description.trim(),
          provinceCode,
          provinceName: provName,
          regencyName: regencyName.trim(),
          honestyConfirmed: true,
        });

        await clearReportDraft();
        setTitle('');
        setDescription('');
        setHonestyConfirmed(false);
        setPhotoUri(null);
        setSuccessMsg(
          res.queued
            ? `Mode offline aktif: Laporan komunitas diantrekan (${res.referenceId}) dan akan dikirim otomatis saat koneksi kembali.`
            : `Laporan komunitas berhasil dikirim (ID: ${res.referenceId}) menuju antrean moderasi manusia.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim laporan.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <OfflineBanner
        isOnline={isOnline}
        isUsingCachedData={isUsingCachedData}
        lastSyncedAt={lastSyncedAt}
        pendingCount={queue.length}
      />

      {!user ? (
        <EmptyStateCard
          title="Masuk Diperlukan untuk Mengirim Laporan"
          message="Untuk menjaga integritas data dan riwayat audit, Anda perlu masuk terlebih dahulu. Draf formulir tetap dapat dipersiapkan."
          icon="lock-closed-outline"
        />
      ) : null}

      {!user ? (
        <View style={{ marginVertical: SPACING.md }}>
          <PrimaryButton
            label="Masuk / Daftar Akun Sekarang"
            onPress={() => router.push('/auth')}
          />
        </View>
      ) : null}

      <SectionCard>
        <View style={styles.tabRow}>
          <Pressable
            onPress={() => setMode('need')}
            style={[styles.tabBtn, mode === 'need' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, mode === 'need' && { color: '#ffffff' }]}>
              Catat Kebutuhan
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('community')}
            style={[styles.tabBtn, mode === 'community' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, mode === 'community' && { color: '#ffffff' }]}>
              Laporan Komunitas
            </Text>
          </Pressable>
        </View>

        <View style={styles.privacyBanner}>
          <Text style={styles.privacyText}>
            Privasi UU PDP No. 27/2022: Dilarang menulis nomor telepon korban, alamat rumah spesifik,
            foto anak, atau ajakan donasi/transfer dana.
          </Text>
        </View>

        {mode === 'need' ? (
          <>
            <PickerField
              label="Kejadian Bencana *"
              value={disasterEventId}
              placeholder="Pilih kejadian bencana…"
              onChange={setDisasterEventId}
              options={events.map((ev) => ({
                value: ev.id,
                label: ev.name,
                subtitle: ev.typeLabel,
              }))}
            />
            <PickerField
              label="Provinsi *"
              value={provinceCode}
              onChange={setProvinceCode}
              options={INDONESIAN_PROVINCES.map((p) => ({
                value: p.code,
                label: `${p.code} — ${p.name}`,
              }))}
            />
            <PickerField
              label="Kategori Kebutuhan *"
              value={aidCategory}
              onChange={(val) => setAidCategory(val as AidCategory)}
              options={(Object.keys(AID_CATEGORY_LABELS) as AidCategory[]).map((k) => ({
                value: k,
                label: AID_CATEGORY_LABELS[k],
              }))}
            />
            <PickerField
              label="Tingkat Prioritas *"
              value={priority}
              onChange={(val) => setPriority(val as AidPriority)}
              options={PRIORITY_OPTIONS}
            />

            <Text style={styles.label}>Nama Barang / Kebutuhan *</Text>
            <TextInput
              value={itemName}
              onChangeText={setItemName}
              placeholder="Contoh: Air Bersih Kemasan"
              style={styles.input}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Jumlah *</Text>
                <TextInput
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="decimal-pad"
                  placeholder="500"
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Satuan *</Text>
                <TextInput
                  value={unit}
                  onChangeText={setUnit}
                  placeholder="liter / kg / paket"
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.label}>Sumber Laporan Lapangan *</Text>
            <TextInput
              value={sourceName}
              onChangeText={setSourceName}
              placeholder="Posko / Petugas / BPBD"
              style={styles.input}
            />
          </>
        ) : (
          <>
            <PickerField
              label="Kategori Laporan Komunitas (Non-Donasi) *"
              value={communityCategory}
              onChange={(val) => setCommunityCategory(val as CommunityReportCategory)}
              options={(
                Object.keys(COMMUNITY_CATEGORY_LABELS) as CommunityReportCategory[]
              ).map((k) => ({
                value: k,
                label: COMMUNITY_CATEGORY_LABELS[k],
              }))}
            />
            <PickerField
              label="Provinsi *"
              value={provinceCode}
              onChange={setProvinceCode}
              options={INDONESIAN_PROVINCES.map((p) => ({
                value: p.code,
                label: `${p.code} — ${p.name}`,
              }))}
            />
            <Text style={styles.label}>Kabupaten / Kota *</Text>
            <TextInput
              value={regencyName}
              onChangeText={setRegencyName}
              placeholder="Contoh: Kab. Flores Timur"
              style={styles.input}
            />
            <Text style={styles.label}>Judul Ringkas Kondisi *</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Contoh: Jembatan penghubung terputus material longsor"
              style={styles.input}
            />
          </>
        )}

        <Text style={styles.label}>Deskripsi Kondisi / Detail Kebutuhan *</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          placeholder="Jelaskan kondisi aktual lapangan (tanpa menyebut data pribadi korban)..."
          style={[styles.input, { minHeight: 96, textAlignVertical: 'top', paddingTop: 10 }]}
        />

        <View style={{ marginBottom: SPACING.md }}>
          <PrimaryButton
            variant="secondary"
            label={photoUri ? 'Ganti Lampiran Foto Bukti (EXIF Nonaktif)' : 'Pilih Foto Bukti (Opsional)'}
            onPress={() => void pickEvidencePhoto()}
          />
          {photoUri ? (
            <Image
              source={{ uri: photoUri }}
              style={{ width: '100%', height: 150, borderRadius: RADII.md, marginTop: 8 }}
            />
          ) : null}
        </View>

        {mode === 'community' && (
          <Pressable
            onPress={() => setHonestyConfirmed((prev) => !prev)}
            style={styles.checkRow}
          >
            <View style={[styles.checkbox, honestyConfirmed && styles.checkboxChecked]}>
              {honestyConfirmed ? <Text style={{ color: '#fff', fontSize: 12 }}>✓</Text> : null}
            </View>
            <Text style={styles.checkText}>
              Saya menyatakan laporan ini sesuai pengamatan lapangan dan bukan penggalangan dana.
            </Text>
          </Pressable>
        )}

        {error ? <Text style={styles.errorBox}>{error}</Text> : null}
        {successMsg ? <Text style={styles.successBox}>{successMsg}</Text> : null}

        <PrimaryButton
          label={
            submitting
              ? 'Mengirim…'
              : !isOnline
                ? 'Simpan ke Antrean Offline'
                : 'Kirim Laporan (Status Awal: Belum Terverifikasi)'
          }
          disabled={!user || submitting}
          onPress={() => void handleSubmit()}
        />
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
  privacyBanner: {
    backgroundColor: COLORS.amberBg,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  privacyText: {
    color: '#7c2d12',
    fontSize: 12,
    lineHeight: 18,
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
    marginBottom: SPACING.md,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: SPACING.md,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: COLORS.navy,
  },
  checkText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.text,
    lineHeight: 18,
  },
  errorBox: {
    backgroundColor: COLORS.dangerBg,
    color: COLORS.danger,
    padding: 10,
    borderRadius: RADII.sm,
    fontSize: 12,
    marginBottom: SPACING.md,
  },
  successBox: {
    backgroundColor: COLORS.forestBg,
    color: COLORS.forest,
    padding: 10,
    borderRadius: RADII.sm,
    fontSize: 12,
    marginBottom: SPACING.md,
    lineHeight: 18,
  },
});
