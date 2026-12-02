import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { MainLayout, PageHero } from "@/components/layout";
import { CommunityReportDetailClient } from "@/components/community/CommunityReportDetailClient";

export const metadata: Metadata = {
  title: "Detail Laporan Komunitas | Transparansi Bantuan Bencana",
  description:
    "Rincian klaim terverifikasi, bukti publik, linimasa moderasi, dan mekanisme pelaporan atau banding.",
};

export default async function CommunityReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Verifikasi Klaim Komunitas"
        title="Detail Laporan Komunitas"
        description="Rincian klaim terverifikasi, bukti publik, linimasa moderasi manusia, serta mekanisme pelaporan atau banding."
        imageSrc="/images/community-field-report.jpg"
        imageAlt="Dokumentasi peninjauan lapangan komunitas"
        actions={
          <Link
            href="/community"
            className="inline-flex items-center rounded-full border border-white/25 bg-white/10 backdrop-blur-md px-4 py-2 text-xs font-medium text-white hover:bg-white/20"
          >
            ← Kembali ke Umpan Komunitas
          </Link>
        }
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-4xl mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-8 text-sm text-secondary-text">
                Memuat detail laporan...
              </div>
            }
          >
            <CommunityReportDetailClient reportId={id} />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
