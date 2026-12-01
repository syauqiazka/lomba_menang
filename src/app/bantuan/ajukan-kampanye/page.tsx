import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { ProcessSteps } from "@/components/ui/ProcessSteps";
import { CampaignApplicationClient } from "@/components/donations/CampaignApplicationClient";

export const metadata: Metadata = {
  title: "Ajukan Kampanye Bantuan Eksternal | Transparansi Bantuan Bencana",
  description:
    "Alur pengajuan verifikasi kampanye kemanusiaan eksternal untuk organisasi resmi, kelompok komunitas, dan individu terverifikasi.",
};

const CAMPAIGN_STEPS = [
  {
    number: "01",
    title: "Masuk & Isi Profil Pengajuan",
    description:
      "Login dengan akun pemohon lalu tentukan kategori: Organisasi Resmi, Kelompok Komunitas, atau Individu.",
  },
  {
    number: "02",
    title: "Unggah Bukti Secara Privat",
    description:
      "Lampirkan identitas penanggung jawab, surat persetujuan penerima manfaat, dan dokumen izin PUB ke brankas non-publik.",
  },
  {
    number: "03",
    title: "Tinjauan Trust & Safety",
    description:
      "Moderator memverifikasi legalitas, konteks bencana, dan keamanan domain platform eksternal tujuan.",
  },
  {
    number: "04",
    title: "Tayang di Direktori Publik",
    description:
      "Hanya kampanye lolos audit yang tampil dengan label pemeriksaan lengkap dan tautan donasi eksternal aktif.",
  },
];

export default function AjukanKampanyePage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Community Trust & Safety"
        title="Ajukan Verifikasi Kampanye Eksternal"
        description="Platform menerima pengajuan dari organisasi resmi, kelompok komunitas, dan individu dengan verifikasi berlapis serta kepatuhan hukum Pengumpulan Uang atau Barang (PUB)."
        imageSrc="/images/editorial-topo-glass.jpg"
        imageAlt="Latar pengajuan verifikasi kampanye eksternal"
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-5xl mx-auto space-y-10">
          <ProcessSteps
            variant="timeline"
            eyebrow="Alur Verifikasi 4 Tahap"
            heading="Bagaimana Pengajuan Kampanye Ditinjau"
            steps={CAMPAIGN_STEPS}
          />

          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-6 text-sm text-secondary-text">
                Memuat formulir pengajuan kampanye...
              </div>
            }
          >
            <CampaignApplicationClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
