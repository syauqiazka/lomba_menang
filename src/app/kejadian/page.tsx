import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { MainLayout, PageHero } from "@/components/layout";
import { listDisasterEventsWithSummary } from "@/lib/aid-store";

export const metadata: Metadata = {
  title: "Daftar Kejadian Bencana & Dampak | ResQMap",
  description:
    "Telusuri kejadian bencana Indonesia beserta jumlah wilayah terdampak, kebutuhan terverifikasi, bantuan terkonfirmasi diterima, dan timeline bukti resmi.",
};

async function EventsListLoader() {
  await connection();
  const { events } = await listDisasterEventsWithSummary({
    includeSimulation: false,
    page: 1,
    limit: 30,
  });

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
          className="inline-flex items-center rounded-full bg-primary px-5 py-2 text-xs font-medium text-white"
        >
          Buka Peta Nasional →
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      {events.map((ev) => (
        <article
          key={ev.id}
          className="rounded-2xl border border-border bg-white p-6 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="rounded-full bg-[#0f3548] px-3 py-0.5 font-medium text-white">
                {ev.typeLabel}
              </span>
              <time dateTime={ev.occurredAt} className="font-mono text-secondary-text">
                {new Date(ev.occurredAt).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </time>
            </div>
            <h2 className="font-display text-xl font-semibold text-primary leading-snug">
              {ev.name}
            </h2>
            {ev.description && (
              <p className="text-xs sm:text-sm text-secondary-text line-clamp-2">
                {ev.description}
              </p>
            )}
          </div>

          <div className="space-y-4 pt-3 border-t border-border">
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg bg-[#faf8f2] border border-border p-2">
                <p className="font-display text-base font-bold text-primary">
                  {ev.impactedRegionsCount}
                </p>
                <p className="text-[11px] text-secondary-text">Kab/Kota</p>
              </div>
              <div className="rounded-lg bg-[#faf8f2] border border-border p-2">
                <p className="font-display text-base font-bold text-primary">
                  {ev.verifiedNeedsCount}
                </p>
                <p className="text-[11px] text-secondary-text">Kebutuhan Valid</p>
              </div>
              <div className="rounded-lg bg-[#faf8f2] border border-border p-2">
                <p className="font-display text-base font-bold text-emerald-800">
                  {ev.confirmedDeliveriesCount}
                </p>
                <p className="text-[11px] text-secondary-text">Bantuan Diterima</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                href={`/kejadian/${encodeURIComponent(ev.id)}`}
                className="min-h-[40px] inline-flex items-center rounded-full bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-accent transition-colors"
              >
                Buka Detail &amp; Selisih Kebutuhan →
              </Link>
              <Link
                href={`/kebutuhan?eventId=${encodeURIComponent(ev.id)}`}
                className="text-xs text-primary underline"
              >
                Catat Kebutuhan
              </Link>
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}

export default function KejadianPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Peta → Kejadian → Dampak → Kebutuhan → Bantuan"
        title="Daftar Kejadian Bencana & Rekonsiliasi"
        description="Pilih kejadian bencana resmi untuk meninjau dampak per kabupaten/kota, catatan kebutuhan warga, bantuan yang benar-benar terkonfirmasi diterima, serta timeline peristiwa."
        imageSrc="/images/hero-indonesia-map.jpg"
        imageAlt="Peta topografi kejadian bencana Indonesia"
      />
      <div className="container-main py-8 md:py-12">
        <Suspense
          fallback={
            <div className="grid gap-5 md:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-56 rounded-2xl border border-border bg-white animate-pulse"
                />
              ))}
            </div>
          }
        >
          <EventsListLoader />
        </Suspense>
      </div>
    </MainLayout>
  );
}
