import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { LoginPageClient } from "@/components/auth/LoginPageClient";

export const metadata: Metadata = {
  title: "Masuk Akun & Portal Verifikator | ResQMap",
  description:
    "Masuk sebagai pelapor/relawan lapangan atau masuk ke portal verifikator dan administrator ResQMap.",
};

export default function LoginPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Autentikasi & Kontrol Peran"
        title="Masuk ke ResQMap"
        description="Untuk melaporkan kondisi bencana, mencatat kebutuhan maupun bantuan terkonfirmasi, atau melakukan verifikasi, masuk terlebih dahulu agar riwayat bukti privat Anda terlindungi."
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
