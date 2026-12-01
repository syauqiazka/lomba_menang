import type { Metadata } from "next";
import { Suspense } from "react";
import { MainLayout, PageHero } from "@/components/layout";
import { LinkButton } from "@/components/ui/Button";
import { ProcessSteps } from "@/components/ui/ProcessSteps";
import { FaqAccordion } from "@/components/ui/FaqAccordion";
import { ImpactCounterBanner } from "@/components/ui/ImpactCounterBanner";
import { DonationDirectoryClient } from "@/components/donations/DonationDirectoryClient";

export const metadata: Metadata = {
  title: "Direktori Kampanye Donasi Eksternal | Transparansi Bantuan Bencana",
  description:
    "Direktori kampanye kemanusiaan terverifikasi dengan tautan menuju platform donasi eksternal resmi dan pelaporan masyarakat.",
};

const SAFE_DONATION_STEPS = [
  {
    number: "01",
    title: "Pilih Kampanye Terverifikasi",
    description:
      "Bandingkan kategori pemohon (Organisasi Resmi, Komunitas, atau Individu) dan tinjau pemeriksaan yang telah diselesaikan moderator.",
  },
  {
    number: "02",
    title: "Periksa Platform Eksternal",
    description:
      "Klik tombol donasi untuk melihat konfirmasi tujuan eksternal. Seluruh tautan publik dibatasi ke platform berstatus APPROVED.",
  },
  {
    number: "03",
    title: "Salurkan Langsung di Luar Platform",
    description:
      "Pembayaran dan kuitansi terjadi sepenuhnya pada penyelenggara resmi eksternal — 0% melalui rekening Bismillah Menang.",
  },
];

const DONATION_FAQS = [
  {
    question: "Mengapa Bismillah Menang tidak memproses pembayaran atau QRIS secara langsung?",
    answer:
      "Bismillah Menang berposisi sebagai platform transparansi bencana dan direktori akuntabel, bukan pengumpul dana, rekening penampung, atau pemroses pembayaran. Pemisahan ini menjaga netralitas data serta memastikan dana masyarakat masuk langsung ke platform atau lembaga resmi yang diawasi izin PUB.",
  },
  {
    question: "Siapa saja yang boleh mengajukan pencantuman kampanye eksternal?",
    answer:
      "Organisasi kemanusiaan resmi, kelompok masyarakat/relawan lokal, dan individu dapat mengajukan pencantuman, dengan tingkat verifikasi berjenjang — pemohon komunitas dan individu wajib melampirkan bukti otorisasi penerima manfaat dan identitas secara privat.",
  },
  {
    question: "Apakah semua dokumen identitas individu yang mengunggah bukti akan ditampilkan ke publik?",
    answer:
      "Tidak. Dokumen KTP, surat izin, atau bukti pendukung disimpan di ruang penyimpanan privat non-publik dan hanya dapat diakses oleh pemilik pengajuan serta moderator/admin terotorisasi.",
  },
  {
    question: "Bagaimana jika masyarakat menemukan indikasi penipuan pada salah satu kampanye?",
    answer:
      "Setiap kartu kampanye menyediakan tombol 'Laporkan' yang langsung masuk ke antrean Trust & Safety. Moderator dapat menangguhkan kampanye dan menonaktifkan tautan eksternalnya secara instan.",
  },
];

export default function DonasiDirectoryPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        eyebrow="0% Pemrosesan Dana Internal"
        title="Direktori Donasi Eksternal Terverifikasi"
        description="Temukan kampanye kemanusiaan yang telah melewati verifikasi identitas, kelayakan hukum, dan keamanan tautan. Seluruh pembayaran donasi diproses di luar platform Bismillah Menang."
        imageSrc="/images/editorial-topo-glass.jpg"
        imageAlt="Latar kaca topografi kurasi kampanye eksternal"
        actions={
          <LinkButton variant="inverted" size="md" href="/bantuan/ajukan-kampanye">
            Ajukan Verifikasi Kampanye →
          </LinkButton>
        }
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-6xl mx-auto space-y-12">
          <Suspense
            fallback={
              <div className="rounded-2xl border border-border bg-white p-8 text-sm text-secondary-text">
                Memuat direktori donasi eksternal...
              </div>
            }
          >
            <DonationDirectoryClient />
          </Suspense>

          <ProcessSteps
            variant="cards"
            eyebrow="Panduan Berkontribusi"
            heading="Cara Berdonasi Aman di Luar Platform"
            steps={SAFE_DONATION_STEPS}
          />

          <FaqAccordion
            eyebrow="Pertanyaan Umum"
            heading="Pertanyaan Seputar Ekosistem Donasi Eksternal"
            subtitle="Transparansi mengenai peran platform, privasi dokumen verifikasi, dan pelaporan publik."
            items={DONATION_FAQS}
          />

          <ImpactCounterBanner
            eyebrow="Pemisahan Pemrosesan Dana"
            heading="Dukung Pemulihan Warga Melalui Kanal Terverifikasi"
            subtitle="Semua pembayaran donasi dan penyaluran logistik dikelola langsung oleh platform eksternal atau organisasi resmi yang disetujui."
            primaryHref="/bantuan/ajukan-kampanye"
            primaryLabel="Ajukan Verifikasi Kampanye →"
            secondaryHref="/bantu"
            secondaryLabel="Saluran Resmi & Nomor Darurat"
          />
        </div>
      </div>
    </MainLayout>
  );
}
