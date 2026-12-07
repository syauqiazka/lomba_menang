import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { MainLayout, PageHero } from "@/components/layout";
import { EventsDirectoryClient } from "@/components/events/EventsDirectoryClient";
import { getCachedDisasterEvents } from "@/lib/cached-loaders";
import { ArrowRightIcon } from "@/components/ui/DirectionIcon";

export const metadata: Metadata = {
  title: "Daftar Kejadian Bencana & Dampak | ResQMap",
  description:
    "Telusuri kejadian bencana Indonesia berdasarkan jenis dan skala peristiwa, beserta jumlah wilayah terdampak, kebutuhan terverifikasi, bantuan terkonfirmasi diterima, dan kronologi bukti resmi.",
};

async function EventsListLoader() {
  const { events } = await getCachedDisasterEvents();
  return <EventsDirectoryClient events={events} />;
}

export default function KejadianPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Direktori Peristiwa Resmi"
        title="Daftar Kejadian Bencana"
        description="Saring kejadian menurut jenis bencana atau skala peristiwa untuk meninjau wilayah terdampak, kronologi resmi, serta perbandingan kebutuhan warga dan bantuan diterima."
        imageSrc="/images/hero-indonesia-map.jpg"
        imageAlt="Peta topografi kejadian bencana Indonesia"
      />
      <div className="container-main py-8 md:py-12 space-y-6">
        <div className="rounded-2xl border border-border bg-white px-4 py-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-secondary-text leading-relaxed">
            Halaman ini menampilkan profil per peristiwa bencana. Untuk memantau kekurangan barang
            lintas bencana atau mengirim laporan baru, buka halaman{" "}
            <strong className="text-primary">Kebutuhan &amp; Bantuan</strong>.
          </p>
          <Link
            href="/kebutuhan"
            className="min-h-[44px] sm:min-h-[38px] flex-shrink-0 inline-flex items-center gap-1.5 rounded-full border border-border bg-secondary-background/60 px-4 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
          >
            <span>Buka Kebutuhan &amp; Bantuan</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        <Suspense
          fallback={
            <div className="space-y-6">
              <div className="h-36 rounded-2xl border border-border bg-white animate-pulse" />
              <div className="grid gap-5 md:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-56 rounded-2xl border border-border bg-white animate-pulse"
                  />
                ))}
              </div>
              <div className="h-44 rounded-2xl border border-border bg-white animate-pulse" />
            </div>
          }
        >
          <EventsListLoader />
        </Suspense>
      </div>
    </MainLayout>
  );
}
