import { Suspense } from "react";
import { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { MainLayout } from "@/components/layout";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { HeroQuickExplorer } from "@/components/home/HeroQuickExplorer";
import { EditorialSpotlightCarousel } from "@/components/home/EditorialSpotlightCarousel";
import { ImpactCounterBanner } from "@/components/ui/ImpactCounterBanner";
import { LinkButton } from "@/components/ui/Button";
import { ArrowRightIcon, ArrowUpRightIcon } from "@/components/ui/DirectionIcon";
import { StatisticDisplay } from "@/components/ui/StatisticDisplay";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import {
  getCachedCaseStudies,
  getCachedHomeStats,
  getCachedLiveSituation,
} from "@/lib/cached-loaders";
import {
  formatIndonesianDecimal,
  formatRelativeTimeId,
  formatTimeWIBWithSeconds,
} from "@/lib/map-utils";

export const metadata: Metadata = {
  title: "ResQMap — Transparansi Kebencanaan, Kebutuhan & Bantuan Terkonfirmasi",
  description:
    "ResQMap membantu memetakan lokasi bencana, dampak wilayah, kebutuhan warga terdampak, bantuan yang terkonfirmasi diterima, dan selisih kebutuhan berbasis bukti resmi.",
  openGraph: {
    title: "ResQMap — Transparansi Kebencanaan & Bantuan Terkonfirmasi",
    description:
      "Transparansi kebutuhan bencana dan bantuan terkonfirmasi diterima berbasis bukti resmi Indonesia.",
    type: "website",
    locale: "id_ID",
    siteName: "ResQMap",
  },
};

async function LiveSituationBrief() {
  const { latestEq, isInatewsLive, updatedAt, summaryCounts } = await getCachedLiveSituation();
  const refTimeMs = updatedAt ? new Date(updatedAt).getTime() : undefined;

  return (
    <aside
      aria-label="Ringkasan situasi terkini"
      className="h-full flex flex-col rounded-3xl border border-border bg-white shadow-[0_12px_40px_rgba(15,53,72,0.08)] overflow-hidden"
    >
      <div className="px-6 py-4 bg-[#0f3548] text-white flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-medium tracking-widest uppercase text-white/90">
          Situasi Terkini
        </span>
        <span className="inline-flex items-center px-3 py-1 rounded-full border border-white/20 bg-white/10 text-xs font-medium text-white">
          {isInatewsLive ? "BMKG InaTEWS Live" : "Snapshot Resmi"}
        </span>
      </div>

      <div className="p-6 flex-1 flex flex-col justify-between gap-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-secondary-text">
              Gempabumi Terbaru (BMKG InaTEWS)
            </span>
            {latestEq && (
              <span className="text-xs font-mono text-secondary-text">
                {formatRelativeTimeId(latestEq.occurredAt, refTimeMs)}
              </span>
            )}
          </div>

          {latestEq ? (
            <div className="p-4 rounded-2xl bg-background space-y-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display font-bold tabular-nums text-2xl text-[#b91c1c]">
                  M {formatIndonesianDecimal(latestEq.metrics?.magnitude ?? "?")}
                </span>
                <span className="font-mono text-xs text-secondary-text">
                  {formatTimeWIBWithSeconds(latestEq.occurredAt)}
                </span>
              </div>
              <p className="text-sm font-medium text-primary leading-snug">
                {latestEq.locationText}
              </p>
              <p className="text-xs text-secondary-text">
                Kedalaman {latestEq.metrics?.depth ?? "-"}
                {latestEq.metrics?.eventStatus ? ` — ${latestEq.metrics.eventStatus}` : ""}
              </p>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-background text-xs text-secondary-text">
              Pantauan gempabumi realtime BMKG InaTEWS tersedia di halaman Peta Nasional.
            </div>
          )}
        </div>

        <div className="space-y-2.5 pt-4 border-t border-border-inner">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-secondary-text">
              Status Akses &amp; Bantuan (BNPB &amp; PU)
            </span>
            <span className="text-xs font-mono text-secondary-text">
              {summaryCounts.regencyCount} kab/kota
            </span>
          </div>

          <div className="divide-y divide-border-inner text-sm">
            <Link
              href="/peta?status=AKSES_TERISOLIR"
              className="flex items-center justify-between gap-3 py-2.5 px-2 hover:bg-background/80 rounded-lg transition-colors"
            >
              <span className="text-primary font-medium">Akses terisolir</span>
              <span className="font-mono text-xs font-semibold text-status-danger-text">
                {summaryCounts.statusCounts.aksesTerisolir} kab/kota
              </span>
            </Link>

            <Link
              href="/peta?status=DILAPORKAN_BELUM_MENERIMA_BANTUAN"
              className="flex items-center justify-between gap-3 py-2.5 px-2 hover:bg-background/80 rounded-lg transition-colors"
            >
              <span className="text-primary font-medium">Dilaporkan belum terima bantuan</span>
              <span className="font-mono text-xs font-semibold text-status-warning-text">
                {summaryCounts.statusCounts.belumMenerimaBantuan} kab/kota
              </span>
            </Link>

            <Link
              href="/peta?status=BELUM_TERVERIFIKASI"
              className="flex items-center justify-between gap-3 py-2.5 px-2 hover:bg-background/80 rounded-lg transition-colors"
            >
              <span className="text-primary font-medium">Belum terverifikasi</span>
              <span className="font-mono text-xs font-semibold text-status-neutral-text">
                {summaryCounts.statusCounts.belumTerverifikasi} kab/kota
              </span>
            </Link>
          </div>
        </div>

        <LinkButton href="/peta" size="md" className="w-full">
          Pantau Peta Interaktif →
        </LinkButton>
      </div>
    </aside>
  );
}

function HeroBriefSkeleton() {
  return (
    <div
      className="h-[410px] rounded-3xl border border-border bg-secondary-background/60 animate-pulse"
      role="status"
      aria-label="Memuat ringkasan situasi terkini"
    />
  );
}

async function HeroLiveTelemetry() {
  const { latestEq, isInatewsLive, updatedAt, summaryCounts } = await getCachedLiveSituation();
  const refTimeMs = updatedAt ? new Date(updatedAt).getTime() : undefined;

  return (
    <aside
      aria-label="Telemetri resmi dan status akses terkini"
      className="hidden xl:flex flex-col w-80 rounded-2xl bg-[#071822]/80 backdrop-blur-xl border border-white/15 text-white p-4 shadow-[0_24px_60px_rgba(0,0,0,0.42)] flex-shrink-0"
    >
      <div className="border-b border-white/10 pb-2.5 flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#f5b731]">
          TELEMETRI BMKG / BNPB
        </span>
        <span className="font-mono text-[11px] text-white/75">
          {isInatewsLive ? "InaTEWS Live" : "Snapshot Resmi"}
        </span>
      </div>

      <div className="py-3 space-y-1">
        {latestEq ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display font-bold tabular-nums text-2xl text-white">
                M {formatIndonesianDecimal(latestEq.metrics?.magnitude ?? "?")}
              </span>
              <span className="font-mono text-[11px] text-white/70">
                {latestEq.metrics?.depth ?? "-"} | {formatTimeWIBWithSeconds(latestEq.occurredAt)}
              </span>
            </div>
            <p className="text-xs text-white/90 leading-snug line-clamp-2">
              {latestEq.locationText}
            </p>
            <p className="font-mono text-[11px] text-white/60">
              {formatRelativeTimeId(latestEq.occurredAt, refTimeMs)}
            </p>
          </>
        ) : (
          <p className="text-xs text-white/80 leading-relaxed">
            Pantauan seismik BMKG InaTEWS aktif di Peta Nasional.
          </p>
        )}
      </div>

      <div className="pt-3 border-t border-white/10 grid grid-cols-2 gap-2.5">
        <Link
          href="/peta?status=AKSES_TERISOLIR"
          className="rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 px-3 py-2 transition-colors"
        >
          <p className="font-display font-bold tabular-nums text-lg text-[#fca5a5] leading-tight">
            {summaryCounts.statusCounts.aksesTerisolir}
          </p>
          <p className="text-[11px] text-white/80 mt-0.5">Akses Terisolir</p>
        </Link>
        <Link
          href="/peta?status=DILAPORKAN_BELUM_MENERIMA_BANTUAN"
          className="rounded-xl bg-white/8 hover:bg-white/14 border border-white/10 px-3 py-2 transition-colors"
        >
          <p className="font-display font-bold tabular-nums text-lg text-[#fcd34d] leading-tight">
            {summaryCounts.statusCounts.belumMenerimaBantuan}
          </p>
          <p className="text-[11px] text-white/80 mt-0.5">Belum Terima Bantuan</p>
        </Link>
      </div>
    </aside>
  );
}

