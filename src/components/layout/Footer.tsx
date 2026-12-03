"use client";

import Image from "next/image";
import { RippleLink } from "@/components/transition/RippleLink";
import { ScrollReveal } from "@/components/motion/ScrollReveal";

export function Footer() {
  const currentYear = 2026;

  return (
    <footer className="bg-gradient-to-b from-[#0a2332] to-[#071924] text-white border-t border-sky-200/15 mt-auto overflow-hidden" role="contentinfo">
      <div className="container-main pt-12 md:pt-16 pb-8">
        <ScrollReveal className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12" y={18} staggerSelector=".footer-col">
          {/* Brand Column */}
          <div className="footer-col min-w-0 lg:col-span-4 space-y-4">
            <RippleLink href="/" className="inline-flex items-center gap-2.5 font-display font-bold text-2xl text-white">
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
            </RippleLink>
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
              <li><RippleLink href="/" className="hover:text-white transition-colors">Beranda</RippleLink></li>
              <li><RippleLink href="/peta" className="hover:text-white transition-colors">Peta Kebencanaan</RippleLink></li>
              <li><RippleLink href="/kejadian" className="hover:text-white transition-colors">Daftar Kejadian &amp; Dampak</RippleLink></li>
              <li><RippleLink href="/kebutuhan" className="hover:text-white transition-colors">Kebutuhan &amp; Bantuan</RippleLink></li>
              <li><RippleLink href="/tren" className="hover:text-white transition-colors">Tren Bencana 38 Provinsi</RippleLink></li>
            </ul>
          </nav>

          {/* Komunitas & Verifikasi */}
          <nav aria-label="Komunitas dan verifikasi" className="footer-col lg:col-span-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#f5b731] mb-4">
              Komunitas &amp; Verifikasi
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/75">
              <li><RippleLink href="/community" className="hover:text-white transition-colors">Laporan Masyarakat</RippleLink></li>
              <li><RippleLink href="/community/guidelines" className="hover:text-white transition-colors">Pedoman Verifikasi</RippleLink></li>
              <li><RippleLink href="/asisten" className="hover:text-white transition-colors">Asisten Analis AI</RippleLink></li>
              <li><RippleLink href="/kasus" className="hover:text-white transition-colors">Studi Kasus Prioritas</RippleLink></li>
              <li><RippleLink href="/bantu" className="hover:text-white transition-colors">Saluran Resmi Pemerintah</RippleLink></li>
            </ul>
          </nav>

          {/* Transparansi & Akses */}
          <nav aria-label="Transparansi dan akses" className="footer-col lg:col-span-2">
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#f5b731] mb-4">
              Transparansi
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/75">
              <li><RippleLink href="/metodologi" className="hover:text-white transition-colors">Metodologi</RippleLink></li>
              <li><RippleLink href="/sumber" className="hover:text-white transition-colors">Sumber Data Resmi</RippleLink></li>
              <li><RippleLink href="/akun" className="hover:text-white transition-colors">Dasbor Akun</RippleLink></li>
              <li><RippleLink href="/login" className="hover:text-white transition-colors">Masuk / Portal Verifikator</RippleLink></li>
            </ul>
          </nav>
        </ScrollReveal>

        {/* 3-Pill Trust Verification Bar */}
        <div className="mt-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-center gap-3 text-xs text-white/85">
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            0% Penggalangan Dana &amp; Pembayaran
          </span>
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            Data Resmi BMKG · BNPB · PVMBG
          </span>
          <span className="inline-flex items-center rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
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
            <RippleLink href="/metodologi" className="hover:text-white transition-colors">
              Standar Metodologi
            </RippleLink>
            <span>·</span>
            <RippleLink href="/sumber" className="hover:text-white transition-colors">
              Registri Sumber
            </RippleLink>
          </div>
        </div>
      </div>
    </footer>
  );
}
