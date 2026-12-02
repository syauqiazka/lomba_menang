"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { AnimatedCounter } from "@/components/motion/AnimatedCounter";
import { ScrollReveal } from "@/components/motion/ScrollReveal";

interface ImpactCounterBannerProps {
  eyebrow?: string;
  heading?: string;
  subtitle?: string;
  metricValue?: string;
  metricCaption?: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export function ImpactCounterBanner({
  eyebrow = "Transparansi Kebencanaan & Bantuan",
  heading = "Informasi Akurat Membantu Respon Lebih Cepat",
  subtitle = "ResQMap menghubungkan telemetri resmi BMKG, BNPB, dan Kementerian PU dengan pelacakan kebutuhan warga serta bantuan terkonfirmasi diterima — 0% penggalangan dana.",
  metricValue = "514 Kab/Kota",
  metricCaption = "38 Provinsi Terpetakan · Audit Bukti Publik · 0% Donasi",
  primaryHref = "/kebutuhan",
  primaryLabel = "Kebutuhan & Bantuan →",
  secondaryHref = "/kejadian",
  secondaryLabel = "Lihat Daftar Kejadian",
}: ImpactCounterBannerProps) {
  const bannerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const banner = bannerRef.current;
    if (!banner) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const medallions = banner.querySelectorAll(".medallion-float");
    if (medallions.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.to(medallions, {
        y: (idx: number) => (idx % 2 === 0 ? -9 : 9),
        rotation: (idx: number) => (idx % 2 === 0 ? 1.8 : -1.8),
        duration: 3.1,
        stagger: 0.35,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }, bannerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={bannerRef}
      className="relative rounded-[28px] overflow-hidden border border-sky-200/20 bg-[#081d29] text-white px-6 py-14 sm:px-12 sm:py-20 text-center shadow-2xl"
    >
      <Image
        src="/images/hero-indonesia-map.jpg"
        alt=""
        fill
        sizes="100vw"
        className="object-cover object-center opacity-25"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#081d29]/90 via-[#0f3548]/80 to-[#145166]/75"
        aria-hidden="true"
      />

      {/* 4 Floating Circular Documentary Photo Medallions */}
      <div
        className="medallion-float hidden md:block absolute top-10 left-10 w-16 h-16 rounded-full overflow-hidden ring-2 ring-white/40 shadow-lg will-change-transform"
        aria-hidden="true"
      >
        <Image src="/images/case-aceh-hydro.jpg" alt="" fill sizes="64px" className="object-cover" />
      </div>
      <div
        className="medallion-float hidden md:block absolute bottom-12 left-16 w-20 h-20 rounded-full overflow-hidden ring-2 ring-white/40 shadow-lg will-change-transform"
        aria-hidden="true"
      >
        <Image src="/images/aid-logistics-relief.jpg" alt="" fill sizes="80px" className="object-cover" />
      </div>
      <div
        className="medallion-float hidden md:block absolute top-12 right-14 w-16 h-16 rounded-full overflow-hidden ring-2 ring-white/40 shadow-lg will-change-transform"
        aria-hidden="true"
      >
        <Image src="/images/case-ntt-volcano.jpg" alt="" fill sizes="64px" className="object-cover" />
      </div>
      <div
        className="medallion-float hidden md:block absolute bottom-12 right-12 w-20 h-20 rounded-full overflow-hidden ring-2 ring-white/40 shadow-lg will-change-transform"
        aria-hidden="true"
      >
        <Image src="/images/satellite-telemetry-station.jpg" alt="" fill sizes="80px" className="object-cover" />
      </div>

      <ScrollReveal className="relative z-10 max-w-2xl mx-auto space-y-5" y={20}>
        <p className="font-mono text-xs uppercase tracking-widest text-[#fde047]">
          {eyebrow}
        </p>
        <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl text-white leading-tight">
          {heading}
        </h2>
        <p className="text-sm sm:text-base text-white/85 leading-relaxed">{subtitle}</p>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            href={primaryHref}
            className="inline-flex items-center justify-center rounded-full bg-[#f5b731] px-7 py-3 text-sm sm:text-base font-semibold text-[#092230] hover:bg-[#facc15] transition-colors shadow-md"
          >
            {primaryLabel}
          </Link>
          <Link
            href={secondaryHref}
            className="inline-flex items-center justify-center rounded-full border border-white/35 bg-white/10 backdrop-blur-md px-6 py-3 text-sm sm:text-base font-medium text-white hover:bg-white/20 transition-colors"
          >
            {secondaryLabel}
          </Link>
        </div>

        <div className="pt-6 border-t border-white/15">
          <p className="font-display font-extrabold tabular-nums tracking-tight text-5xl sm:text-6xl lg:text-7xl text-white">
            <AnimatedCounter value={metricValue} />
          </p>
          <p className="mt-2 font-mono text-[11px] uppercase tracking-widest text-white/75">
            {metricCaption}
          </p>
        </div>
      </ScrollReveal>
    </div>
  );
}
