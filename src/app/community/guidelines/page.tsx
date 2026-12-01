import type { Metadata } from "next";
import Link from "next/link";
import { MainLayout, PageHero } from "@/components/layout";

export const metadata: Metadata = {
  title: "Pedoman Komunitas & Keamanan Laporan | Transparansi Bantuan Bencana",
  description:
    "Aturan pelaporan lapangan terstruktur, larangan penggalangan dana pribadi, perlindungan privasi korban (UU PDP No. 27/2022), dan alur verifikasi manusia.",
};

export default function CommunityGuidelinesPage() {
  return (
    <MainLayout hasHero>
      <PageHero
        compact
        eyebrow="Community Trust & Safety"
        title="Pedoman & Standar Keamanan Komunitas"
        description="Bismillah Menang bukan media sosial umum dan bukan tempat penggalangan dana pribadi. Modul Komunitas memungkinkan warga menyampaikan laporan lapangan yang bertanggung jawab, dimoderasi manusia, serta melindungi privasi korban."
        imageSrc="/images/detail-glass-contours.jpg"
        imageAlt="Lapisan kontur verifikasi standar komunitas"
      />
      <div className="container-main py-8 md:py-12">
        <div className="max-w-4xl mx-auto space-y-8">

          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-white p-5 space-y-2">
              <h2 className="font-display text-lg font-semibold text-primary">
                1. Kategori Laporan Terstruktur (Non-Donasi)
              </h2>
              <ul className="list-disc pl-5 text-sm text-secondary-text space-y-1">
                <li>Kondisi bencana terkini di lapangan</li>
                <li>Kerusakan infrastruktur</li>
                <li>Kondisi jalan dan akses publik</li>
                <li>Informasi evakuasi dan posko pengungsian</li>
                <li>Kebutuhan warga terdampak</li>
                <li>Kondisi fasilitas umum (puskesmas, sekolah, air bersih)</li>
                <li>Pembaruan lapangan terverifikasi</li>
              </ul>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50/50 p-5 space-y-2">
              <h2 className="font-display text-lg font-semibold text-red-900">
                2. Larangan Mutlak Penggalangan Dana Pribadi
              </h2>
              <p className="text-sm text-red-950/90 leading-relaxed">
                Laporan komunitas dilarang memuat nomor rekening pribadi, QRIS pribadi, dompet digital
                (OVO/GoPay/DANA/ShopeePay/LinkAja), tautan donasi tak berizin, ajakan transfer uang, atau
                penjualan barang berkedok kemanusiaan. Pelanggaran langsung dialihkan ke antrean terbatas.
              </p>
              <p className="text-xs text-red-900 pt-1">
                Untuk menyalurkan bantuan secara aman, gunakan{" "}
                <Link href="/bantu" className="underline font-medium">
                  Saluran Resmi
                </Link>{" "}
                atau{" "}
                <Link href="/bantuan/donasi" className="underline font-medium">
                  Direktori Donasi Eksternal Terverifikasi
                </Link>
                .
              </p>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-white p-5 space-y-2">
              <h2 className="font-display text-lg font-semibold text-primary">
                3. Perlindungan Privasi Korban (UU PDP No. 27/2022)
              </h2>
              <p className="text-sm text-secondary-text leading-relaxed">
                Jangan pernah mencantumkan koordinat rumah presisi, alamat lengkap pribadi, nomor telepon
                pribadi, dokumen KTP/NIK, pelat kendaraan, atau foto wajah korban maupun anak-anak secara
                teridentifikasi. Lokasi publik dibatasi paling rinci hingga tingkat desa/kelurahan atau wilayah umum.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-white p-5 space-y-2">
              <h2 className="font-display text-lg font-semibold text-primary">
                4. Akuntabilitas Manusia &amp; Hak Banding
              </h2>
              <p className="text-sm text-secondary-text leading-relaxed">
                Pemeriksaan otomatis hanya bersifat membantu penyaringan awal. Tidak ada laporan yang
                terbit otomatis ke publik, dan tidak ada akun yang diblokir permanen hanya dari skor
                otomatis. Pelapor dapat mengajukan banding apabila keputusannya dirasa keliru.
              </p>
            </div>
          </section>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/community/create"
              className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white"
            >
              Buat Laporan Terstruktur →
            </Link>
            <Link
              href="/community"
              className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-5 py-2.5 text-sm font-medium text-primary"
            >
              Lihat Umpan Komunitas
            </Link>
          </div>
        </div>
      </div>
    </MainLayout>
  );
}
