"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/DirectionIcon";
import {
  filterAndGroupEvents,
  getDisasterNatureLabel,
  getDisasterTypeBadgeClasses,
  getEventTypeOptions,
  type EventNatureFilter,
} from "@/lib/events-directory";
import type { DisasterEventSummaryDTO } from "@/types/aid";

function formatEventDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  });
}

export function EventsDirectoryClient({
  events,
}: {
  events: DisasterEventSummaryDTO[];
}) {
  const [selectedType, setSelectedType] = useState<string>("ALL");
  const [selectedNature, setSelectedNature] = useState<EventNatureFilter>("ALL");
  const [query, setQuery] = useState("");

  const typeOptions = useMemo(() => getEventTypeOptions(events), [events]);

  const { specificEvents, weeklyRecaps, totalMatched } = useMemo(
    () =>
      filterAndGroupEvents(events, {
        type: selectedType,
        nature: selectedNature,
        query,
      }),
    [events, selectedType, selectedNature, query]
  );

  const hasActiveFilter =
    selectedType !== "ALL" || selectedNature !== "ALL" || query.trim() !== "";

  function handleReset() {
    setSelectedType("ALL");
    setSelectedNature("ALL");
    setQuery("");
  }

  if (events.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-white p-8 text-center space-y-3">
        <h2 className="font-display text-lg font-semibold text-primary">
          Belum ada data kejadian yang tersedia
        </h2>
        <p className="text-sm text-secondary-text max-w-lg mx-auto">
          Tidak adanya catatan pada halaman ini bukan berarti wilayah bebas risiko bencana.
          Pantau feed kejadian langsung pada halaman Peta Nasional.
        </p>
        <Link
          href="/peta"
          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-medium text-white hover:bg-accent transition-colors"
        >
          <span>Buka Peta Nasional</span>
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Filter & Search Toolbar */}
      <section
        aria-label="Filter dan pencarian kejadian bencana"
        className="rounded-2xl border border-border bg-white p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="events-search"
              className="block text-xs font-medium text-secondary-text mb-1.5"
            >
              Cari kejadian atau wilayah terdampak
            </label>
            <input
              id="events-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Contoh: Flores, Sumatera, Banjir, NTT..."
              className="min-h-[44px] w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-primary"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter sifat bencana"
              className="inline-flex flex-wrap items-center gap-1.5"
            >
              {(
                [
                  { id: "ALL", label: "Semua Sifat" },
                  { id: "GEOLOGICAL", label: "Geologis" },
                  { id: "ENVIRONMENTAL", label: "Hidrometeorologis" },
                ] as const
              ).map((item) => {
                const active = selectedNature === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedNature(item.id)}
                    className={`min-h-[44px] sm:min-h-[40px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-[#0f3548] bg-[#0f3548] text-[#faf9f6]"
                        : "border-border bg-white text-primary hover:bg-secondary-background"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[44px] sm:min-h-[40px] rounded-full border border-border bg-secondary-background/60 px-3.5 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background transition-colors cursor-pointer"
              >
                Reset Filter
              </button>
            )}
          </div>
        </div>

        {/* Disaster Type Filter Pills */}
        <div
          role="group"
          aria-label="Filter jenis bencana"
          className="flex flex-wrap items-center gap-2 pt-3 border-t border-border-inner"
        >
          <button
            type="button"
            aria-pressed={selectedType === "ALL"}
            onClick={() => setSelectedType("ALL")}
            className={`min-h-[44px] sm:min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              selectedType === "ALL"
                ? "border-[#0f3548] bg-[#0f3548] text-[#faf9f6]"
                : "border-border bg-white text-primary hover:bg-secondary-background"
            }`}
          >
            <span>Semua Jenis</span>
            <span
              className={`font-mono text-xs tabular-nums ${
                selectedType === "ALL" ? "text-[#faf9f6]/85" : "text-secondary-text"
              }`}
            >
              {events.length}
            </span>
          </button>

          {typeOptions.map((opt) => {
            const active = selectedType === opt.type;
            return (
              <button
                key={opt.type}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedType(opt.type)}
                className={`min-h-[44px] sm:min-h-[38px] rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? "border-[#0f3548] bg-[#0f3548] text-[#faf9f6]"
                    : "border-border bg-white text-primary hover:bg-secondary-background"
                }`}
              >
                <span>{opt.label}</span>
                <span
                  className={`font-mono text-xs tabular-nums ${
                    active ? "text-[#faf9f6]/85" : "text-secondary-text"
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>

        <p aria-live="polite" className="text-xs text-secondary-text">
          Menampilkan <strong className="text-primary tabular-nums">{totalMatched}</strong> dari{" "}
          <span className="tabular-nums">{events.length}</span> kejadian (
          <span className="tabular-nums">{specificEvents.length}</span> kejadian spesifik,{" "}
          <span className="tabular-nums">{weeklyRecaps.length}</span> rekap mingguan BNPB).
        </p>
      </section>

      {totalMatched === 0 ? (
        <div className="rounded-2xl border border-border bg-white p-8 text-center space-y-3">
          <h2 className="font-display text-lg font-semibold text-primary">
            Tidak ada kejadian yang sesuai dengan filter
          </h2>
          <p className="text-sm text-secondary-text max-w-lg mx-auto">
            Coba ubah kata kunci pencarian atau pilih semua jenis dan sifat bencana untuk
            melihat seluruh daftar peristiwa tercatat.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[44px] inline-flex items-center rounded-full bg-primary px-5 py-2 text-xs font-medium text-white hover:bg-accent transition-colors cursor-pointer"
          >
            Reset Semua Filter
          </button>
        </div>
      ) : (
        <div className="space-y-10">
          {/* Section 1: Specific & Priority Disaster Events */}
          {specificEvents.length > 0 && (
            <section aria-labelledby="specific-events-heading" className="space-y-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2
                    id="specific-events-heading"
                    className="font-display text-xl sm:text-2xl font-semibold text-primary"
                  >
                    Kejadian Spesifik &amp; Prioritas
                  </h2>
                  <span className="rounded-full border border-border bg-white px-2.5 py-0.5 text-xs font-mono font-medium text-primary tabular-nums">
                    {specificEvents.length}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-secondary-text max-w-[70ch]">
                  Peristiwa bencana dengan lokasi dan cakupan dampak spesifik yang dipantau
                  secara terpisah dari agregasi mingguan nasional.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {specificEvents.map((ev) => (
                  <article
                    key={ev.id}
                    className="rounded-2xl border border-border bg-white p-5 sm:p-6 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-medium ${getDisasterTypeBadgeClasses(
                              ev.type
                            )}`}
                          >
                            {ev.typeLabel}
                          </span>
                          <span className="rounded-full border border-[#cbd5e1] bg-[#f1f5f9] px-2.5 py-0.5 font-medium text-[#334155]">
                            {getDisasterNatureLabel(ev.nature)}
                          </span>
                        </div>
                        <time
                          dateTime={ev.occurredAt}
                          className="font-mono text-secondary-text tabular-nums"
                        >
                          {formatEventDate(ev.occurredAt)}
                        </time>
                      </div>

                      <h3 className="font-display text-lg sm:text-xl font-semibold text-primary leading-snug">
                        {ev.name}
                      </h3>
                      {ev.description && (
                        <p className="text-xs sm:text-sm text-secondary-text line-clamp-2 leading-relaxed">
                          {ev.description}
                        </p>
                      )}
                    </div>

                    <div className="space-y-4 pt-3 border-t border-border">
                      <div className="grid grid-cols-3 divide-x divide-border text-center text-xs rounded-xl bg-[#faf8f2] py-2.5 tabular-nums">
                        <div className="px-2">
                          <p className="font-display text-base font-bold text-primary">
                            {ev.impactedRegionsCount}
                          </p>
                          <p className="text-xs text-secondary-text">Wilayah Terdampak</p>
                        </div>
                        <div className="px-2">
                          <p className="font-display text-base font-bold text-primary">
                            {ev.verifiedNeedsCount}
                          </p>
                          <p className="text-xs text-secondary-text">Kebutuhan Terverifikasi</p>
                        </div>
                        <div className="px-2">
                          <p className="font-display text-base font-bold text-emerald-800">
                            {ev.confirmedDeliveriesCount}
                          </p>
                          <p className="text-xs text-secondary-text">Bantuan Diterima</p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Link
                          href={`/kejadian/${encodeURIComponent(ev.id)}`}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-accent transition-colors"
                        >
                          <span>Lihat Detail Kejadian</span>
                          <ArrowRightIcon className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/kebutuhan?eventId=${encodeURIComponent(ev.id)}&tab=need#form-catat`}
                          className="min-h-[44px] inline-flex items-center rounded-full border border-border bg-white px-4 py-2 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                        >
                          Laporkan Kebutuhan
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* Section 2: National Weekly BNPB Recaps */}
          {weeklyRecaps.length > 0 && (
            <section aria-labelledby="weekly-recaps-heading" className="space-y-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2
                    id="weekly-recaps-heading"
                    className="font-display text-xl sm:text-2xl font-semibold text-primary"
                  >
                    Rekap Mingguan Nasional (BNPB)
                  </h2>
                  <span className="rounded-full border border-border bg-white px-2.5 py-0.5 text-xs font-mono font-medium text-primary tabular-nums">
                    {weeklyRecaps.length}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-secondary-text max-w-[70ch]">
                  Ringkasan kejadian berkala skala nasional dari geoportal mingguan BNPB,
                  dipisahkan agar tidak bercampur dengan peristiwa spesifik di atas.
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-white divide-y divide-border overflow-hidden">
                {weeklyRecaps.map((ev) => (
                  <article
                    key={ev.id}
                    className="p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-secondary-background/35 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 font-medium ${getDisasterTypeBadgeClasses(
                            ev.type
                          )}`}
                        >
                          {ev.typeLabel}
                        </span>
                        <span className="rounded-full border border-[#cbd5e1] bg-[#f1f5f9] px-2.5 py-0.5 font-medium text-[#334155]">
                          {getDisasterNatureLabel(ev.nature)}
                        </span>
                        <time
                          dateTime={ev.occurredAt}
                          className="font-mono text-secondary-text tabular-nums"
                        >
                          {formatEventDate(ev.occurredAt)}
                        </time>
                      </div>

                      <h3 className="font-display text-base sm:text-lg font-semibold text-primary leading-snug">
                        {ev.name}
                      </h3>
                      {ev.description && (
                        <p className="text-xs text-secondary-text leading-relaxed">
                          {ev.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-shrink-0">
                      <div className="flex items-center gap-4 text-xs tabular-nums bg-[#faf8f2] rounded-xl px-3.5 py-2 border border-border/60">
                        <div>
                          <span className="font-display font-bold text-primary">
                            {ev.impactedRegionsCount}
                          </span>{" "}
                          <span className="text-secondary-text">wilayah</span>
                        </div>
                        <div>
                          <span className="font-display font-bold text-primary">
                            {ev.verifiedNeedsCount}
                          </span>{" "}
                          <span className="text-secondary-text">kebutuhan</span>
                        </div>
                        <div>
                          <span className="font-display font-bold text-emerald-800">
                            {ev.confirmedDeliveriesCount}
                          </span>{" "}
                          <span className="text-secondary-text">bantuan</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/kejadian/${encodeURIComponent(ev.id)}`}
                          className="min-h-[44px] sm:min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-accent transition-colors"
                        >
                          <span>Lihat Detail</span>
                          <ArrowRightIcon className="h-3.5 w-3.5" />
                        </Link>
                        <Link
                          href={`/kebutuhan?eventId=${encodeURIComponent(ev.id)}&tab=need#form-catat`}
                          className="min-h-[44px] sm:min-h-[40px] inline-flex items-center rounded-full border border-border bg-white px-3.5 py-2 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                        >
                          Laporkan
                        </Link>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

