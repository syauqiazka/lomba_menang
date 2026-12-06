import { Suspense } from "react";
import type { Metadata } from "next";
import { MainLayout, PageHero } from "@/components/layout";
import { AidTransparencyClient } from "@/components/aid/AidTransparencyClient";
import { getCachedAidOverview } from "@/lib/cached-loaders";

export const metadata: Metadata = {
  title: "Kebutuhan Masyarakat & Bantuan Terkonfirmasi | ResQMap",
  description:
    "Pantau rekonsiliasi kebutuhan warga terdampak vs bantuan yang benar-benar terkonfirmasi diterima berdasarkan verifikasi bukti lapangan.",
};

async function AidOverviewLoader() {
  const { events, summary } = await getCachedAidOverview();
  return <AidTransparencyClient initialEvents={events} initialSummary={summary} />;
}

export default function KebutuhanPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="ResQMap · Core Aid Reconciliation"
        title="Kebutuhan & Bantuan Terkonfirmasi"
        description="Hanya bantuan berstatus Terkonfirmasi Diterima dan Terverifikasi yang mengurangi total sisa kebutuhan. Janji bantuan dicatat terpisah."
        imageSrc="/images/aid-logistics-relief.jpg"
        imageAlt="Distribusi logistik bantuan bencana resmi di lapangan"
      />
      <div className="container-main py-8 md:py-12">
        <Suspense
          fallback={
            <div className="space-y-4">
              <div className="h-32 rounded-2xl border border-border bg-white animate-pulse" />
              <div className="h-64 rounded-2xl border border-border bg-white animate-pulse" />
            </div>
          }
        >
          <AidOverviewLoader />
        </Suspense>
      </div>
    </MainLayout>
  );
}
