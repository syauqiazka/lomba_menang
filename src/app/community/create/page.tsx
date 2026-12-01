import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { ProcessSteps } from "@/components/ui/ProcessSteps";
import { CommunityCreateClient } from "@/components/community/CommunityCreateClient";

export const metadata: Metadata = {
  title: "Kirim Laporan Komunitas | Transparansi Bantuan Bencana",
  description:
    "Kirim laporan kondisi bencana, akses jalan, dan kebutuhan warga secara terstruktur dengan perlindungan privasi dan moderasi manusia.",
};

const REPORT_STEPS = [
  {
    number: "01",
    title: "Autentikasi Akun Pelapor",
    description:
      "Masuk terlebih dahulu untuk menjaga rekam jejak akuntabel sekaligus menjaga privasi identitas pelapor dari umpan publik.",
  },
  {
    number: "02",
    title: "Isi Laporan Non-Donasi",
    description:
      "Pilih kategori laporan lapangan dengan presisi lokasi maksimal setingkat desa/kelurahan tanpa data pribadi korban.",
  },
  {
    number: "03",
    title: "Penyaringan Keamanan Otomatis",
    description:
      "Sistem memeriksa indikasi PII sensitif dan menyaring ajakan penggalangan dana pribadi (rekening/QRIS/e-wallet).",
  },
  {
    number: "04",
    title: "Verifikasi Moderator Manusia",
    description:
      "Moderator meninjau bukti privat dan menetapkan status klaim sebelum laporan tampil di umpan komunitas.",
  },
];

export default function CommunityCreatePage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Community Trust & Safety"
        title="Kirim Laporan Lapangan Komunitas"
        description="Setiap laporan melewati pemeriksaan keamanan otomatis, perlindungan privasi UU PDP, dan tinjauan moderator manusia sebelum tampil di umpan publik."
        imageSrc="/images/case-ntt-volcano.jpg"
        imageAlt="Topografi wilayah pelaporan komunitas"
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-5xl mx-auto space-y-10">
          <ProcessSteps
            variant="timeline"
            eyebrow="Alur Moderasi 4 Tahap"
            heading="Bagaimana Laporan Warga Diverifikasi"
            steps={REPORT_STEPS}
          />

          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-6 text-sm text-secondary-text">
                Memuat formulir laporan komunitas...
              </div>
            }
          >
            <CommunityCreateClient />
          </Suspense>
        </div>
      </div>
    </MainLayout>
  );
}
