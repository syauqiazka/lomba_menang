import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { ModerationDashboardClient } from "@/components/donations/ModerationDashboardClient";

export const metadata: Metadata = {
  title: "Dashboard Moderasi Trust & Safety | Transparansi Bantuan Bencana",
  description:
    "Antrean verifikasi kampanye eksternal, persetujuan platform, penanganan laporan masyarakat, dan jejak audit tidak dapat diubah.",
};

export default function ModerationPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Panel Staff · Governance & Trust Safety"
        title="Dashboard Moderasi Ekosistem Donasi Eksternal"
        description="Tinjau pengajuan organisasi, komunitas, dan individu, kelola persetujuan platform eksternal, proses laporan keluhan, dan pantau log sinkronisasi API secara transparan."
        imageSrc="/images/detail-glass-contours.jpg"
        imageAlt="Latar dashboard moderasi donasi eksternal"
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-6xl mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-6 text-sm text-secondary-text">
                Memuat dashboard moderasi...
              </div>
            }
          >
            <ModerationDashboardClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
