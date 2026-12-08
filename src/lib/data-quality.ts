import type {
  AidDeliveryDTO,
  AidNeedDTO,
  DataQualityAnomaly,
  SourceFreshnessInfo,
} from '@/types/aid';
import type { DisasterIncidentDTO } from '@/types/map';

export const NO_DATA_NOTICE_ID =
  'Belum ada data yang tersedia. Tidak adanya laporan bukan berarti wilayah aman.';

export const INDONESIA_BOUNDS = {
  minLat: -12,
  maxLat: 7,
  minLng: 94,
  maxLng: 142,
} as const;

export function isWithinIndonesiaBounds(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= INDONESIA_BOUNDS.minLat &&
    lat <= INDONESIA_BOUNDS.maxLat &&
    lng >= INDONESIA_BOUNDS.minLng &&
    lng <= INDONESIA_BOUNDS.maxLng
  );
}

function formatRelativeMinutesId(ageMinutes: number): string {
  if (ageMinutes >= 2880) {
    return `${Math.floor(ageMinutes / 1440)} hari lalu`;
  }
  if (ageMinutes >= 120) {
    return `${Math.floor(ageMinutes / 60)} jam lalu`;
  }
  return `${ageMinutes} menit lalu`;
}

export function evaluateSourceFreshness(input: {
  isLive?: boolean;
  fetchedAtIso?: string;
  staleThresholdMinutes?: number;
  unavailable?: boolean;
  nowMs?: number;
}): SourceFreshnessInfo {
  if (input.unavailable) {
    return {
      status: 'UNAVAILABLE',
      label: 'Sumber Tidak Dapat Diakses',
      ageMinutes: null,
      fetchedAt: input.fetchedAtIso,
    };
  }

  const nowMs = input.nowMs ?? Date.now();
  const staleThreshold = input.staleThresholdMinutes ?? 60;
  let ageMinutes: number | null = null;

  if (input.fetchedAtIso) {
    const fetchedMs = new Date(input.fetchedAtIso).getTime();
    if (!Number.isNaN(fetchedMs)) {
      ageMinutes = Math.max(0, Math.round((nowMs - fetchedMs) / 60_000));
    }
  }

  if (ageMinutes !== null && ageMinutes > staleThreshold) {
    return {
      status: 'STALE',
      label: `Perlu Pembaruan | Data ${formatRelativeMinutesId(ageMinutes)}`,
      ageMinutes,
      fetchedAt: input.fetchedAtIso,
    };
  }

  if (input.isLive) {
    return {
      status: 'LIVE',
      label: 'LIVE | Diperbarui dari Sumber Resmi',
      ageMinutes,
      fetchedAt: input.fetchedAtIso,
    };
  }

  return {
    status: 'SNAPSHOT',
    label: 'SNAPSHOT | Data Terakhir Tersimpan',
    ageMinutes,
    fetchedAt: input.fetchedAtIso,
  };
}

