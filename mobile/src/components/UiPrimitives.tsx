import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII, SPACING } from '../theme/tokens';
import { formatWibTimestamp } from '../lib/offline-store';

export function OfflineBanner({
  isOnline,
  isUsingCachedData,
  lastSyncedAt,
  pendingCount,
}: {
  isOnline: boolean;
  isUsingCachedData: boolean;
  lastSyncedAt: string | null;
  pendingCount: number;
}) {
  if (isOnline && !isUsingCachedData && pendingCount === 0) {
    return (
      <View style={styles.liveBar}>
        <Ionicons name="radio-outline" size={15} color={COLORS.forest} />
        <Text style={styles.liveText}>
          Terhubung · Tersinkron {formatWibTimestamp(lastSyncedAt)}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.banner, isOnline ? styles.bannerInfo : styles.bannerOffline]}>
      <Ionicons
        name={isOnline ? 'sync-outline' : 'cloud-offline-outline'}
        size={17}
        color={isOnline ? COLORS.navy : COLORS.amber}
      />
      <View style={{ flex: 1 }}>
        <Text style={styles.bannerTitle}>
          {!isOnline
            ? 'Mode Offline — Menampilkan Data Snapshot Tersimpan'
            : isUsingCachedData
              ? 'Menampilkan Snapshot Tersimpan (Menunggu Sinkronisasi)'
              : `${pendingCount} Laporan Menunggu Sinkronisasi`}
        </Text>
        <Text style={styles.bannerSub}>
          Terakhir tersinkron: {formatWibTimestamp(lastSyncedAt)}. Data cache bukan data realtime.
        </Text>
      </View>
    </View>
  );
}

export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'safe' | 'warn' | 'danger' | 'navy';
}) {
  const palette =
    tone === 'safe'
      ? { bg: COLORS.forestBg, fg: COLORS.forest }
      : tone === 'warn'
        ? { bg: COLORS.amberBg, fg: COLORS.amber }
        : tone === 'danger'
          ? { bg: COLORS.dangerBg, fg: COLORS.danger }
          : tone === 'navy'
            ? { bg: '#e6eff3', fg: COLORS.navy }
            : { bg: COLORS.surfaceSubtle, fg: COLORS.muted };

  return (
    <View style={[styles.pill, { backgroundColor: palette.bg }]}>
      <Text style={[styles.pillText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function SectionCard({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}) {
  const bg =
    variant === 'danger'
      ? COLORS.danger
      : variant === 'secondary'
        ? COLORS.surface
        : COLORS.navy;
  const fg = variant === 'secondary' ? COLORS.navy : '#ffffff';

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        variant === 'secondary' && styles.buttonSecondary,
        disabled && { opacity: 0.5 },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Text style={[styles.buttonText, { color: fg }]}>{label}</Text>
    </Pressable>
  );
}

export function EmptyStateCard({
  title,
  message,
  icon = 'information-circle-outline',
}: {
  title: string;
  message: string;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <View style={styles.emptyCard}>
      <Ionicons name={icon} size={28} color={COLORS.muted} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyMsg}>{message}</Text>
    </View>
  );
}

export interface PickerOption {
  value: string;
  label: string;
  subtitle?: string;
}

export function PickerField({
  label,
  value,
  options,
  placeholder = 'Pilih…',
  onChange,
}: {
  label: string;
  value: string;
  options: PickerOption[];
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  return (
    <View style={{ marginBottom: SPACING.md }}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        style={styles.pickerTrigger}
      >
        <Text
          numberOfLines={1}
          style={[styles.pickerText, !selected && { color: COLORS.muted }]}
        >
          {selected ? selected.label : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={18} color={COLORS.muted} />
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{label}</Text>
              <Pressable onPress={() => setOpen(false)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color={COLORS.navy} />
              </Pressable>
            </View>
            <FlatList
              data={options}
              keyExtractor={(item) => item.value}
              renderItem={({ item }) => {
                const active = item.value === value;
                return (
                  <Pressable
                    onPress={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                    style={[styles.modalOption, active && styles.modalOptionActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.modalOptionText,
                          active && { color: '#ffffff', fontWeight: '600' },
                        ]}
                      >
                        {item.label}
                      </Text>
                      {item.subtitle ? (
                        <Text
                          style={[
                            styles.modalOptionSub,
                            active && { color: 'rgba(255,255,255,0.8)' },
                          ]}
                        >
                          {item.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    {active ? <Ionicons name="checkmark" size={20} color="#ffffff" /> : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  liveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.forestBg,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    marginBottom: SPACING.md,
  },
  liveText: {
    color: COLORS.forest,
    fontSize: 12,
    fontWeight: '600',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: RADII.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
    borderWidth: 1,
  },
  bannerOffline: {
    backgroundColor: COLORS.amberBg,
    borderColor: '#fed7aa',
  },
  bannerInfo: {
    backgroundColor: '#eff6f9',
    borderColor: COLORS.border,
  },
  bannerTitle: {
    color: COLORS.navyDark,
    fontSize: 13,
    fontWeight: '700',
  },
  bannerSub: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 2,
  },
  pill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  button: {
    minHeight: 46,
    borderRadius: RADII.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 12,
  },
  buttonSecondary: {
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  buttonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    color: COLORS.navy,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyMsg: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.muted,
    marginBottom: 6,
  },
  pickerTrigger: {
    minHeight: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pickerText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8,19,27,0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.canvas,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '72%',
    padding: SPACING.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.md,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.navy,
  },
  modalCloseBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOption: {
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderRadius: RADII.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  modalOptionActive: {
    backgroundColor: COLORS.navy,
  },
  modalOptionText: {
    fontSize: 14,
    color: COLORS.text,
  },
  modalOptionSub: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
});
