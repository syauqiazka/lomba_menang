import type {
  AidCategory,
  AidDeliveryDTO,
  AidNeedDTO,
  AidReconciliationRowDTO,
  AidReconciliationSummaryDTO,
} from '@/types/aid';

const UNIT_ALIAS_MAP: Record<string, string> = {
  l: 'liter',
  lt: 'liter',
  ltr: 'liter',
  liter: 'liter',
  litres: 'liter',
  ml: 'ml',
  mililiter: 'ml',
  kg: 'kg',
  kilogram: 'kg',
  kgs: 'kg',
  gr: 'gram',
  g: 'gram',
  gram: 'gram',
  ton: 'ton',
  paket: 'paket',
  pkt: 'paket',
  bungkus: 'paket',
  bks: 'paket',
  dus: 'dus',
  karton: 'dus',
  box: 'dus',
  kotak: 'dus',
  unit: 'unit',
  buah: 'unit',
  bh: 'unit',
  pcs: 'unit',
  orang: 'orang',
  jiwa: 'orang',
  org: 'orang',
  kk: 'kk',
  keluarga: 'kk',
  tenda: 'tenda',
  selimut: 'selimut',
  set: 'set',
};

export function normalizeAidItemKey(itemName: string): string {
  return itemName
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeAidUnit(unit: string): string {
  const cleaned = unit
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
  return UNIT_ALIAS_MAP[cleaned] ?? cleaned;
}

/**
 * Deterministically converts compatible SI metric units into canonical base units:
 * - Volume: ml -> liter (/ 1000)
 * - Mass: gram -> kg (/ 1000), ton -> kg (* 1000)
 * Never guesses conversions for packaging units (paket, dus, unit, tenda, etc.).
 */
export function canonicalizeAidQuantity(
  quantity: number,
  unitOrNormalized: string
): { quantity: number; canonicalUnit: string } {
  const norm = normalizeAidUnit(unitOrNormalized);
  if (norm === 'ml') {
    return { quantity: quantity / 1000, canonicalUnit: 'liter' };
  }
  if (norm === 'gram') {
    return { quantity: quantity / 1000, canonicalUnit: 'kg' };
  }
  if (norm === 'ton') {
    return { quantity: quantity * 1000, canonicalUnit: 'kg' };
  }
  return { quantity, canonicalUnit: norm };
}

interface InternalGroupAccumulator {
  key: string;
  disasterEventId: string;
  regionCode: string;
  regionName: string;
  category: AidCategory;
  itemName: string;
  normalizedItemKey: string;
  unit: string;
  normalizedUnit: string;
  totalVerifiedNeed: number;
  totalConfirmedReceived: number;
  pledgedOrInTransitQuantity: number;
  verifiedNeedCount: number;
  confirmedDeliveryCount: number;
  lastUpdatedAt: string;
  containsSimulation: boolean;
}

/**
 * Computes transparent need-vs-confirmed-assistance reconciliation:
 * Remaining Need = Verified Valid Needs - Verified Confirmed Received Deliveries.
 *
 * Rules enforced:
 * - Never counts REJECTED, UNVERIFIED, or NEEDS_REVISION records into totals.
 * - Never subtracts PLEDGED or IN_TRANSIT deliveries from Remaining Need.
 * - Never merges records with incompatible units (groups by normalizedUnit and warns on mismatch).
 */
export function reconcileAidRecords(input: {
  needs: AidNeedDTO[];
  deliveries: AidDeliveryDTO[];
  includeSimulation?: boolean;
}): AidReconciliationSummaryDTO {
  const includeSim = Boolean(input.includeSimulation);

  const filteredNeeds = input.needs.filter((n) => includeSim || !n.isSimulation);
  const filteredDeliveries = input.deliveries.filter((d) => includeSim || !d.isSimulation);

  let verifiedNeedCount = 0;
  let confirmedDeliveryCount = 0;
  let unverifiedNeedCount = 0;
  let unverifiedDeliveryCount = 0;
  let rejectedCount = 0;

  const groups = new Map<string, InternalGroupAccumulator>();
  const unitsByItemScope = new Map<
    string,
    { label: string; regionName: string; units: Set<string> }
  >();

  const trackUnitScope = (
    eventId: string,
    regionCode: string,
    regionName: string,
    category: AidCategory,
    normalizedItemKey: string,
    itemName: string,
    normalizedUnit: string
  ) => {
    const scopeKey = `${eventId}|${regionCode}|${category}|${normalizedItemKey}`;
    const existing = unitsByItemScope.get(scopeKey);
    if (existing) {
      existing.units.add(normalizedUnit);
    } else {
      unitsByItemScope.set(scopeKey, {
        label: itemName,
        regionName,
        units: new Set([normalizedUnit]),
      });
    }
  };

  const getOrCreateGroup = (params: {
    disasterEventId: string;
    regionCode: string;
    regionName: string;
    category: AidCategory;
    itemName: string;
    normalizedItemKey: string;
    unit: string;
    normalizedUnit: string;
    updatedAt: string;
    isSimulation: boolean;
  }): InternalGroupAccumulator => {
    const key = [
      params.disasterEventId,
      params.regionCode,
      params.category,
      params.normalizedItemKey,
      params.normalizedUnit,
    ].join('|');

    const existing = groups.get(key);
    if (existing) {
      if (params.updatedAt > existing.lastUpdatedAt) {
        existing.lastUpdatedAt = params.updatedAt;
      }
      if (params.isSimulation) {
        existing.containsSimulation = true;
      }
      return existing;
    }

    const created: InternalGroupAccumulator = {
      key,
      disasterEventId: params.disasterEventId,
      regionCode: params.regionCode,
      regionName: params.regionName,
      category: params.category,
      itemName: params.itemName,
      normalizedItemKey: params.normalizedItemKey,
      unit: params.unit,
      normalizedUnit: params.normalizedUnit,
      totalVerifiedNeed: 0,
      totalConfirmedReceived: 0,
      pledgedOrInTransitQuantity: 0,
      verifiedNeedCount: 0,
      confirmedDeliveryCount: 0,
      lastUpdatedAt: params.updatedAt,
      containsSimulation: params.isSimulation,
    };
    groups.set(key, created);
    return created;
  };

  for (const need of filteredNeeds) {
    if (need.verificationStatus === 'REJECTED') {
      rejectedCount += 1;
      continue;
    }
    if (need.verificationStatus !== 'VERIFIED') {
      unverifiedNeedCount += 1;
      continue;
    }
    if (!Number.isFinite(need.quantity) || need.quantity <= 0 || !need.normalizedUnit) {
      continue;
    }

    const canonicalNeed = canonicalizeAidQuantity(need.quantity, need.normalizedUnit);

    verifiedNeedCount += 1;
    trackUnitScope(
      need.disasterEventId,
      need.regionCode,
      need.regionName,
      need.category,
      need.normalizedItemKey,
      need.itemName,
      canonicalNeed.canonicalUnit
    );

    const grp = getOrCreateGroup({
      disasterEventId: need.disasterEventId,
      regionCode: need.regionCode,
      regionName: need.regionName,
      category: need.category,
      itemName: need.itemName,
      normalizedItemKey: need.normalizedItemKey,
      unit: canonicalNeed.canonicalUnit,
      normalizedUnit: canonicalNeed.canonicalUnit,
      updatedAt: need.updatedAt,
      isSimulation: need.isSimulation,
    });
    grp.totalVerifiedNeed += canonicalNeed.quantity;
    grp.verifiedNeedCount += 1;
  }

  for (const delivery of filteredDeliveries) {
    if (delivery.verificationStatus === 'REJECTED') {
      rejectedCount += 1;
      continue;
    }
    if (delivery.verificationStatus !== 'VERIFIED') {
      unverifiedDeliveryCount += 1;
      continue;
    }
    if (!Number.isFinite(delivery.quantity) || delivery.quantity <= 0 || !delivery.normalizedUnit) {
      continue;
    }

    const canonicalDelivery = canonicalizeAidQuantity(delivery.quantity, delivery.normalizedUnit);

    trackUnitScope(
      delivery.disasterEventId,
      delivery.regionCode,
      delivery.regionName,
      delivery.category,
      delivery.normalizedItemKey,
      delivery.itemName,
      canonicalDelivery.canonicalUnit
    );

    const grp = getOrCreateGroup({
      disasterEventId: delivery.disasterEventId,
      regionCode: delivery.regionCode,
      regionName: delivery.regionName,
      category: delivery.category,
      itemName: delivery.itemName,
      normalizedItemKey: delivery.normalizedItemKey,
      unit: canonicalDelivery.canonicalUnit,
      normalizedUnit: canonicalDelivery.canonicalUnit,
      updatedAt: delivery.updatedAt,
      isSimulation: delivery.isSimulation,
    });

    if (delivery.deliveryStage === 'CONFIRMED_RECEIVED') {
      confirmedDeliveryCount += 1;
      grp.totalConfirmedReceived += canonicalDelivery.quantity;
      grp.confirmedDeliveryCount += 1;
    } else {
      // Track pledged / in-transit transparently WITHOUT counting as received
      grp.pledgedOrInTransitQuantity += canonicalDelivery.quantity;
    }
  }

  const unitMismatchWarnings: string[] = [];
  for (const scope of unitsByItemScope.values()) {
    if (scope.units.size > 1) {
      unitMismatchWarnings.push(
        `Ketidaksesuaian satuan untuk "${scope.label}" di ${scope.regionName}: ditemukan satuan [${Array.from(scope.units).join(', ')}]. Tidak digabungkan agar perhitungan tetap akurat.`
      );
    }
  }

  const rows: AidReconciliationRowDTO[] = Array.from(groups.values())
    .map((g) => {
      const hasNeed = g.totalVerifiedNeed > 0;
      const remainingQuantity = hasNeed
        ? Math.max(0, Number((g.totalVerifiedNeed - g.totalConfirmedReceived).toFixed(2)))
        : 0;
      const surplusQuantity = hasNeed
        ? Math.max(0, Number((g.totalConfirmedReceived - g.totalVerifiedNeed).toFixed(2)))
        : 0;
      const fulfillmentPct = hasNeed
        ? Math.min(100, Math.round((g.totalConfirmedReceived / g.totalVerifiedNeed) * 1000) / 10)
        : null;

      let statusLabel: AidReconciliationRowDTO['statusLabel'] = 'Belum cukup data';
      if (hasNeed) {
        if (remainingQuantity === 0) {
          statusLabel = 'Terpenuhi';
        } else if (g.totalConfirmedReceived > 0) {
          statusLabel = 'Sebagian Terpenuhi';
        } else {
          statusLabel = 'Belum Terpenuhi';
        }
      }

      return {
        key: g.key,
        disasterEventId: g.disasterEventId,
        regionCode: g.regionCode,
        regionName: g.regionName,
        category: g.category,
        itemName: g.itemName,
        normalizedItemKey: g.normalizedItemKey,
        unit: g.unit,
        normalizedUnit: g.normalizedUnit,
        totalVerifiedNeed: Number(g.totalVerifiedNeed.toFixed(2)),
        totalConfirmedReceived: Number(g.totalConfirmedReceived.toFixed(2)),
        pledgedOrInTransitQuantity: Number(g.pledgedOrInTransitQuantity.toFixed(2)),
        remainingQuantity,
        surplusQuantity,
        fulfillmentPct,
        statusLabel,
        verifiedNeedCount: g.verifiedNeedCount,
        confirmedDeliveryCount: g.confirmedDeliveryCount,
        lastUpdatedAt: g.lastUpdatedAt,
        containsSimulation: g.containsSimulation,
      };
    })
    .sort((a, b) => {
      if (b.remainingQuantity !== a.remainingQuantity) {
        return b.remainingQuantity - a.remainingQuantity;
      }
      return b.lastUpdatedAt.localeCompare(a.lastUpdatedAt);
    });

  const rowsWithNeed = rows.filter((r) => r.totalVerifiedNeed > 0);
  if (rowsWithNeed.length === 0) {
    return {
      summaryStatus: 'INSUFFICIENT_DATA',
      summaryLabel: 'Belum cukup data',
      hasMixedUnits: false,
      commonUnit: null,
      totalVerifiedNeedAggregate: null,
      totalConfirmedReceivedAggregate: null,
      totalRemainingAggregate: null,
      overallFulfillmentPct: null,
      verifiedNeedCount,
      confirmedDeliveryCount,
      unverifiedNeedCount,
      unverifiedDeliveryCount,
      rejectedCount,
      unitMismatchWarnings,
      rows,
    };
  }

  const distinctUnits = new Set(rowsWithNeed.map((r) => r.normalizedUnit));
  const hasMixedUnits = distinctUnits.size > 1;
  const commonUnit = !hasMixedUnits ? Array.from(distinctUnits)[0] ?? null : null;

  let totalVerifiedNeedAggregate: number | null = null;
  let totalConfirmedReceivedAggregate: number | null = null;
  let totalRemainingAggregate: number | null = null;
  let overallFulfillmentPct: number | null = null;

  if (!hasMixedUnits) {
    totalVerifiedNeedAggregate = Number(
      rowsWithNeed.reduce((acc, r) => acc + r.totalVerifiedNeed, 0).toFixed(2)
    );
    totalConfirmedReceivedAggregate = Number(
      rowsWithNeed.reduce((acc, r) => acc + r.totalConfirmedReceived, 0).toFixed(2)
    );
    totalRemainingAggregate = Number(
      rowsWithNeed.reduce((acc, r) => acc + r.remainingQuantity, 0).toFixed(2)
    );
    overallFulfillmentPct =
      totalVerifiedNeedAggregate > 0
        ? Math.min(
            100,
            Math.round((totalConfirmedReceivedAggregate / totalVerifiedNeedAggregate) * 1000) / 10
          )
        : null;
  }

  return {
    summaryStatus: 'AVAILABLE',
    summaryLabel: hasMixedUnits
      ? 'Tersedia per item & satuan (multi-satuan tidak dijumlahkan)'
      : 'Terhitung dari kebutuhan & bantuan terverifikasi',
    hasMixedUnits,
    commonUnit,
    totalVerifiedNeedAggregate,
    totalConfirmedReceivedAggregate,
    totalRemainingAggregate,
    overallFulfillmentPct,
    verifiedNeedCount,
    confirmedDeliveryCount,
    unverifiedNeedCount,
    unverifiedDeliveryCount,
    rejectedCount,
    unitMismatchWarnings,
    rows,
  };
}