export function detectIncidentAnomalies(
  incidents: DisasterIncidentDTO[],
  nowMs = Date.now()
): DataQualityAnomaly[] {
  const anomalies: DataQualityAnomaly[] = [];
  const seenKeys = new Map<string, string>();
  const futureCutoffMs = nowMs + 15 * 60_000;

  for (const inc of incidents) {
    const [lng, lat] = inc.coordinates ?? [NaN, NaN];
    if (!isWithinIndonesiaBounds(lat, lng)) {
      anomalies.push({
        code: 'OUT_OF_INDONESIA_BOUNDS',
        severity: 'WARN',
        targetId: inc.id,
        message: `Koordinat (${lat}, ${lng}) berada di luar wilayah referensi Indonesia.`,
      });
    }

    const occurredMs = new Date(inc.occurredAt).getTime();
    if (!Number.isNaN(occurredMs) && occurredMs > futureCutoffMs) {
      anomalies.push({
        code: 'FUTURE_TIMESTAMP',
        severity: 'ERROR',
        targetId: inc.id,
        message: `Timestamp kejadian (${inc.occurredAt}) melampaui waktu server saat ini.`,
      });
    }

    if (!inc.source?.publisher?.trim() && !inc.source?.title?.trim()) {
      anomalies.push({
        code: 'MISSING_SOURCE',
        severity: 'ERROR',
        targetId: inc.id,
        message: 'Kejadian tidak memiliki metadata sumber informasi.',
      });
    }

    const hourBucket = Number.isNaN(occurredMs) ? 'na' : Math.floor(occurredMs / 3_600_000);
    const dedupeKey = [
      inc.category,
      inc.title.trim().toLowerCase().slice(0, 60),
      Number.isFinite(lat) ? lat.toFixed(2) : 'na',
      Number.isFinite(lng) ? lng.toFixed(2) : 'na',
      hourBucket,
    ].join('|');

    if (seenKeys.has(dedupeKey)) {
      anomalies.push({
        code: 'DUPLICATE_RECORD',
        severity: 'WARN',
        targetId: inc.id,
        message: `Kemungkinan duplikasi kejadian dengan ID ${seenKeys.get(dedupeKey)}.`,
      });
    } else {
      seenKeys.set(dedupeKey, inc.id);
    }
  }

  return anomalies;
}

export function detectAidRecordAnomalies(input: {
  needs: AidNeedDTO[];
  deliveries: AidDeliveryDTO[];
  nowMs?: number;
}): DataQualityAnomaly[] {
  const nowMs = input.nowMs ?? Date.now();
  const futureCutoffMs = nowMs + 15 * 60_000;
  const anomalies: DataQualityAnomaly[] = [];

  for (const need of input.needs) {
    if (!Number.isFinite(need.quantity) || need.quantity <= 0) {
      anomalies.push({
        code: 'NEGATIVE_OR_ZERO_QUANTITY',
        severity: 'ERROR',
        targetId: need.id,
        message: `Jumlah kebutuhan "${need.itemName}" harus bernilai positif (${need.quantity}).`,
      });
    }
    if (!need.normalizedUnit.trim()) {
      anomalies.push({
        code: 'INVALID_UNIT',
        severity: 'ERROR',
        targetId: need.id,
        message: `Satuan kebutuhan "${need.itemName}" kosong atau tidak valid.`,
      });
    }
    if (!need.sourceName.trim()) {
      anomalies.push({
        code: 'MISSING_SOURCE',
        severity: 'ERROR',
        targetId: need.id,
        message: `Kebutuhan "${need.itemName}" tidak mencantumkan sumber pelaporan.`,
      });
    }
    const ts = new Date(need.reportedAt).getTime();
    if (!Number.isNaN(ts) && ts > futureCutoffMs) {
      anomalies.push({
        code: 'FUTURE_TIMESTAMP',
        severity: 'ERROR',
        targetId: need.id,
        message: `Waktu pelaporan kebutuhan "${need.itemName}" berada di masa depan.`,
      });
    }
  }

  for (const delivery of input.deliveries) {
    if (!Number.isFinite(delivery.quantity) || delivery.quantity <= 0) {
      anomalies.push({
        code: 'NEGATIVE_OR_ZERO_QUANTITY',
        severity: 'ERROR',
        targetId: delivery.id,
        message: `Jumlah bantuan "${delivery.itemName}" harus bernilai positif (${delivery.quantity}).`,
      });
    }
    if (!delivery.providerName.trim()) {
      anomalies.push({
        code: 'MISSING_SOURCE',
        severity: 'ERROR',
        targetId: delivery.id,
        message: `Penyaluran "${delivery.itemName}" tidak mencantumkan pihak penyalur/sumber.`,
      });
    }
    const rxMs = delivery.receivedDate ? new Date(delivery.receivedDate).getTime() : NaN;
    if (!Number.isNaN(rxMs) && rxMs > futureCutoffMs) {
      anomalies.push({
        code: 'FUTURE_TIMESTAMP',
        severity: 'ERROR',
        targetId: delivery.id,
        message: `Tanggal penerimaan bantuan "${delivery.itemName}" berada di masa depan.`,
      });
    }
  }

  return anomalies;
}
