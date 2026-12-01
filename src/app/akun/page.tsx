import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { UserDashboardClient } from "@/components/auth/UserDashboardClient";

export const metadata: Metadata = {
  title: "Dasbor Akun Pengguna | Transparansi Bantuan Bencana",
  description:
    "Pantau status laporan komunitas dan pengajuan kampanye donasi eksternal Anda secara privat.",
};

export default function AkunPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Area Akun Terautentikasi"
        title="Dasbor Pengguna & Status Pengajuan"
        description="Pantau seluruh status verifikasi laporan lapangan dan pengajuan kampanye donasi eksternal milik akun Anda secara privat."
        imageSrc="/images/detail-glass-contours.jpg"
        imageAlt="Latar kaca topografi dasbor akun"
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
