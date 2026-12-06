import { Suspense } from "react";
import { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { MainLayout, PageHero } from "@/components/layout";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge, StatusBadge } from "@/components/ui/Badge";
import { getAllCaseStudySummaries } from "@/lib/case-studies";

export const metadata: Metadata = {
  title: "Studi Kasus Bencana | ResQMap",
  description:
    "Daftar studi kasus bencana di Indonesia dengan data dampak resmi BNPB & Kementerian PU, status akses bantuan per kabupaten/kota, serta jejak sumber terverifikasi.",
  openGraph: {
    title: "Studi Kasus Bencana | ResQMap",
    description: "Kumpulan studi kasus bencana di Indonesia dengan data terverifikasi.",
    type: "website",
    locale: "id_ID",
  },
};

const statusConfig = {
  active: { variant: "safe" as const, label: "Aktif" },
  historical: { variant: "neutral" as const, label: "Historis" },
};

const eventTypeConfig = {
  geological: { badge: "warning" as const, label: "Geologis" },
  environmental: { badge: "safe" as const, label: "Hidrometeorologis" },
};

async function CaseStudiesListFromDb() {
  await connection();
  const caseStudies = await getAllCaseStudySummaries();

  return (
    <div className="grid gap-8 md:grid-cols-2">
      {caseStudies.map((caseStudy) => {
        const coverSrc = caseStudy.slug.includes("ntt")
          ? "/images/case-ntt-volcano.jpg"
          : "/images/case-aceh-hydro.jpg";
        return (
          <Card key={caseStudy.slug} padding="none" className="h-full flex flex-col overflow-hidden hover:border-primary/40 transition-colors">
            <div className="relative h-52 w-full bg-[#1a2e36]">
              <Image
                src={coverSrc}
                alt={`Wilayah studi kasus ${caseStudy.region}`}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-cover object-center"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a141c]/85 via-[#0a141c]/25 to-transparent" aria-hidden="true" />
              <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2 text-xs">
                <Badge variant={eventTypeConfig[caseStudy.eventType].badge} size="sm">
                  {eventTypeConfig[caseStudy.eventType].label}
                </Badge>
                <Badge variant={statusConfig[caseStudy.status].variant} size="sm">
                  {caseStudy.statusLabel}
                </Badge>
              </div>
              <time
                dateTime={caseStudy.isoDate}
                className="absolute top-4 right-4 rounded-full bg-black/55 backdrop-blur-md px-3 py-1 text-white font-mono text-xs"
              >
                {caseStudy.dateLabel}
              </time>
            </div>
            <CardContent className="p-6 flex flex-col flex-1">
              <h2 className="font-display font-semibold text-2xl text-primary mb-2">{caseStudy.title}</h2>
              <p className="text-secondary-text text-sm mb-4 flex-1 leading-relaxed">{caseStudy.description}</p>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {caseStudy.statusBadges.map((st) => (
                  <StatusBadge key={st} status={st} />
                ))}
              </div>

              <div className="grid grid-cols-3 divide-x divide-border-inner text-center mb-5 p-4 bg-secondary-background rounded-2xl">
                {caseStudy.quickStats.map((stat) => (
                  <div key={stat.label} className="px-1">
                    <div className="font-display font-bold tabular-nums text-xl sm:text-2xl text-primary">{stat.value}</div>
                    <div className="text-secondary-text text-xs mt-1">{stat.label}</div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-inner mt-auto">
                <Link
                  href={caseStudy.href}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  Baca Studi Kasus
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </Link>
                <Link
                  href={`/peta?prov=${encodeURIComponent(caseStudy.provinceCode)}`}
                  className="text-xs font-medium text-secondary-text hover:text-primary underline"
                >
                  Lihat di Peta ({caseStudy.region}) →
                </Link>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function CaseListSkeleton() {
  return (
    <div className="grid gap-6 md:grid-cols-2" role="status" aria-label="Memuat studi kasus">
      {[0, 1].map((i) => (
        <div key={i} className="h-80 rounded-lg border border-border bg-secondary-background/60 animate-pulse" />
      ))}
    </div>
  );
}

export default function CaseListingPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        eyebrow="Dossier Dampak Resmi BNPB & PU"
        title="Studi Kasus Bencana"
        description="Analisis mendalam kejadian bencana prioritas di Indonesia berbasis rekaman resmi BNPB Geoportal dan SITABA Kementerian PU — melacak dampak per kabupaten/kota dan status akses bantuan."
        imageSrc="/images/case-aceh-hydro.jpg"
        imageAlt="Peta topografi Sumatera bagian utara dan Aceh"
      />
      <section className="py-12 md:py-16 bg-background" aria-label="Daftar studi kasus bencana">
        <div className="container-main">
          <Suspense fallback={<CaseListSkeleton />}>
            <CaseStudiesListFromDb />
          </Suspense>

          <div className="mt-12 p-6 bg-secondary-background rounded-lg border border-border">
            <h2 className="font-display font-semibold text-lg text-primary mb-4">Kategori Status Studi Kasus</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              <div className="flex items-start gap-3">
                <Badge variant="safe" size="sm" className="flex-shrink-0 mt-0.5">Aktif</Badge>
                <div>
                  <p className="font-medium text-primary">Pemantauan berjalan</p>
                  <p className="text-secondary-text text-xs mt-0.5">Pemulihan, hunian, atau akses infrastruktur masih dalam pembaruan berkala.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Badge variant="neutral" size="sm" className="flex-shrink-0 mt-0.5">Historis</Badge>
                <div>
                  <p className="font-medium text-primary">Konsolidasi selesai</p>
                  <p className="text-secondary-text text-xs mt-0.5">Fase tanggap darurat utama selesai; data dampak relatif stabil.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Badge variant="default" size="sm" className="flex-shrink-0 mt-0.5">Arsip</Badge>
                <div>
                  <p className="font-medium text-primary">Arsip rujukan</p>
                  <p className="text-secondary-text text-xs mt-0.5">Disimpan sebagai jejak audit historis tanpa pembaruan lapangan baru.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Badge variant="warning" size="sm" className="flex-shrink-0 mt-0.5">Belum Terverifikasi</Badge>
                <div>
                  <p className="font-medium text-primary">Perlu validasi lanjut</p>
                  <p className="text-secondary-text text-xs mt-0.5">Laporan awal ada namun menunggu konfirmasi silang multi-sumber.</p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 text-center">
            <p className="text-secondary-text text-sm">
              Setiap angka pada studi kasus di atas ditautkan langsung ke catatan resmi di database. Lihat{" "}
              <Link href="/metodologi" className="underline hover:text-primary">Metodologi</Link> dan{" "}
              <Link href="/sumber" className="underline hover:text-primary">Sumber Data</Link> untuk rincian lengkap.
            </p>
          </div>
        </div>
      </section>
    </MainLayout>
  );
}
