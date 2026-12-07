"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AID_CATEGORY_LABELS,
  AID_DELIVERY_STAGE_LABELS,
  AID_PRIORITY_LABELS,
  AID_VERIFICATION_LABELS,
  type DisasterEventDetailDTO,
} from "@/types/aid";
import { NO_DATA_NOTICE_ID } from "@/lib/data-quality";
import { MobileReconciliationCards } from "@/components/aid/MobileReconciliationCards";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/DirectionIcon";

const TIMELINE_STATUS_LABELS: Record<string, string> = {
  VERIFIED: "Terverifikasi",
  UNVERIFIED: "Menunggu Verifikasi",
  REJECTED: "Ditolak",
  LIVE: "Data Langsung",
  SNAPSHOT: "Arsip Resmi",
  STALE: "Perlu Pembaruan",
  UNAVAILABLE: "Tidak Tersedia",
};

function formatWib(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return (
    d.toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    }) + " WIB"
  );
}

function isSafeHttpUrl(url?: string): url is string {
  return Boolean(url && /^https?:\/\//i.test(url));
}

export function EventDetailClient({
  initialDetail,
}: {
  initialDetail: DisasterEventDetailDTO;
}) {
  const [detail, setDetail] = useState<DisasterEventDetailDTO>(initialDetail);
  const [includeSim, setIncludeSim] = useState(false);
  const [loadingSim, setLoadingSim] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"reconciliation" | "impacts" | "timeline">(
    "reconciliation"
  );

  async function handleToggleSimulation(checked: boolean) {
    setIncludeSim(checked);
    setLoadingSim(true);
    setSimError(null);
    try {
      const res = await fetch(
        `/api/events/${encodeURIComponent(detail.event.id)}?includeSimulation=${checked ? "1" : "0"}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        setSimError("Gagal memuat data kejadian terbaru.");
        return;
      }
      const next = (await res.json()) as DisasterEventDetailDTO;
      setDetail(next);
    } catch {
      setSimError("Koneksi gagal saat memperbarui tampilan data.");
    } finally {
      setLoadingSim(false);
    }
  }

  const { event, impacts, stats, needs, deliveries, reconciliation, timeline, freshness } = detail;
  const needFormHref = `/kebutuhan?eventId=${encodeURIComponent(event.id)}&tab=need#form-catat`;
  const deliveryFormHref = `/kebutuhan?eventId=${encodeURIComponent(event.id)}&tab=delivery#form-catat`;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/kejadian"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Kembali ke Daftar Kejadian</span>
        </Link>
      </div>

      {/* Top Status & Action Strip */}
      <section className="rounded-2xl border border-border bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-[#0f3548] px-3 py-1 font-medium text-white">
              {event.typeLabel}
            </span>
            <span className="rounded-full border border-border bg-secondary-background px-3 py-1 font-mono text-secondary-text">
              {event.nature === "GEOLOGICAL" ? "Geologis" : "Hidrometeorologis / Lingkungan"}
            </span>
            <span
              className={`rounded-full border px-3 py-1 font-mono ${
                freshness.status === "LIVE"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                  : freshness.status === "STALE"
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-slate-300 bg-slate-50 text-slate-800"
              }`}
            >
              {freshness.label}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2.5 w-full lg:w-auto">
            <Link
              href={needFormHref}
              className="min-h-[42px] w-full sm:w-auto inline-flex items-center justify-center rounded-full bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-accent transition-colors"
            >
              Laporkan Kebutuhan
            </Link>
            <Link
              href={deliveryFormHref}
              className="min-h-[42px] w-full sm:w-auto inline-flex items-center justify-center rounded-full border border-border bg-white px-4 py-2 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
            >
              Laporkan Bantuan Masuk
            </Link>
          </div>
        </div>

        {simError && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            {simError}
          </p>
        )}

        {includeSim && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-950"
          >
            <strong>Mode Data Contoh (Simulasi) Aktif:</strong> Catatan bertanda{" "}
            <span className="font-mono font-semibold">[SIMULASI]</span> digunakan untuk demonstrasi
            alur pelacakan kebutuhan &amp; bantuan dan tidak mewakili statistik resmi lapangan.
          </div>
        )}

        {/* Core KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
          <div className="min-w-0 rounded-xl bg-[#faf8f2] p-3.5 sm:p-4">
            <p className="text-xs font-mono uppercase tracking-wider text-secondary-text">
              Wilayah Terdampak
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold text-primary mt-1 tabular-nums leading-tight break-words">
              <span>{event.impactedRegionsCount}</span>{" "}
              <span className="text-xs sm:text-sm font-medium text-secondary-text">Kab/Kota</span>
            </p>
            <p className="text-xs text-secondary-text mt-1">
              {event.statsCount} metrik sumber resmi
            </p>
          </div>

          <div className="min-w-0 rounded-xl bg-[#faf8f2] p-3.5 sm:p-4">
            <p className="text-xs font-mono uppercase tracking-wider text-secondary-text">
              Kebutuhan Terverifikasi
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold text-primary mt-1 tabular-nums leading-tight break-words">
              <span>{reconciliation.verifiedNeedCount}</span>{" "}
              <span className="text-xs sm:text-sm font-medium text-secondary-text">Catatan</span>
            </p>
            <p className="text-xs text-secondary-text mt-1">
              {reconciliation.unverifiedNeedCount} menunggu verifikasi
            </p>
          </div>

          <div className="min-w-0 rounded-xl bg-[#faf8f2] p-3.5 sm:p-4">
            <p className="text-xs font-mono uppercase tracking-wider text-secondary-text">
              Bantuan Terkonfirmasi
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold text-emerald-800 mt-1 tabular-nums leading-tight break-words">
              <span>{reconciliation.confirmedDeliveryCount}</span>{" "}
              <span className="text-xs sm:text-sm font-medium text-emerald-700">Pengiriman</span>
            </p>
            <p className="text-xs text-secondary-text mt-1">
              {reconciliation.unverifiedDeliveryCount} menunggu | {reconciliation.rejectedCount} ditolak
            </p>
          </div>

          <div className="min-w-0 rounded-xl bg-[#faf8f2] p-3.5 sm:p-4">
            <p className="text-xs font-mono uppercase tracking-wider text-secondary-text">
              Tingkat Pemenuhan
            </p>
            <p className="font-display text-lg font-bold text-primary mt-1 leading-snug break-words">
              {reconciliation.summaryStatus === "INSUFFICIENT_DATA"
                ? "Belum ada data"
                : reconciliation.overallFulfillmentPct !== null
                  ? `${reconciliation.overallFulfillmentPct}% Terpenuhi`
                  : "Beragam Satuan"}
            </p>
            <p className="text-xs text-secondary-text mt-1">
              {reconciliation.rows.length} kelompok item &amp; wilayah
            </p>
          </div>
        </div>
      </section>

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label="Bagian informasi kejadian bencana"
        className="flex flex-wrap gap-2 border-b border-border pb-3"
      >
        {[
          { id: "reconciliation", label: "Kebutuhan & Bantuan" },
          { id: "impacts", label: `Dampak Wilayah (${impacts.length})` },
          { id: "timeline", label: `Kronologi (${timeline.length})` },
        ].map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`min-h-[40px] rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-[#0f3548] text-white"
                  : "border border-border bg-white text-secondary-text hover:text-primary"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Needs vs Confirmed Assistance Reconciliation */}
      {activeTab === "reconciliation" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary-background/45 px-4 py-2.5 text-xs text-secondary-text">
            <span>
              Hanya catatan berstatus <strong className="text-primary">Terverifikasi</strong> yang
              masuk dalam perhitungan kekurangan barang.
            </span>
            <label className="inline-flex items-center gap-2 font-medium text-secondary-text cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeSim}
                disabled={loadingSim}
                onChange={(e) => void handleToggleSimulation(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary"
              />
              <span>Sertakan data contoh (Simulasi)</span>
            </label>
          </div>

          {reconciliation.unitMismatchWarnings.length > 0 && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-1 text-xs text-amber-950">
              <p className="font-semibold">Peringatan Konsistensi Satuan:</p>
              <ul className="list-disc pl-5 space-y-1">
                {reconciliation.unitMismatchWarnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {reconciliation.rows.length === 0 ? (
            <div className="rounded-2xl border border-border bg-white p-8 text-center space-y-3">
              <p className="font-display text-lg font-semibold text-primary">
                Belum cukup data kebutuhan &amp; bantuan terverifikasi
              </p>
              <p className="text-sm text-secondary-text max-w-xl mx-auto">
                {NO_DATA_NOTICE_ID} Hanya catatan berstatus Terverifikasi dengan bukti pendukung
                yang dihitung ke dalam perbandingan kekurangan barang.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href={needFormHref}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-medium text-white hover:bg-accent transition-colors"
                >
                  <span>Laporkan Kebutuhan</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href={deliveryFormHref}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-5 py-2 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                >
                  <span>Laporkan Bantuan Masuk</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-border bg-[#faf8f2] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-primary">
                    Perbandingan Kebutuhan vs Bantuan Diterima
                  </h2>
                  <p className="text-xs text-secondary-text">
                    Rumus: Masih Kurang = Total Dibutuhkan − Sudah Diterima. Bantuan yang baru
                    dijanjikan atau sedang dikirim dipisahkan.
                  </p>
                </div>
              </div>
              <div className="p-4 md:hidden">
                <MobileReconciliationCards rows={reconciliation.rows} />
              </div>

              {/* Desktop Full Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-border bg-secondary-background/50 text-secondary-text">
                      <th className="py-3 px-4 font-semibold">Barang &amp; Wilayah</th>
                      <th className="py-3 px-4 font-semibold text-right">Total Dibutuhkan</th>
                      <th className="py-3 px-4 font-semibold text-right">Sudah Diterima</th>
                      <th className="py-3 px-4 font-semibold text-right">Janji / Dalam Pengiriman</th>
                      <th className="py-3 px-4 font-semibold text-right">Masih Kurang</th>
                      <th className="py-3 px-4 font-semibold">Status Pemenuhan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {reconciliation.rows.map((row) => (
                      <tr key={row.key} className="hover:bg-secondary-background/30">
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-primary">{row.itemName}</span>
                            {row.containsSimulation && (
                              <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 font-mono text-[10px] text-amber-950">
                                SIMULASI
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-secondary-text mt-0.5">
                            {row.regionName} ({row.regionCode}) |{" "}
                            {AID_CATEGORY_LABELS[row.category]}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono">
                          {row.totalVerifiedNeed.toLocaleString("id-ID")} {row.normalizedUnit}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-emerald-800">
                          {row.totalConfirmedReceived.toLocaleString("id-ID")} {row.normalizedUnit}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-secondary-text">
                          {row.pledgedOrInTransitQuantity.toLocaleString("id-ID")}{" "}
                          {row.normalizedUnit}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-[#b91c1c]">
                          {row.totalVerifiedNeed > 0 ? (
                            <div className="space-y-0.5">
                              <span>
                                {row.remainingQuantity.toLocaleString("id-ID")} {row.normalizedUnit}
                              </span>
                              {row.surplusQuantity > 0 && (
                                <span className="block text-[11px] font-medium text-emerald-800">
                                  Surplus: +{row.surplusQuantity.toLocaleString("id-ID")}{" "}
                                  {row.normalizedUnit}
                                </span>
                              )}
                            </div>
                          ) : (
                            "Belum cukup data"
                          )}
                        </td>
                        <td className="py-3.5 px-4 min-w-[140px]">
                          {row.fulfillmentPct !== null ? (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-xs font-mono">
                                <span>{row.statusLabel}</span>
                                <span>{row.fulfillmentPct}%</span>
                              </div>
                              <div className="h-2 w-full rounded-full bg-secondary-background overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-700"
                                  style={{ width: `${row.fulfillmentPct}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-secondary-text">Belum cukup data</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Detailed Individual Needs & Deliveries Cards */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section className="min-w-0 rounded-2xl border border-border bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-primary">
                  Daftar Catatan Kebutuhan ({needs.length})
                </h3>
                <Link
                  href={needFormHref}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0f3548] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors whitespace-nowrap shrink-0"
                >
                  + Tambah Kebutuhan
                </Link>
              </div>
              {needs.length === 0 ? (
                <p className="text-xs text-secondary-text">{NO_DATA_NOTICE_ID}</p>
              ) : (
                <div className="space-y-3">
                  {needs.map((n) => (
                    <article
                      key={n.id}
                      className="rounded-xl border border-border p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-primary">
                          {n.itemName} — {n.quantity.toLocaleString("id-ID")} {n.unit}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {n.isSimulation && (
                            <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 font-mono text-[10px] text-amber-950">
                              SIMULASI
                            </span>
                          )}
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                              n.verificationStatus === "VERIFIED"
                                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                : n.verificationStatus === "REJECTED"
                                  ? "border-red-300 bg-red-50 text-red-900"
                                  : "border-amber-300 bg-amber-50 text-amber-900"
                            }`}
                          >
                            {AID_VERIFICATION_LABELS[n.verificationStatus]}
                          </span>
                        </div>
                      </div>
                      <p className="text-secondary-text">
                        {n.regionName} | Prioritas {AID_PRIORITY_LABELS[n.priority]}
                      </p>
                      <p className="text-primary-text">{n.description}</p>
                      <p className="text-secondary-text font-mono text-[11px]">
                        Sumber: {n.sourceName} | {formatWib(n.reportedAt)} | Bukti: {n.evidenceCount}
                      </p>
                      {n.publicEvidences && n.publicEvidences.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1.5">
                          {n.publicEvidences.map((ev) => (
                            <a
                              key={ev.id}
                              href={`/api/aid/evidence/${encodeURIComponent(ev.id)}`}
                              className="min-h-[34px] inline-flex items-center rounded-lg border border-border bg-secondary-background/50 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                            >
                              Unduh Bukti: {ev.fileName}
                            </a>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-border bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-base font-semibold text-primary">
                  Daftar Penyaluran &amp; Bantuan ({deliveries.length})
                </h3>
                <Link
                  href={deliveryFormHref}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0f3548] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors whitespace-nowrap shrink-0"
                >
                  + Tambah Bantuan
                </Link>
              </div>
              {deliveries.length === 0 ? (
                <p className="text-xs text-secondary-text">{NO_DATA_NOTICE_ID}</p>
              ) : (
                <div className="space-y-3">
                  {deliveries.map((d) => (
                    <article
                      key={d.id}
                      className="rounded-xl border border-border p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-primary">
                          {d.itemName} — {d.quantity.toLocaleString("id-ID")} {d.unit}
                        </span>
                        <div className="flex items-center gap-1.5">
                          {d.isSimulation && (
                            <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 font-mono text-[10px] text-amber-950">
                              SIMULASI
                            </span>
                          )}
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                              d.verificationStatus === "VERIFIED"
                                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                : d.verificationStatus === "REJECTED"
                                  ? "border-red-300 bg-red-50 text-red-900"
                                  : "border-amber-300 bg-amber-50 text-amber-900"
                            }`}
                          >
                            {AID_VERIFICATION_LABELS[d.verificationStatus]}
                          </span>
                        </div>
                      </div>
                      <p className="text-secondary-text">
                        {d.regionName} | Tahap: {AID_DELIVERY_STAGE_LABELS[d.deliveryStage]}
                      </p>
                      <p className="text-primary-text">{d.recipientDescription}</p>
                      <p className="text-secondary-text font-mono text-[11px]">
                        Penyalur: {d.providerName} |{" "}
                        {d.receivedDate
                          ? `Diterima: ${formatWib(d.receivedDate)}`
                          : `Dikirim: ${formatWib(d.deliveryDate)}`}{" "}
                        | Bukti: {d.evidenceCount}
                      </p>
                      {d.publicEvidences && d.publicEvidences.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1.5">
                          {d.publicEvidences.map((ev) => (
                            <a
                              key={ev.id}
                              href={`/api/aid/evidence/${encodeURIComponent(ev.id)}`}
                              className="min-h-[34px] inline-flex items-center rounded-lg border border-border bg-secondary-background/50 px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                            >
                              Unduh Bukti: {ev.fileName}
                            </a>
                          ))}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Tab 2: Affected Regions & Official Statistics */}
      {activeTab === "impacts" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-border bg-[#faf8f2]">
              <h2 className="font-display text-lg font-semibold text-primary">
                Wilayah Terdampak Resmi ({impacts.length})
              </h2>
            </div>
            {impacts.length === 0 ? (
              <p className="p-6 text-sm text-secondary-text">{NO_DATA_NOTICE_ID}</p>
            ) : (
              <>
                {/* Mobile Scannable Impact Cards (< md) */}
                <div className="md:hidden p-4 space-y-3">
                  {impacts.map((imp) => (
                    <article
                      key={`mobile-imp-${imp.id}`}
                      className="rounded-xl border border-border bg-[#faf9f6] p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-sm text-primary">{imp.regionName}</p>
                          <p className="font-mono text-secondary-text">Kode {imp.regionCode}</p>
                        </div>
                        <span className="text-secondary-text text-right">
                          {imp.sourcePublisher ?? imp.sourceTitle ?? "Sumber Resmi"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="rounded-lg bg-secondary-background/60 p-2">
                          <span className="block text-secondary-text">Terdampak</span>
                          <span className="font-mono font-semibold text-primary">
                            {imp.affectedCount !== undefined
                              ? imp.affectedCount.toLocaleString("id-ID")
                              : "—"}
                          </span>
                        </div>
                        <div className="rounded-lg bg-secondary-background/60 p-2">
                          <span className="block text-secondary-text">Mengungsi</span>
                          <span className="font-mono font-semibold text-primary">
                            {imp.displacedCount !== undefined
                              ? imp.displacedCount.toLocaleString("id-ID")
                              : "—"}
                          </span>
                        </div>
                        <div className="rounded-lg bg-secondary-background/60 p-2">
                          <span className="block text-secondary-text">Rusak</span>
                          <span className="font-mono font-semibold text-primary">
                            {imp.damagedHouses !== undefined
                              ? imp.damagedHouses.toLocaleString("id-ID")
                              : "—"}
                          </span>
                        </div>
                      </div>
                      {isSafeHttpUrl(imp.sourceUrl) && (
                        <a
                          href={imp.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 font-medium text-primary hover:bg-secondary-background transition-colors"
                        >
                          <span>Tautan sumber</span>
                          <ArrowRightIcon className="h-3 w-3" />
                        </a>
                      )}
                    </article>
                  ))}
                </div>

                {/* Desktop Full Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs sm:text-sm border-collapse">
                    <thead>
                      <tr className="border-b border-border bg-secondary-background/50 text-secondary-text">
                        <th className="py-3 px-4 font-semibold">Wilayah (BPS)</th>
                        <th className="py-3 px-4 font-semibold text-right">Terdampak</th>
                        <th className="py-3 px-4 font-semibold text-right">Mengungsi</th>
                        <th className="py-3 px-4 font-semibold text-right">Rumah Rusak</th>
                        <th className="py-3 px-4 font-semibold">Sumber</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {impacts.map((imp) => (
                        <tr key={imp.id}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-primary">{imp.regionName}</div>
                            <div className="font-mono text-[11px] text-secondary-text">
                              Kode {imp.regionCode}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono">
                            {imp.affectedCount !== undefined
                              ? imp.affectedCount.toLocaleString("id-ID")
                              : "—"}
                          </td>
                          <td className="py-3 px-4 text-right font-mono">
                            {imp.displacedCount !== undefined
                              ? imp.displacedCount.toLocaleString("id-ID")
                              : "—"}
                          </td>
                          <td className="py-3 px-4 text-right font-mono">
                            {imp.damagedHouses !== undefined
                              ? imp.damagedHouses.toLocaleString("id-ID")
                              : "—"}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="text-primary font-medium">
                              {imp.sourcePublisher ?? imp.sourceTitle ?? "Sumber Resmi"}
                            </div>
                            {isSafeHttpUrl(imp.sourceUrl) && (
                              <a
                                href={imp.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                              >
                                <span>Tautan sumber</span>
                                <ArrowRightIcon className="h-3 w-3" />
                              </a>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {stats.length > 0 && (
            <div className="rounded-2xl border border-border bg-white p-5 space-y-4">
              <h3 className="font-display text-base font-semibold text-primary">
                Statistik Terhubung ({stats.length})
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {stats.slice(0, 12).map((s) => (
                  <div key={s.id} className="rounded-xl border border-border bg-[#faf8f2] p-3.5 text-xs space-y-1">
                    <p className="text-secondary-text">{s.label}</p>
                    <p className="font-display text-xl font-bold text-primary">
                      {s.value} {s.unit ?? ""}
                    </p>
                    <p className="text-secondary-text font-mono text-[11px]">
                      {s.regionName ? `${s.regionName} | ` : ""}
                      {s.source.publisher ?? s.source.title}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Chronological Disaster Timeline */}
      {activeTab === "timeline" && (
        <section className="rounded-2xl border border-border bg-white p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-semibold text-primary">
              Kronologi Kejadian, Dampak, Kebutuhan &amp; Verifikasi
            </h2>
            <p className="text-xs text-secondary-text">
              Seluruh entri diurutkan berdasarkan timestamp sumber aktual tanpa rekayasa urutan.
            </p>
          </div>
          {timeline.length === 0 ? (
            <p className="text-sm text-secondary-text">{NO_DATA_NOTICE_ID}</p>
          ) : (
            <ol className="relative border-l-2 border-primary/20 ml-3 space-y-6">
              {timeline.map((item) => (
                <li key={item.id} className="ml-5 space-y-1">
                  <span
                    className="absolute -left-[9px] mt-1.5 h-4 w-4 rounded-full border-2 border-white bg-primary"
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <time
                      dateTime={item.occurredAt}
                      className="font-mono font-semibold text-primary"
                    >
                      {formatWib(item.occurredAt)}
                    </time>
                    {item.verificationStatus && (
                      <span className="rounded-full border border-border bg-secondary-background px-2 py-0.5 text-[11px] font-medium text-primary">
                        {TIMELINE_STATUS_LABELS[item.verificationStatus] ?? item.verificationStatus}
                      </span>
                    )}
                    {item.isSimulation && (
                      <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 font-mono text-[10px] text-amber-950">
                        SIMULASI
                      </span>
                    )}
                  </div>
                  <h3 className="font-semibold text-sm text-primary">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-secondary-text leading-relaxed">
                    {item.description}
                  </p>
                  <p className="text-[11px] font-mono text-secondary-text">
                    Sumber: {item.sourceName}
                    {item.regionName ? ` | Wilayah: ${item.regionName}` : ""}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
