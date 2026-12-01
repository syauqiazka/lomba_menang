import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { LinkButton } from "@/components/ui/Button";
import { CommunityFeedClient } from "@/components/community/CommunityFeedClient";

export const metadata: Metadata = {
  title: "Umpan Laporan Komunitas | Transparansi Bantuan Bencana",
  description:
    "Laporan lapangan warga yang telah melalui pemeriksaan keamanan otomatis dan moderasi manusia — terpisah dari statistik resmi instansi.",
};

export default function CommunityPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        eyebrow="Community Trust & Safety"
        title="Laporan Lapangan Komunitas"
        description="Informasi kondisi lapangan, akses jalan, dan kebutuhan warga yang dimoderasi secara transparan dengan rincian verifikasi per klaim."
        imageSrc="/images/case-ntt-volcano.jpg"
        imageAlt="Topografi wilayah Indonesia bagian timur"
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
            <CommunityFeedClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
