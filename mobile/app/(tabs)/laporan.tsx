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
  AID_DELIVERY_STAGE_LABELS,
  COMMUNITY_CATEGORY_LABELS,
  type AidCategory,
  type AidDeliveryStage,
  type AidPriority,
  type CommunityReportCategory,
  type EvidencePhotoAttachment,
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

  const [mode, setMode] = useState<'need' | 'delivery' | 'community'>('need');
  const [disasterEventId, setDisasterEventId] = useState(events[0]?.id ?? '');
  const [provinceCode, setProvinceCode] = useState('53');
  const [regencyName, setRegencyName] = useState('Kab. Flores Timur');
  const [aidCategory, setAidCategory] = useState<AidCategory>('CLEAN_WATER');
  const [communityCategory, setCommunityCategory] =
    useState<CommunityReportCategory>('ROAD_ACCESS');
  const [priority, setPriority] = useState<AidPriority>('CRITICAL');
  const [deliveryStage, setDeliveryStage] = useState<AidDeliveryStage>('CONFIRMED_RECEIVED');
  const [providerName, setProviderName] = useState('');
  const [recipientDescription, setRecipientDescription] = useState('');

  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('liter');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sourceName, setSourceName] = useState('Relawan Posko Lapangan');
  const [honestyConfirmed, setHonestyConfirmed] = useState(false);
  const [photoAttachment, setPhotoAttachment] = useState<EvidencePhotoAttachment | null>(null);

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
      if (draft.deliveryStage) setDeliveryStage(draft.deliveryStage);
      if (draft.providerName) setProviderName(draft.providerName);
      if (draft.recipientDescription) setRecipientDescription(draft.recipientDescription);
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
        deliveryStage,
        providerName,
        recipientDescription,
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
    deliveryStage,
    description,
    disasterEventId,
    honestyConfirmed,
    itemName,
    mode,
    priority,
    providerName,
    provinceCode,
    quantity,
    recipientDescription,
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
    const asset = result.assets?.[0];
    if (!result.canceled && asset?.uri) {
      const inferredName =
        asset.fileName ||
        asset.uri.split('/').pop() ||
        `bukti-${Date.now()}.jpg`;
      const inferredMime =
        asset.mimeType ||
        (inferredName.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
      setPhotoAttachment({
        uri: asset.uri,
        fileName: inferredName,
        mimeType: inferredMime,
      });
    }
  }

  async function handleSubmit() {
    setError(null);
    setSuccessMsg(null);
    const prov = INDONESIAN_PROVINCES.find((p) => p.code === provinceCode);
    const provName = prov?.name ?? `Wilayah ${provinceCode}`;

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
        if (description.trim().length < 15) {
          setError('Deskripsi kebutuhan wajib minimal 15 karakter.');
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
          ...(photoAttachment ? { evidencePhoto: photoAttachment } : {}),
        });

        await clearReportDraft();
        setItemName('');
        setQuantity('');
        setDescription('');
        setPhotoAttachment(null);
        setSuccessMsg(
          res.queued
            ? `Mode offline aktif: Catatan kebutuhan (${res.referenceId}) diantrekan beserta ${
                photoAttachment ? 'foto bukti ' : ''
              }untuk dikirim otomatis saat koneksi kembali.`
            : `Kebutuhan tercatat (ID: ${res.referenceId}, status Belum Diverifikasi)${
                res.evidenceUploaded
                  ? ' · Foto bukti berhasil diunggah & dibersihkan EXIF.'
                  : res.evidenceWarning
                    ? ` · Catatan: ${res.evidenceWarning}`
                    : ''
              }`
        );
      } else if (mode === 'delivery') {
        const parsedQty = Number.parseFloat(quantity);
        if (!disasterEventId) {
          setError('Pilih kejadian bencana terlebih dahulu.');
          return;
        }
        if (itemName.trim().length < 2 || !Number.isFinite(parsedQty) || parsedQty <= 0) {
          setError('Nama barang dan jumlah positif wajib diisi dengan benar.');
          return;
        }
        if (providerName.trim().length < 2 || recipientDescription.trim().length < 8) {
          setError('Nama lembaga penyedia (>= 2 huruf) dan keterangan penerima (>= 8 huruf) wajib diisi.');
          return;
        }

        const todayIso = new Date().toISOString();
        const res = await submitFieldReport({
          kind: 'delivery',
          disasterEventId,
          regionCode: provinceCode,
          regionName: provName,
          category: aidCategory,
          itemName: itemName.trim(),
          quantity: parsedQty,
          unit: unit.trim() || 'unit',
          deliveryStage,
          deliveryDate: todayIso,
          ...(deliveryStage === 'CONFIRMED_RECEIVED' ? { receivedDate: todayIso } : {}),
          recipientDescription: recipientDescription.trim(),
          providerName: providerName.trim(),
          ...(photoAttachment ? { evidencePhoto: photoAttachment } : {}),
        });

        await clearReportDraft();
        setItemName('');
        setQuantity('');
        setProviderName('');
        setRecipientDescription('');
        setPhotoAttachment(null);
        setSuccessMsg(
          res.queued
            ? `Mode offline aktif: Penyaluran (${res.referenceId}) disimpan ke antrean sinkronisasi.`
            : `Penyaluran (${AID_DELIVERY_STAGE_LABELS[deliveryStage]}) tercatat (ID: ${res.referenceId}, status Belum Diverifikasi)${
                res.evidenceUploaded
                  ? ' · Foto bukti berhasil diunggah & dibersihkan EXIF.'
                  : res.evidenceWarning
                    ? ` · Catatan: ${res.evidenceWarning}`
                    : ''
              }`
        );
      } else {
        if (description.trim().length < 15) {
          setError('Deskripsi kondisi lapangan wajib minimal 15 karakter.');
          return;
        }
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
          ...(photoAttachment ? { evidencePhoto: photoAttachment } : {}),
        });

        await clearReportDraft();
        setTitle('');
        setDescription('');
        setHonestyConfirmed(false);
        setPhotoAttachment(null);
        setSuccessMsg(
          res.queued
            ? `Mode offline aktif: Laporan komunitas (${res.referenceId}) diantrekan.`
            : `Laporan komunitas dikirim (ID: ${res.referenceId}) ke antrean moderasi manusia${
                res.evidenceUploaded
                  ? ' · Foto bukti berhasil diunggah.'
                  : res.evidenceWarning
                    ? ` · Catatan: ${res.evidenceWarning}`
                    : ''
              }`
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
        <>
          <EmptyStateCard
            title="Masuk Diperlukan untuk Mengirim Laporan"
            message="Untuk menjaga integritas data dan riwayat audit, Anda perlu masuk terlebih dahulu. Draf formulir tetap dapat dipersiapkan."
            icon="lock-closed-outline"
          />
          <View style={{ marginVertical: SPACING.md }}>
            <PrimaryButton
              label="Masuk / Daftar Akun Sekarang"
              onPress={() => router.push('/auth')}
            />
          </View>
        </>
      ) : null}

      <SectionCard>
        <View style={styles.tabRow}>
          {[
            { id: 'need' as const, label: 'Kebutuhan' },
            { id: 'delivery' as const, label: 'Penyaluran' },
            { id: 'community' as const, label: 'Komunitas' },
          ].map((t) => (
            <Pressable
              key={t.id}
              onPress={() => {
                setMode(t.id);
                setError(null);
                setSuccessMsg(null);
              }}
              style={[styles.tabBtn, mode === t.id && styles.tabBtnActive]}
            >
              <Text style={[styles.tabText, mode === t.id && { color: '#ffffff' }]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.privacyBanner}>
          <Text style={styles.privacyText}>
            Privasi UU PDP No. 27/2022: Dilarang menulis nomor telepon korban, alamat rumah spesifik,
            foto anak, atau ajakan donasi/transfer dana.
          </Text>
        </View>

        {mode === 'need' || mode === 'delivery' ? (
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
              label="Kategori Bantuan / Kebutuhan *"
              value={aidCategory}
              onChange={(val) => setAidCategory(val as AidCategory)}
              options={(Object.keys(AID_CATEGORY_LABELS) as AidCategory[]).map((k) => ({
                value: k,
                label: AID_CATEGORY_LABELS[k],
              }))}
            />

            {mode === 'need' ? (
              <PickerField
                label="Tingkat Prioritas *"
                value={priority}
                onChange={(val) => setPriority(val as AidPriority)}
                options={PRIORITY_OPTIONS}
              />
            ) : (
              <PickerField
                label="Tahap Penyaluran *"
                value={deliveryStage}
                onChange={(val) => setDeliveryStage(val as AidDeliveryStage)}
                options={(Object.keys(AID_DELIVERY_STAGE_LABELS) as AidDeliveryStage[]).map((st) => ({
                  value: st,
                  label: AID_DELIVERY_STAGE_LABELS[st],
                  subtitle:
                    st === 'CONFIRMED_RECEIVED'
                      ? 'Dapat mengurangi sisa kebutuhan setelah diverifikasi'
                      : 'Dicatat terpisah dan tidak mengurangi sisa kebutuhan',
                }))}
              />
            )}

            <Text style={styles.label}>Nama Barang / Logistik *</Text>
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

            {mode === 'need' ? (
              <>
                <Text style={styles.label}>Sumber Laporan Lapangan *</Text>
                <TextInput
                  value={sourceName}
                  onChangeText={setSourceName}
                  placeholder="Posko / Petugas / BPBD"
                  style={styles.input}
                />
                <Text style={styles.label}>Deskripsi Kondisi / Detail Kebutuhan *</Text>
                <TextInput
                  value={description}
                  onChangeText={setDescription}
                  multiline
                  numberOfLines={4}
                  placeholder="Jelaskan kebutuhan aktual lapangan (min. 15 karakter)..."
                  style={[styles.input, { minHeight: 96, textAlignVertical: 'top', paddingTop: 10 }]}
                />
              </>
            ) : (
              <>
                <Text style={styles.label}>Lembaga / Pengirim Bantuan *</Text>
                <TextInput
                  value={providerName}
                  onChangeText={setProviderName}
                  placeholder="Contoh: BPBD Prov. NTT / PMI Kab. Flores Timur"
                  style={styles.input}
                />
                <Text style={styles.label}>Posko / Wilayah Penerima &amp; Catatan Bukti *</Text>
                <TextInput
                  value={recipientDescription}
                  onChangeText={setRecipientDescription}
                  multiline
                  numberOfLines={3}
                  placeholder="Contoh: Posko Pengungsian Kec. Wulanggitang, berita acara posko"
                  style={[styles.input, { minHeight: 82, textAlignVertical: 'top', paddingTop: 10 }]}
                />
              </>
            )}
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
            <Text style={styles.label}>Deskripsi Kondisi Lapangan *</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              placeholder="Jelaskan kondisi aktual lapangan (tanpa menyebut data pribadi korban)..."
              style={[styles.input, { minHeight: 96, textAlignVertical: 'top', paddingTop: 10 }]}
            />
          </>
        )}

        <View style={{ marginBottom: SPACING.md }}>
          <PrimaryButton
            variant="secondary"
            label={
              photoAttachment
                ? `Ganti Foto (${photoAttachment.fileName})`
                : 'Lampirkan Foto Bukti (Dibersihkan EXIF)'
            }
            onPress={() => void pickEvidencePhoto()}
          />
          {photoAttachment ? (
            <View style={{ marginTop: 8, gap: 6 }}>
              <Image
                source={{ uri: photoAttachment.uri }}
                style={{ width: '100%', height: 150, borderRadius: RADII.md }}
              />
              <Pressable onPress={() => setPhotoAttachment(null)}>
                <Text style={{ fontSize: 12, color: COLORS.danger, fontWeight: '600' }}>
                  Hapus lampiran foto
                </Text>
              </Pressable>
            </View>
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
                : 'Kirim Laporan (Status Awal: Belum Diverifikasi)'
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
    gap: 6,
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
    fontSize: 12,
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
