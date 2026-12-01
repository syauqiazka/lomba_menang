import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { LoginPageClient } from "@/components/auth/LoginPageClient";

export const metadata: Metadata = {
  title: "Masuk Akun & Portal Moderasi | Transparansi Bantuan Bencana",
  description:
    "Masuk sebagai pengguna/pelapor lapangan atau masuk ke portal moderator dan administrator.",
};

export default function LoginPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Autentikasi & Kontrol Peran"
        title="Masuk ke Bismillah Menang"
        description="Untuk mengirim laporan komunitas atau mengajukan kampanye donasi eksternal, masuk terlebih dahulu agar riwayat verifikasi dan bukti privat terlindungi."
        imageSrc="/images/hero-indonesia-map.jpg"
        imageAlt="Peta topografi Indonesia"
      />
      <div className="container-main py-10 md:py-14">
        <div className="max-w-2xl mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-6 text-sm text-secondary-text">
                Memuat halaman login...
              </div>
            }
          >
            <LoginPageClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