function HeroLiveTelemetrySkeleton() {
  return (
    <div
      className="hidden xl:flex w-80 h-[206px] rounded-2xl bg-[#071822]/60 border border-white/10 animate-pulse flex-shrink-0"
      role="status"
      aria-label="Memuat telemetri resmi terkini"
    />
  );
}

async function NationalStatsFromDb() {
  const { dbStats, provinceCount, regencyCount, sourceCount } = await getCachedHomeStats();

  if (dbStats.length > 0) {
    const formatted = dbStats.map((s) => ({
      key: s.key,
      label: s.label,
      value: s.value,
      unit: s.unit ?? undefined,
      asOfDate: s.asOfDate,
      source: {
        id: s.source.id,
        title: s.source.title,
        publisher: s.source.publisher ?? undefined,
        category: s.source.category,
        publicationDate: s.source.publicationDate ?? undefined,
        accessDate: s.source.accessDate,
        url: s.source.url ?? undefined,
      },
    }));

    return (
      <>
        <ScrollReveal className="grid gap-6 md:grid-cols-3" staggerSelector="article">
          {formatted.map((stat) => (
            <StatisticDisplay key={stat.key} data={stat} variant="featured" />
          ))}
        </ScrollReveal>
        <p className="text-secondary-text text-sm mt-6 text-center">
          Cakupan basis data aktif: <strong className="text-primary">{provinceCount} provinsi</strong> dan{" "}
          <strong className="text-primary">{regencyCount} kabupaten/kota</strong> dengan{" "}
          <strong className="text-primary">{sourceCount} sumber terverifikasi</strong> di{" "}
          <Link href="/sumber" className="underline text-primary hover:text-accent">
            Registri Sumber
          </Link>
          .
        </p>
      </>
    );
  }

  const snapshotDate = new Date("2026-11-28T00:00:00.000Z");
  const readinessStats = [
    {
      key: "mapped_provinces",
      label: "Provinsi Terpetakan",
      value: String(provinceCount),
      unit: "provinsi",
      asOfDate: snapshotDate,
      source: {
        id: "bps-big-provinces",
        title: "Data Administratif BPS / BIG",
        publisher: "BPS / BIG",
        category: "OFFICIAL" as const,
        publicationDate: new Date("2024-01-01T00:00:00.000Z"),
        accessDate: snapshotDate,
      },
    },
    {
      key: "mapped_regencies",
      label: "Kabupaten/Kota Terpetakan",
      value: String(regencyCount),
      unit: "kabupaten/kota",
      asOfDate: snapshotDate,
      source: {
        id: "big-regencies",
        title: "Data Batas Wilayah BIG / Ina-GEO",
        publisher: "BIG",
        category: "OFFICIAL" as const,
        publicationDate: new Date("2024-01-01T00:00:00.000Z"),
        accessDate: snapshotDate,
      },
    },
    {
      key: "registered_sources",
      label: "Sumber Data Terdaftar",
      value: String(sourceCount),
      unit: "sumber",
      asOfDate: snapshotDate,
      source: {
        id: "source-registry",
        title: "Registri Sumber Platform",
        publisher: "Tim Platform",
        category: "EDITORIAL" as const,
        publicationDate: snapshotDate,
        accessDate: snapshotDate,
      },
    },
  ];

  return (
    <ScrollReveal className="grid gap-6 md:grid-cols-3" staggerSelector="article">
      {readinessStats.map((stat) => (
        <StatisticDisplay key={stat.key} data={stat} variant="featured" />
      ))}
    </ScrollReveal>
  );
}

function NationalStatsSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-3" role="status" aria-label="Memuat statistik nasional">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-44 bg-secondary-background rounded-2xl border border-border animate-pulse" />
      ))}
    </div>
  );
}

function getCaseStudyCover(slug: string): { src: string; alt: string } {
  if (slug.includes("ntt")) {
    return {
      src: "/images/case-ntt-volcano.jpg",
      alt: "Topografi busur kepulauan Nusa Tenggara Timur dan Flores",
    };
  }
  return {
    src: "/images/case-aceh-hydro.jpg",
    alt: "Topografi wilayah Sumatera bagian utara dan Aceh",
  };
}

async function FeaturedCaseStudiesFromDb() {
  const summaries = await getCachedCaseStudies();

  return (
    <ScrollReveal className="grid gap-8 md:grid-cols-2" staggerSelector="article">
      {summaries.map((cs) => {
        const cover = getCaseStudyCover(cs.slug);
        return (
          <article
            key={cs.slug}
            className="group rounded-3xl border border-border bg-background overflow-hidden flex flex-col shadow-[0_2px_12px_rgba(11,13,15,0.04)] hover:border-primary/35 transition-all"
          >
            <div className="relative h-56 w-full overflow-hidden bg-[#1a2e36]">
              <Image
                src={cover.src}
                alt={cover.alt}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#0a141c]/85 via-[#0a141c]/25 to-transparent"
                aria-hidden="true"
              />
              <div className="absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={cs.eventType === "geological" ? "warning" : "safe"} size="sm">
                    {cs.eventType === "geological" ? "Geologis" : "Hidrometeorologis"}
                  </Badge>
                  <Badge variant={cs.status === "active" ? "safe" : "neutral"} size="sm">
                    {cs.statusLabel}
                  </Badge>
                </div>
                <time
                  dateTime={cs.isoDate}
                  className="rounded-full bg-black/55 backdrop-blur-md px-3 py-1 font-mono text-xs text-white"
                >
                  {cs.dateLabel}
                </time>
              </div>
              <div className="absolute bottom-4 left-5 right-5">
                <h3 className="font-display font-semibold text-xl md:text-2xl text-white leading-snug">
                  {cs.title}
                </h3>
              </div>
            </div>

            <div className="p-6 flex flex-col flex-1">
              <p className="text-secondary-text text-sm mb-5 leading-relaxed">{cs.description}</p>

              <div className="grid grid-cols-3 divide-x divide-border-inner text-center mb-4 p-3 rounded-2xl bg-[#f1f5f7]">
                {cs.quickStats.map((qs) => (
                  <div key={qs.label} className="px-1">
                    <div className="font-display font-bold tabular-nums text-lg sm:text-xl text-primary">
                      {qs.value}
                    </div>
                    <div className="text-xs text-secondary-text mt-0.5">{qs.label}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-start content-start gap-1.5 mb-5 flex-1">
                {cs.statusBadges.map((st) => (
                  <StatusBadge key={st} status={st} />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border-inner mt-auto">
                <LinkButton size="sm" href={cs.href}>
                  Baca Studi Kasus →
                </LinkButton>
                <Link
                  href={`/peta?prov=${encodeURIComponent(cs.provinceCode)}`}
                  className="text-xs font-medium text-secondary-text hover:text-primary underline underline-offset-4"
                >
                  Buka di Peta ({cs.region}) →
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </ScrollReveal>
  );
}

function CaseStudiesSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-2" role="status" aria-label="Memuat studi kasus unggulan">
      {[0, 1].map((i) => (
        <div key={i} className="h-[440px] bg-secondary-background rounded-3xl border border-border animate-pulse" />
      ))}
    </div>
  );
}

const disasterContext = [
  {
    title: "Bencana Geologis",
    badge: "Geologis",
    variant: "neutral" as const,
    image: "/images/case-ntt-volcano.jpg",
    imageAlt: "Busur vulkanik kepulauan Indonesia bagian timur",
    description:
      "Gempabumi, tsunami, dan aktivitas gunung api — dipantau melalui BMKG InaTEWS Realtime & PVMBG MAGMA Indonesia.",
  },
  {
    title: "Bencana Hidrometeorologis",
    badge: "Hidrometeorologis",
    variant: "warning" as const,
    image: "/images/case-aceh-hydro.jpg",
    imageAlt: "Wilayah sungai dan pegunungan Sumatera",
    description:
      "Banjir, longsor, dan cuaca ekstrem — dipadukan dengan BMKG Nowcast CAP 1.2 dan titik jalan putus SITABA PU/BNPB.",
  },
  {
    title: "Lingkungan & Karhutla",
    badge: "Lingkungan",
    variant: "safe" as const,
    image: "/images/karhutla-forest-haze.jpg",
    imageAlt: "Kanopi hutan rawa gambut dan sungai Kalimantan di bawah kabut tipis",
    description:
      "Titik panas kebakaran hutan & lahan serta risiko pesisir — dipantau harian lewat satelit NASA FIRMS & BNPB.",
  },
];

export default function HomePage() {
  return (
    <MainLayout hasHero>
      {/* BAND 1 — Full-Bleed Atmospheric Peta Indonesia Hero */}
      <section className="relative min-h-[100dvh] lg:h-[100dvh] lg:min-h-[680px] lg:max-h-[900px] flex flex-col justify-between pt-24 pb-6 md:pt-24 md:pb-7 overflow-hidden bg-[#0c1a24] text-white">
        <Image
          src="/images/hero-indonesia-map.jpg"
          alt="Citra satelit Kepulauan Indonesia dan Laut Flores dari NASA MODIS"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#0a151e]/82 via-[#0c1a24]/45 to-transparent"
          aria-hidden="true"
        />
        <div
          className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#0a151e]/82 via-[#0a151e]/28 to-transparent"
          aria-hidden="true"
        />

        <div className="container-main relative z-10 flex-1 flex flex-col justify-between gap-5 lg:gap-6">
          <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-6 pt-2 md:pt-4">
            <ScrollReveal className="max-w-3xl space-y-4">
              <h1 className="font-display font-semibold uppercase tracking-[-0.025em] leading-[1.02] text-4xl sm:text-5xl lg:text-[4rem] text-white">
                PANTAU BENCANA,
                <span className="block mt-1">BANTUAN</span>
                <span className="block">TRANSPARAN</span>
              </h1>

              <p className="max-w-xl text-sm sm:text-base text-white/90 leading-relaxed">
                Pantau kejadian bencana secara real-time di 38 provinsi dan 514 kabupaten/kota,
                status akses wilayah, kebutuhan warga, dan bantuan terkonfirmasi diterima — tanpa
                donasi perantara.
              </p>
            </ScrollReveal>

            {/* Live Telemetry & Field Access Panel */}
            <Suspense fallback={<HeroLiveTelemetrySkeleton />}>
              <HeroLiveTelemetry />
            </Suspense>
          </div>

          <div className="space-y-4">
            {/* Bottom Anchor Row */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex -space-x-2" aria-hidden="true">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/85 bg-[#0f3548] font-mono text-[10px] font-bold text-white">
                    BMKG
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/85 bg-[#16697a] font-mono text-[10px] font-bold text-white">
                    BNPB
                  </span>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-white/85 bg-[#2e6b5e] font-mono text-[10px] font-bold text-white">
                    PU
                  </span>
                </div>
                <div>
                  <p className="font-display font-semibold text-lg sm:text-xl text-white leading-tight">
                    38 Provinsi, 514 Kab/Kota
                  </p>
                  <p className="text-xs text-white/80">Telemetri Resmi &amp; Terverifikasi</p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:ml-auto">
                <Link
                  href="/peta"
                  className="inline-flex items-center justify-center rounded-full bg-[#f5b731] px-6 py-2.5 text-sm font-semibold text-[#092230] hover:bg-[#facc15] transition-colors shadow-md"
                >
                  Pantau Peta Live
                </Link>
                <Link
                  href="/peta"
                  aria-label="Buka Peta Nasional"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 backdrop-blur-md border border-white/30 text-white hover:bg-white hover:text-[#0f3548] transition-colors flex-shrink-0"
                >
                  <ArrowUpRightIcon className="w-4 h-4" />
                </Link>
              </div>
            </div>

            {/* Mobile Thumb-Zone Quick Actions (Mobile Only) */}
            <nav
              aria-label="Aksi cepat seluler"
              className="grid grid-cols-2 gap-2.5 md:hidden"
            >
              <Link
                href="/peta"
                className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-white/25 bg-[#0f3548]/85 backdrop-blur-md px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors"
              >
                <span>Peta Nasional</span>
                <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-[#f5b731]" />
              </Link>
              <Link
                href="/kebutuhan"
                className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-white/25 bg-[#0f3548]/85 backdrop-blur-md px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors"
              >
                <span>Kebutuhan &amp; Selisih</span>
                <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-[#f5b731]" />
              </Link>
              <Link
                href="/community"
                className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-white/25 bg-[#0f3548]/85 backdrop-blur-md px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors"
              >
                <span>Lapor Lapangan</span>
                <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-[#f5b731]" />
              </Link>
              <Link
                href="/asisten"
                className="min-h-[48px] flex items-center justify-between gap-2 rounded-2xl border border-white/25 bg-[#0f3548]/85 backdrop-blur-md px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors"
              >
                <span>Asisten AI</span>
                <ArrowUpRightIcon className="h-4 w-4 shrink-0 text-[#f5b731]" />
              </Link>
            </nav>

            {/* Interactive Quick Explorer Bar */}
            <HeroQuickExplorer />
          </div>
        </div>
      </section>

      {/* BAND 2 — Light Editorial Bento Showcase ("Layanan & Modul Utama") */}
      <section className="py-16 md:py-24 bg-background" aria-labelledby="bento-heading">
        <div className="container-main">
          <ScrollReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 id="bento-heading" className="font-display font-medium text-3xl md:text-5xl text-primary tracking-tight">
                Layanan &amp; Modul Utama
              </h2>
            </div>
            <Link
              href="/sumber"
              className="min-h-[40px] inline-flex items-center justify-center rounded-full border border-border bg-white px-4 py-2 text-xs sm:text-sm font-medium text-primary hover:bg-secondary-background hover:border-primary/40 transition-colors self-start sm:self-auto"
            >
              Lihat Registri Sumber Resmi →
            </Link>
          </ScrollReveal>

          {/* Row 1: 3 Photo-Backed Bento Cards */}
          <ScrollReveal
            staggerSelector=".bento-card"
            className="grid grid-cols-1 gap-4 md:grid-cols-12 mb-4"
          >
            <Link
              href="/peta"
              className="bento-card group relative min-w-0 md:col-span-4 min-h-[17rem] md:h-72 rounded-3xl overflow-hidden bg-[#1a2e36] border border-border"
            >
              <Image
                src="/images/hero-indonesia-map.jpg"
                alt="Citra satelit kepulauan Indonesia"
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0a141c]/65 via-[#0a141c]/20 to-[#0a141c]/80" aria-hidden="true" />
              <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                <div>
                  <span className="font-mono text-xs uppercase tracking-wider text-white/85">
                    01 / Geospasial
                  </span>
                  <h3 className="font-display font-semibold text-xl text-white mt-1">
                    Peta Nasional Live
                  </h3>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-xs text-white/90 max-w-[200px]">
                    BMKG InaTEWS, MAGMA, NASA FIRMS &amp; status akses 514 kab/kota.
                  </p>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f3548] group-hover:scale-110 transition-transform flex-shrink-0">
                    <ArrowRightIcon className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>

            <Link
              href="/tren"
              className="bento-card group relative min-w-0 md:col-span-4 min-h-[17rem] md:h-72 rounded-3xl overflow-hidden bg-[#1e2c26] border border-border"
            >
              <Image
                src="/images/karhutla-forest-haze.jpg"
                alt="Pantauan hutan rawa gambut Kalimantan untuk analisis tren"
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0a141c]/65 via-[#0a141c]/20 to-[#0a141c]/80" aria-hidden="true" />
              <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                <div>
                  <span className="font-mono text-xs uppercase tracking-wider text-white/85">
                    02 / Analitik
                  </span>
                  <h3 className="font-display font-semibold text-xl text-white mt-1">
                    Tren &amp; Rapor 38 Provinsi
                  </h3>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-xs text-white/90 max-w-[210px]">
                    Grafik kejadian harian serta perbandingan mingguan dan tahunan.
                  </p>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f3548] group-hover:scale-110 transition-transform flex-shrink-0">
                    <ArrowRightIcon className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>

            <Link
              href="/asisten"
              className="bento-card group relative min-w-0 md:col-span-4 min-h-[17rem] md:h-72 rounded-3xl overflow-hidden bg-[#0c1b26] border border-border"
            >
              <Image
                src="/images/ops-command-desk.jpg"
                alt="Ruang kendali pemantauan data situasi darurat"
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0a141c]/65 via-[#0a141c]/20 to-[#0a141c]/80" aria-hidden="true" />
              <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                <div>
                  <span className="font-mono text-xs uppercase tracking-wider text-white/85">
                    03 / Google ADK + MCP
                  </span>
                  <h3 className="font-display font-semibold text-xl text-white mt-1">
                    Asisten Analis Bencana AI
                  </h3>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-xs text-white/90 max-w-[210px]">
                    Tanya jawab berbasis dua server MCP read-only terverifikasi.
                  </p>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f3548] group-hover:scale-110 transition-transform flex-shrink-0">
                    <ArrowRightIcon className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>
          </ScrollReveal>

          {/* Row 2: Photo Card + Ocean-Teal Highlight Card + Warm Ivory Info Card */}
          <ScrollReveal
            staggerSelector=".bento-card-2"
            className="grid grid-cols-1 gap-4 md:grid-cols-12"
          >
            <Link
              href="/community"
              className="bento-card-2 group relative min-w-0 md:col-span-4 min-h-[16rem] md:h-64 rounded-3xl overflow-hidden bg-[#1e2e34] border border-border"
            >
              <Image
                src="/images/community-field-report.jpg"
                alt="Peninjauan lapangan kondisi banjir bersama masyarakat dan petugas"
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0a141c]/65 via-[#0a141c]/20 to-[#0a141c]/80" aria-hidden="true" />
              <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                <div>
                  <span className="font-mono text-xs uppercase tracking-wider text-white/85">
                    04 / Human-in-the-Loop
                  </span>
                  <h3 className="font-display font-semibold text-xl text-white mt-1">
                    Komunitas Terverifikasi
                  </h3>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-xs text-white/90 max-w-[210px]">
                    Laporan lapangan warga dengan moderasi manusia &amp; privasi UU PDP.
                  </p>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f3548] group-hover:scale-110 transition-transform flex-shrink-0">
                    <ArrowRightIcon className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>

            <Link
              href="/kebutuhan"
              className="bento-card-2 group relative min-w-0 md:col-span-4 min-h-[16rem] md:h-64 rounded-3xl overflow-hidden bg-[#0c1b26] text-white border border-border hover:border-[#f5b731]/60 transition-colors"
            >
              <Image
                src="/images/aid-logistics-relief.jpg"
                alt="Distribusi logistik bantuan bencana di lapangan"
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0a141c]/70 via-[#0a141c]/35 to-[#0a141c]/85" aria-hidden="true" />
              <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <span className="font-mono text-xs uppercase tracking-wider text-[#fde047]">
                    05 / Rekonsiliasi Bukti
                  </span>
                  <h3 className="font-display font-semibold text-2xl text-white leading-snug">
                    Kebutuhan &amp; Bantuan Terkonfirmasi
                  </h3>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-xs text-white/90 max-w-[220px]">
                    Hitung selisih antara kebutuhan valid warga dengan bantuan yang benar-benar diterima.
                  </p>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f3548] group-hover:scale-110 transition-transform flex-shrink-0">
                    <ArrowRightIcon className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>

            <Link
              href="/metodologi"
              className="bento-card-2 group relative min-w-0 md:col-span-4 min-h-[16rem] md:h-64 rounded-3xl overflow-hidden border border-border bg-[#0c1b26] text-white"
            >
              <Image
                src="/images/verification-desk-audit.jpg"
                alt="Peta dan kompas verifikasi metodologi data"
                fill
                sizes="(max-width: 768px) 100vw, 33vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0a141c]/75 via-[#0a141c]/45 to-[#0a141c]/90" aria-hidden="true" />
              <div className="relative z-10 h-full p-6 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <span className="font-mono text-xs uppercase tracking-wider text-[#fde047]">
                    06 / Metodologi &amp; Tata Kelola
                  </span>
                  <h3 className="font-display font-semibold text-xl text-white">
                    Standar Data &amp; Saluran Darurat Resmi
                  </h3>
                </div>
                <div className="flex items-end justify-between gap-3">
                  <p className="text-xs text-white/90 max-w-[215px]">
                    Audit sumber data instansi resmi, normalisasi kode BIG 514, dan kontak BNPB 117 / Basarnas 115.
                  </p>
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#0f3548] group-hover:scale-110 transition-transform flex-shrink-0">
                    <ArrowRightIcon className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </Link>
          </ScrollReveal>
        </div>
      </section>

      {/* Interactive Editorial Spotlight Carousel */}
      <EditorialSpotlightCarousel />

      {/* BAND 3 — Deep Ocean Contrast Band #1 (Kinetic Editorial Typography + 50/50 Visual Split) */}
      <section className="py-16 md:py-24 bg-[#0c1e2b] text-[#faf9f6]" aria-label="Prinsip transparansi platform">
        <div className="container-main space-y-12">
          <ScrollReveal className="max-w-6xl mx-auto text-center space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-x-6 sm:gap-x-8 gap-y-2 text-2xl sm:text-4xl lg:text-[2.65rem] font-display font-normal tracking-tight">
              <span className="text-[#faf9f6]">Data Resmi</span>
              <span className="text-[#faf9f6]">Peta Realtime</span>
              <span className="text-[#b8cdd9]">Akses Terbuka</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 sm:gap-x-8 gap-y-2 text-2xl sm:text-4xl lg:text-[2.65rem] font-display font-normal tracking-tight">
              <span className="text-[#b8cdd9]">Respon Cepat</span>
              <span className="text-[#faf9f6]">Verifikasi Manusia</span>
              <span className="text-[#b8cdd9]">Bantuan Akuntabel</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 sm:gap-x-8 gap-y-2 text-2xl sm:text-4xl lg:text-[2.65rem] font-display font-normal tracking-tight">
              <span className="text-[#faf9f6]">Transparansi Publik</span>
              <span className="text-[#b8cdd9]">Lindungi Penyintas</span>
            </div>
          </ScrollReveal>

          {/* 50/50 Split Visual Showcase */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="group relative h-[380px] sm:h-[440px] rounded-3xl overflow-hidden border border-white/15">
              <Image
                src="/images/case-aceh-hydro.jpg"
                alt="Pantauan geospasial dan akses wilayah Indonesia"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a141c]/90 via-[#0a141c]/30 to-transparent" aria-hidden="true" />
              <div className="relative z-10 h-full p-7 sm:p-9 flex flex-col justify-end items-start gap-3">
                <h3 className="font-display font-semibold text-2xl sm:text-3xl text-white">
                  Titik Gempa &amp; Status Akses 514 Kab/Kota
                </h3>
                <p className="text-xs sm:text-sm text-white/85 max-w-md">
                  Pantau sebaran gempabumi BMKG InaTEWS, gunung api MAGMA, dan wilayah dengan jalan terisolir.
                </p>
                <LinkButton variant="inverted" size="md" href="/peta">
                  BUKA PETA LIVE →
                </LinkButton>
              </div>
            </div>

            <div className="group relative h-[380px] sm:h-[440px] rounded-3xl overflow-hidden border border-white/15">
              <Image
                src="/images/aid-logistics-relief.jpg"
                alt="Dokumentasi distribusi logistik bantuan di lapangan"
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover object-center group-hover:scale-105 transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a141c]/90 via-[#0a141c]/30 to-transparent" aria-hidden="true" />
              <div className="relative z-10 h-full p-7 sm:p-9 flex flex-col justify-end items-start gap-3">
                <h3 className="font-display font-semibold text-2xl sm:text-3xl text-white">
                  Pelacakan Kebutuhan &amp; Bantuan Terkonfirmasi
                </h3>
                <p className="text-xs sm:text-sm text-white/85 max-w-md">
                  Pantau kebutuhan warga terdampak, bantuan yang terkonfirmasi diterima, bukti lapangan, dan selisih pemenuhan.
                </p>
                <LinkButton variant="inverted" size="md" href="/kebutuhan">
                  BUKA PELACAK KEBUTUHAN →
                </LinkButton>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* BAND 4 — Warm Sunlit Ivory Editorial About + Live Situation Brief */}
      <section className="py-16 md:py-24 bg-[#faf8f2] border-b border-[#e8dec7]" aria-labelledby="about-heading">
        <div className="container-main space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="font-mono text-xs uppercase tracking-widest text-secondary-text">
                Tentang Platform
              </p>
              <h2 id="about-heading" className="font-display font-bold text-3xl sm:text-4xl text-primary mt-1">
                ResQMap Indonesia
              </h2>
            </div>
            <p className="text-xs font-mono text-secondary-text">
              Transparency of Disaster Needs &amp; Confirmed Assistance
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-12 items-stretch">
            <ScrollReveal className="lg:col-span-5 flex flex-col" y={20}>
              <Suspense fallback={<HeroBriefSkeleton />}>
                <LiveSituationBrief />
              </Suspense>
            </ScrollReveal>

            <ScrollReveal className="lg:col-span-7 flex flex-col justify-between gap-6" delay={0.08} y={24}>
              <div className="space-y-4">
                <p className="text-base sm:text-lg text-primary-text leading-relaxed">
                  Di ResQMap, setiap data bencana disajikan dengan prinsip{" "}
                  <strong>Transparency of Disaster Needs and Confirmed Assistance</strong>. Kami
                  menyelaraskan telemetri resmi BMKG InaTEWS, BNPB Geoportal, PVMBG MAGMA, SITABA
                  Kementerian PU, serta NASA FIRMS untuk menautkan kejadian, dampak, kebutuhan, dan
                  bantuan yang benar-benar terkonfirmasi diterima.
                </p>
                <p className="text-sm sm:text-base text-secondary-text leading-relaxed">
                  Platform ini bukan penampung dana atau pemroses pembayaran. Laporan komunitas dimoderasi
                  oleh manusia dan dilindungi sesuai standar privasi UU PDP No. 27 Tahun 2022 sebelum
                  dipublikasikan secara terbatas.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <LinkButton href="/metodologi" size="md">
                    PELAJARI METODOLOGI →
                  </LinkButton>
                  <LinkButton href="/login" variant="secondary" size="md">
                    Masuk / Ajukan Laporan
                  </LinkButton>
                </div>
              </div>

              <div className="relative flex-1 min-h-[240px] sm:min-h-[280px] rounded-3xl overflow-hidden border border-border shadow-md">
                <Image
                  src="/images/ops-command-desk.jpg"
                  alt="Ruang kendali operasi informasi kebencanaan terpadu"
                  fill
                  sizes="(max-width: 1024px) 100vw, 58vw"
                  className="object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a141c]/70 via-transparent to-transparent" aria-hidden="true" />
                <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-center justify-between gap-2 text-white">
                  <span className="font-mono text-xs uppercase tracking-widest text-white/90">
                    0% Non-Komersial — Audit Sumber Terbuka
                  </span>
                  <span className="rounded-full bg-black/45 backdrop-blur-md px-3 py-1 text-xs">
                    BIG / BPS 514 Kode Wilayah
                  </span>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* BAND 5 — National Context & Featured Case Studies */}
      <section className="py-16 md:py-24 bg-white border-b border-border" aria-labelledby="national-context-heading">
        <div className="container-main space-y-16">
          <div>
            <header className="text-center max-w-2xl mx-auto mb-10 space-y-2">
              <h2 id="national-context-heading" className="font-display font-semibold text-3xl md:text-4xl text-primary uppercase tracking-tight">
                Konteks Nasional
              </h2>
              <p className="text-secondary-text text-sm md:text-base">
                Statistik dampak resmi dari basis data platform — setiap angka mencantumkan tanggal dan sumber asalnya.
              </p>
            </header>

            <Suspense fallback={<NationalStatsSkeleton />}>
              <NationalStatsFromDb />
            </Suspense>
          </div>

          <div className="pt-8 border-t border-border">
            <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <h2 className="font-display font-semibold text-2xl md:text-4xl text-primary">
                  Studi Kasus Prioritas
                </h2>
              </div>
              <Link
                href="/kasus"
                className="min-h-[40px] inline-flex items-center justify-center rounded-full border border-border bg-white px-4 py-2 text-xs sm:text-sm font-medium text-primary hover:bg-secondary-background hover:border-primary/40 transition-colors whitespace-nowrap self-start sm:self-auto"
              >
                Semua Studi Kasus →
              </Link>
            </header>

            <Suspense fallback={<CaseStudiesSkeleton />}>
              <FeaturedCaseStudiesFromDb />
            </Suspense>
          </div>
        </div>
      </section>

      {/* BAND 6 — Deep Ocean Contrast Band #2 ("Akuntabilitas Data, Prioritas Kami") */}
      <section className="py-16 md:py-24 bg-[#0c1e2b] text-white" aria-labelledby="ai-trust-heading">
        <div className="container-main space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 id="ai-trust-heading" className="font-display font-medium text-3xl md:text-5xl text-white">
                Akuntabilitas Data, Prioritas Kami
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[#c7d6e0] max-w-md">
              Dirancang agar kecerdasan buatan dan laporan masyarakat berjalan dalam pagar verifikasi manusia yang ketat.
            </p>
          </div>

          <ScrollReveal className="grid gap-6 md:grid-cols-2" staggerSelector=".band6-card">
            <div className="band6-card rounded-3xl border border-white/15 bg-[#122634] overflow-hidden flex flex-col shadow-lg">
              <div className="relative h-72 w-full overflow-hidden">
                <Image
                  src="/images/ops-command-desk.jpg"
                  alt="Pusat pemantauan analitik Google ADK dan MCP"
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#122634] via-transparent to-transparent" aria-hidden="true" />
              </div>
              <div className="p-7 pt-2 flex flex-col flex-1 justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-0.5 text-xs font-mono text-emerald-300">
                      Google ADK + 2 Zero-Trust MCP
                    </span>
                    <span className="font-mono text-xs text-[#c7d6e0]">Read-Only / HMAC-SHA256</span>
                  </div>
                  <h3 className="font-display font-semibold text-2xl text-white">
                    Asisten Analis Bencana AI
                  </h3>
                  <p className="text-sm text-[#d4e0e8] leading-relaxed">
                    Ajukan pertanyaan dalam bahasa alami tentang kejadian terkini, perbandingan tren 38
                    provinsi, status akses wilayah, dan indeks inaRISK — seluruh jawaban bersumber dari MCP terotorisasi.
                  </p>
                </div>
                <div>
                  <LinkButton variant="inverted" size="md" href="/asisten">
                    Buka Asisten AI →
                  </LinkButton>
                </div>
              </div>
            </div>

            <div className="band6-card rounded-3xl border border-white/15 bg-[#122634] overflow-hidden flex flex-col shadow-lg">
              <div className="relative h-72 w-full overflow-hidden">
                <Image
                  src="/images/verification-desk-audit.jpg"
                  alt="Audit peta dan verifikasi dokumen bukti lapangan"
                  fill
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#122634] via-transparent to-transparent" aria-hidden="true" />
              </div>
              <div className="p-7 pt-2 flex flex-col flex-1 justify-between gap-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white/10 border border-white/25 px-3 py-0.5 text-xs font-mono text-white">
                      Community Trust &amp; Safety
                    </span>
                    <span className="font-mono text-xs text-[#c7d6e0]">Moderasi Manusia</span>
                  </div>
                  <h3 className="font-display font-semibold text-2xl text-white">
                    Laporan Warga &amp; Verifikasi Bantuan
                  </h3>
                  <p className="text-sm text-[#d4e0e8] leading-relaxed">
                    Wajib login sebelum melapor atau mencatat kebutuhan atau bantuan diterima. Pemisahan peran antara
                    Pengguna Biasa, Moderator, dan Admin memastikan akuntabilitas penuh serta proteksi PII.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <LinkButton variant="inverted" size="md" href="/community">
                    Umpan Komunitas →
                  </LinkButton>
                  <Link
                    href="/login"
                    className="inline-flex items-center rounded-full border border-white/25 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10 transition-colors"
                  >
                    Masuk Akun
                  </Link>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* BAND 7 — Hazard Scope Collage & Atmospheric CTA Banner */}
      <section className="py-16 md:py-24 bg-background" aria-labelledby="hazard-scope-heading">
        <div className="container-main space-y-16">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
            <ScrollReveal className="min-w-0 lg:col-span-4 space-y-3" y={18}>
              <h2 id="hazard-scope-heading" className="font-display font-semibold text-3xl text-primary">
                Setiap Lapisan Ancaman Dipantau Terstruktur
              </h2>
              <p className="text-sm text-secondary-text leading-relaxed">
                Dari seismik bawah laut hingga akses jembatan putus di kabupaten terdampak, data
                diklasifikasikan jelas menurut sumber resmi masing-masing.
              </p>
            </ScrollReveal>

            <ScrollReveal className="min-w-0 lg:col-span-8 grid grid-cols-1 gap-4 sm:grid-cols-3" staggerSelector="article">
              {disasterContext.map((item) => (
                <article
                  key={item.title}
                  className="rounded-3xl border border-border bg-white overflow-hidden flex flex-col shadow-[0_1px_3px_rgba(11,13,15,0.04)]"
                >
                  <div className="relative h-36 w-full">
                    <Image
                      src={item.image}
                      alt={item.imageAlt}
                      fill
                      sizes="(max-width: 768px) 100vw, 25vw"
                      className="object-cover"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <Badge variant={item.variant} size="sm">
                        {item.badge}
                      </Badge>
                      <h3 className="font-display font-semibold text-base text-primary mt-2.5">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs text-secondary-text leading-relaxed">{item.description}</p>
                  </div>
                </article>
              ))}
            </ScrollReveal>
          </div>

          {/* Luminous Impact Counter Banner (Al-Ihsan Reference Inspired) */}
          <ImpactCounterBanner />
        </div>
      </section>
    </MainLayout>
  );
}
