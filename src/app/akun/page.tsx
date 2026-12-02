import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { UserDashboardClient } from "@/components/auth/UserDashboardClient";

export const metadata: Metadata = {
  title: "Dasbor Akun Pelapor | ResQMap",
  description:
    "Pantau status verifikasi laporan komunitas, catatan kebutuhan, dan bantuan terkonfirmasi Anda di ResQMap.",
};

export default function AkunPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Area Akun Terautentikasi"
        title="Dasbor Pelapor & Status Verifikasi"
        description="Pantau seluruh status verifikasi laporan lapangan, kebutuhan masyarakat, dan penyaluran bantuan terkonfirmasi milik akun Anda."
        imageSrc="/images/verification-desk-audit.jpg"
        imageAlt="Peta dan perangkat verifikasi dasbor akun"
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-5xl mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-6 text-sm text-secondary-text">
                Memuat dasbor akun...
              </div>
            }
          >
            <UserDashboardClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
