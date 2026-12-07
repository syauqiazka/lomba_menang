import { Suspense } from "react";
import type { Metadata } from "next";
import { MainLayout, PageHero } from "@/components/layout";
import { AidVerificationClient } from "@/components/aid/AidVerificationClient";

export const metadata: Metadata = {
  title: "Panel Verifikasi Kebutuhan & Bantuan | ResQMap",
  description:
    "Antrean verifikasi petugas berwenang untuk memeriksa bukti kebutuhan masyarakat dan bantuan terkonfirmasi diterima.",
};

export default function VerifikasiPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="ResQMap / Verification & Audit"
        title="Panel Verifikasi Kebutuhan & Bantuan"
        description="Periksa dokumen bukti lapangan, konfirmasi keabsahan penerimaan bantuan, dan catat riwayat audit sebelum data dihitung dalam rekonsiliasi publik."
        imageSrc="/images/verification-desk-audit.jpg"
        imageAlt="Peta dan kompas audit verifikasi bantuan ResQMap"
      />
      <div className="container-main py-8 md:py-12">
        <Suspense
          fallback={<div className="h-64 rounded-2xl border border-border bg-white animate-pulse" />}
        >
          <AidVerificationClient />
        </Suspense>
      </div>
    </MainLayout>
  );
}
