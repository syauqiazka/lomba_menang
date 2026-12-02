"use client";

import Link from "next/link";
import { ScrollReveal } from "@/components/motion/ScrollReveal";

export function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-gradient-to-b from-[#0a2332] to-[#071924] text-white border-t border-sky-200/15 mt-auto overflow-hidden" role="contentinfo">
      <div className="container-main pt-12 md:pt-16 pb-8">
        <ScrollReveal className="grid gap-10 sm:grid-cols-2 lg:grid-cols-12" y={18} staggerSelector=".footer-col">
          {/* Brand Column */}
          <div className="footer-col lg:col-span-4 space-y-4">
            <Link href="/" className="inline-flex items-center gap-2.5 font-display font-bold text-2xl text-white">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#f5b731] text-[#092230]">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                  />
                </svg>
              </span>
              <span>Transparansi Bencana</span>
            </Link>
            <p className="text-sky-100/75 text-xs md:text-sm leading-relaxed max-w-sm">
              Platform transparansi informasi bencana, telemetri BMKG &amp; BNPB, serta kurasi
              kampanye kemanusiaan eksternal Indonesia — tanpa pengumpulan donasi internal.
            </p>
          </div>

          {/* Fitur Utama */}
          <nav aria-label="Fitur utama" className="footer-col lg:col-span-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#f5b731] mb-4">
              Fitur Utama
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/75">
              <li><Link href="/" className="hover:text-white transition-colors">Beranda</Link></li>
              <li><Link href="/peta" className="hover:text-white transition-colors">Peta Nasional Live</Link></li>
              <li><Link href="/tren" className="hover:text-white transition-colors">Tren Bencana 38 Provinsi</Link></li>
              <li><Link href="/asisten" className="hover:text-white transition-colors">Asisten Analis AI</Link></li>
              <li><Link href="/kasus" className="hover:text-white transition-colors">Studi Kasus Prioritas</Link></li>
            </ul>
          </nav>

          {/* Komunitas & Bantuan */}
          <nav aria-label="Komunitas dan bantuan" className="footer-col lg:col-span-3">
            <h4 className="font-mono text-xs uppercase tracking-widest text-[#f5b731] mb-4">
              Komunitas &amp; Bantuan
            </h4>
            <ul className="space-y-2.5 text-sm text-sky-100/75">
              <li><Link href="/community" className="hover:text-white transition-colors">Komunitas Terverifikasi</Link></li>
              <li><Link href="/community/guidelines" className="hover:text-white transition-colors">Pedoman Komunitas</Link></li>
              <li><Link href="/bantuan/donasi" className="hover:text-white transition-colors">Direktori Donasi Eksternal</Link></li>
              <li><Link href="/bantuan/ajukan-kampanye" className="hover:text-white transition-colors">Ajukan Kampanye</Link></li>
              <li><Link href="/bantu" className="hover:text-white transition-colors">Saluran Bantuan Resmi</Link></li>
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
              <li><Link href="/login" className="hover:text-white transition-colors">Masuk / Portal Staff</Link></li>
            </ul>
          </nav>
        </ScrollReveal>

        {/* 3-Pill Trust Verification Bar */}
        <div className="mt-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-center gap-3 text-xs text-white/85">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80]" aria-hidden="true" />
            0% Penampungan Dana Internal
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#38bdf8]" aria-hidden="true" />
            Data Resmi BMKG · BNPB · PU
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-4 py-1.5 font-mono text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#f5b731]" aria-hidden="true" />
            Perlindungan Privasi UU PDP 27/2022
          </span>
        </div>

        {/* Monumental Edge-to-Edge Architectural Wordmark */}
        <div className="mt-8 mb-6 overflow-hidden" aria-hidden="true">
          <p className="text-[clamp(2.25rem,8.5vw,7.5rem)] font-display font-extrabold tracking-[-0.04em] leading-none text-sky-200/[0.08] select-none text-center uppercase whitespace-nowrap">
            BISMILLAH MENANG
          </p>
        </div>

        <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/55">
          <p>© {currentYear} Bismillah Menang — Transparansi Bantuan Bencana Indonesia.</p>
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
