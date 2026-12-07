import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { CommunityModerationClient } from "@/components/community/CommunityModerationClient";

export const metadata: Metadata = {
  title: "Moderasi Laporan Komunitas | ResQMap",
  description:
    "Dashboard moderasi human-in-the-loop untuk meninjau laporan warga, verifikasi klaim, banding, pelanggaran, dan metrik kualitas.",
};

export default function CommunityModerationPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Panel Staff / Trust & Safety"
        title="Dashboard Moderasi Laporan Komunitas"
        description="Tinjau laporan tertunda, antrean terbatas indikasi penggalangan dana, verifikasi per klaim, banding pelapor, penegakan proporsional, serta metrik kualitas non-popularitas."
        imageSrc="/images/verification-desk-audit.jpg"
        imageAlt="Peta dan perangkat audit moderasi laporan komunitas"
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-6xl mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-6 text-sm text-secondary-text">
                Memuat dashboard moderasi komunitas...
              </div>
            }
          >
            <CommunityModerationClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
