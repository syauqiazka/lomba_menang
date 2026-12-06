import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { LinkButton } from "@/components/ui/Button";
import { CommunityFeedClient } from "@/components/community/CommunityFeedClient";
import { getCachedCommunityFeed } from "@/lib/cached-loaders";

export const metadata: Metadata = {
  title: "Umpan Laporan Komunitas | ResQMap",
  description:
    "Laporan lapangan warga yang telah melalui pemeriksaan keamanan otomatis dan moderasi manusia — terpisah dari statistik resmi instansi.",
};

async function CommunityFeedLoader() {
  const feed = await getCachedCommunityFeed();
  return <CommunityFeedClient initialReports={feed.items} />;
}

export default function CommunityPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        eyebrow="Community Trust & Safety"
        title="Laporan Lapangan Komunitas"
        description="Informasi kondisi lapangan, akses jalan, dan kebutuhan warga yang dimoderasi secara transparan dengan rincian verifikasi per klaim."
        imageSrc="/images/community-field-report.jpg"
        imageAlt="Koordinasi pelaporan lapangan warga dan petugas banjir"
        actions={
          <LinkButton variant="inverted" size="sm" href="/community/guidelines">
            Pedoman Komunitas →
          </LinkButton>
        }
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-6xl mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-8 text-sm text-secondary-text">
                Memuat umpan laporan komunitas...
              </div>
            }
          >
            <CommunityFeedLoader />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
