"use client";

import Image from "next/image";
import Link from "next/link";
import { ScrollReveal } from "@/components/motion/ScrollReveal";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-gradient-to-b from-[#0a2332] to-[#071924] text-white border-t border-sky-200/15 mt-auto overflow-hidden" role="contentinfo">
      <div className="container-main pt-12 md:pt-16 pb-8">
        <ScrollReveal className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12" y={18} staggerSelector=".footer-col">
          {/* Brand Column */}
          <div className="footer-col min-w-0 lg:col-span-4 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 font-display font-bold text-2xl text-white">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full overflow-hidden ring-1 ring-[#f5b731]/65 bg-[#0f3548]">
                <Image
                  src="/images/resqmap-logo.jpg"
                  alt=""
                  width={32}
                  height={32}
                  className="h-8 w-8 object-cover"
                />
              </span>
              <span>ResQMap</span>
            </Link>
            <p className="text-sky-100/75 text-xs md:text-sm leading-relaxed max-w-sm">
              Platform transparansi informasi kebencanaan Indonesia: memetakan lokasi kejadian,
              dampak wilayah, kebutuhan warga, dan bantuan terkonfirmasi diterima secara terbuka —
              tanpa penggalangan dana maupun donasi.
            </p>
          </div>

          {/* Fitur Utama */}
          <nav aria-label="Fitur utama" className="footer-col lg:col-span-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#f5b731] mb-4">
              Fitur Utama
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/75">
              <li><Link href="/" className="hover:text-white transition-colors">Beranda</Link></li>
              <li><Link href="/peta" className="hover:text-white transition-colors">Peta Kebencanaan</Link></li>
              <li><Link href="/kejadian" className="hover:text-white transition-colors">Daftar Kejadian &amp; Dampak</Link></li>
              <li><Link href="/kebutuhan" className="hover:text-white transition-colors">Kebutuhan &amp; Bantuan</Link></li>
              <li><Link href="/tren" className="hover:text-white transition-colors">Tren Bencana 38 Provinsi</Link></li>
            </ul>
          </nav>

          {/* Komunitas & Verifikasi */}
          <nav aria-label="Komunitas dan verifikasi" className="footer-col lg:col-span-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#f5b731] mb-4">
              Komunitas &amp; Verifikasi
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/75">
              <li><Link href="/community" className="hover:text-white transition-colors">Laporan Masyarakat</Link></li>
              <li><Link href="/community/guidelines" className="hover:text-white transition-colors">Pedoman Verifikasi</Link></li>
              <li><Link href="/asisten" className="hover:text-white transition-colors">Asisten Analis AI</Link></li>
              <li><Link href="/kasus" className="hover:text-white transition-colors">Studi Kasus Prioritas</Link></li>
              <li><Link href="/bantu" className="hover:text-white transition-colors">Saluran Resmi Pemerintah</Link></li>
            </ul>
          </nav>

          {/* Transparansi & Akses */}
          <nav aria-label="Transparansi dan akses" className="footer-col lg:col-span-2">
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#f5b731] mb-4">
              Transparansi
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/75">
              <li><Link href="/metodologi" className="hover:text-white transition-colors">Metodologi</Link></li>
              <li><Link href="/sumber" className="hover:text-white transition-colors">Sumber Data Resmi</Link></li>
              <li><Link href="/akun" className="hover:text-white transition-colors">Dasbor Akun</Link></li>
              <li><Link href="/login" className="hover:text-white transition-colors">Masuk / Portal Verifikator</Link></li>
            </ul>
          </nav>
        </ScrollReveal>

        {/* 3-Pill Trust Verification Bar */}
        <div className="mt-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-center gap-3 text-xs text-white/85">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80]" aria-hidden="true" />
            0% Penggalangan Dana &amp; Pembayaran
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" aria-hidden="true" />
            Data Resmi BMKG · BNPB · PVMBG
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#f5b731]" aria-hidden="true" />
            Perlindungan Privasi UU PDP 27/2022
          </span>
        </div>

        {/* Monumental Edge-to-Edge Architectural Wordmark */}
        <div className="mt-8 mb-6 overflow-hidden" aria-hidden="true">
          <p className="text-[clamp(2.25rem,8.5vw,7.5rem)] font-display font-extrabold tracking-[-0.04em] leading-none text-sky-200/[0.08] select-none text-center uppercase whitespace-nowrap">
            RESQMAP
          </p>
        </div>

        <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/55">
          <p>© {currentYear} ResQMap — Transparency of Disaster Needs and Confirmed Assistance.</p>
          <div className="flex items-center gap-4">
            <Link href="/metodologi" className="hover:text-white transition-colors">
              Standar Metodologi
            </Link>
            <span>·</span>
            <Link href="/sumber" className="hover:text-white transition-colors">
              Registri Sumber
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
