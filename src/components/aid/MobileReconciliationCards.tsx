"use client";

import Link from "next/link";
import { AID_CATEGORY_LABELS, type AidReconciliationRowDTO } from "@/types/aid";

interface MobileReconciliationCardsProps {
  rows: AidReconciliationRowDTO[];
  linkToEvent?: boolean;
}

export function MobileReconciliationCards({
  rows,
  linkToEvent = false,
}: MobileReconciliationCardsProps) {
  return (
    <div className="md:hidden space-y-3">
      {rows.map((row) => (
        <article
          key={`mobile-${row.key}`}
          className="rounded-xl border border-border bg-[#faf9f6] p-4 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {linkToEvent ? (
                  <Link
                    href={`/kejadian/${encodeURIComponent(row.disasterEventId)}`}
                    className="font-semibold text-sm text-primary hover:underline"
                  >
                    {row.itemName}
                  </Link>
                ) : (
                  <span className="font-semibold text-sm text-primary">{row.itemName}</span>
                )}
                {row.containsSimulation && (
                  <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 font-mono text-xs text-amber-950">
                    SIMULASI
                  </span>
                )}
              </div>
              <p className="text-xs text-secondary-text mt-0.5">
                {row.regionName} ({row.regionCode}) · {AID_CATEGORY_LABELS[row.category]}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-secondary-background px-2.5 py-1 font-mono text-xs text-primary">
              {row.fulfillmentPct !== null ? `${row.fulfillmentPct}%` : "Terbatas"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-secondary-background/60 p-2.5">
              <span className="block text-xs text-secondary-text">Kebutuhan Valid</span>
              <span className="mt-0.5 block font-mono text-sm font-semibold text-primary">
                {row.totalVerifiedNeed.toLocaleString("id-ID")} {row.normalizedUnit}
              </span>
            </div>
            <div className="rounded-lg bg-emerald-50 p-2.5">
              <span className="block text-xs text-emerald-900">Diterima (Verified)</span>
              <span className="mt-0.5 block font-mono text-sm font-semibold text-emerald-800">
                {row.totalConfirmedReceived.toLocaleString("id-ID")} {row.normalizedUnit}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 border-t border-border-inner">
            <div>
              <span className="text-secondary-text">Sisa Kebutuhan: </span>
              <strong className="font-mono text-[#b91c1c]">
                {row.totalVerifiedNeed > 0
                  ? `${row.remainingQuantity.toLocaleString("id-ID")} ${row.normalizedUnit}`
                  : "Belum cukup data"}
              </strong>
              {row.surplusQuantity > 0 && (
                <span className="ml-2 font-mono font-semibold text-emerald-800">
                  (Surplus +{row.surplusQuantity.toLocaleString("id-ID")} {row.normalizedUnit})
                </span>
              )}
            </div>
            <span className="font-mono text-secondary-text">
              Dijanjikan/Jalan: {row.pledgedOrInTransitQuantity.toLocaleString("id-ID")}{" "}
              {row.normalizedUnit}
            </span>
          </div>

          {row.fulfillmentPct !== null && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-secondary-text">
                <span>{row.statusLabel}</span>
                <span className="font-mono">{row.fulfillmentPct}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-secondary-background overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-700"
                  style={{ width: `${row.fulfillmentPct}%` }}
                />
              </div>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
