"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/DirectionIcon";

const SPOTLIGHT_SLIDES = [
  {
    id: "peta",
    eyebrow: "Telemetri & Batas Administratif",
    title: "Peta Nasional 514 Kabupaten/Kota",
    description:
      "Integrasi langsung BMKG InaTEWS, gunung api PVMBG MAGMA, titik panas NASA FIRMS, dan status akses darat BNPB/PU.",
    image: "/images/hero-indonesia-map.jpg",
    imageAlt: "Peta topografi Kepulauan Indonesia",
    href: "/peta",
    ctaLabel: "Buka Peta Live",
  },
  {
    id: "ai",
    eyebrow: "Kecerdasan Buatan Read-Only",
    title: "Asisten Analis Google ADK + MCP",
    description:
      "Tanya jawab lintas data resmi menggunakan dua server Model Context Protocol zero-trust tanpa manipulasi data sumber.",
    image: "/images/ops-command-desk.jpg",
    imageAlt: "Ruang kendali operasi dan pemantauan data Google ADK dan MCP",
    href: "/asisten",
    ctaLabel: "Tanya Asisten AI",
  },
  {
    id: "kebutuhan",
    eyebrow: "Rekonsiliasi Berbasis Bukti",
    title: "Kebutuhan vs Bantuan Terkonfirmasi",
    description:
      "Lacak selisih kebutuhan riil warga dan bantuan yang benar-benar diterima setelah diverifikasi oleh petugas berwenang.",
    image: "/images/aid-logistics-relief.jpg",
    imageAlt: "Dokumentasi pengiriman dan distribusi logistik bantuan di lapangan",
    href: "/kebutuhan",
    ctaLabel: "Lihat Selisih Kebutuhan",
  },
  {
    id: "komunitas",
    eyebrow: "Verifikasi Berbasis Manusia",
    title: "Pelaporan Warga & Perlindungan Privasi",
    description:
      "Setiap unggahan komunitas melewati penyaringan keamanan, moderasi manusia, dan pelindungan identitas sesuai UU PDP.",
    image: "/images/community-field-report.jpg",
    imageAlt: "Koordinasi dan verifikasi laporan dampak bencana di lapangan",
    href: "/community",
    ctaLabel: "Lihat Umpan Komunitas",
  },
];

export function EditorialSpotlightCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const imageWrapRef = useRef<HTMLDivElement | null>(null);
  const captionRef = useRef<HTMLDivElement | null>(null);
  const isFirstRenderRef = useRef(true);
  const swipeOriginRef = useRef<{ x: number; y: number } | null>(null);

  const total = SPOTLIGHT_SLIDES.length;
  const active = SPOTLIGHT_SLIDES[activeIndex];
  const prevSlide = SPOTLIGHT_SLIDES[(activeIndex - 1 + total) % total];
  const nextSlide = SPOTLIGHT_SLIDES[(activeIndex + 1) % total];

  const handleSwipeStart = (clientX: number, clientY: number) => {
    swipeOriginRef.current = { x: clientX, y: clientY };
  };

  const handleSwipeEnd = (clientX: number, clientY: number) => {
    const start = swipeOriginRef.current;
    swipeOriginRef.current = null;
    if (!start) return;

    const dx = clientX - start.x;
    const dy = clientY - start.y;
    if (Math.abs(dx) < 42 || Math.abs(dx) <= Math.abs(dy) * 1.15) {
      return;
    }

    if (dx < 0) {
      setActiveIndex((prev) => (prev + 1) % total);
    } else {
      setActiveIndex((prev) => (prev - 1 + total) % total);
    }
  };

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const ctx = gsap.context(() => {
      if (imageWrapRef.current) {
        gsap.fromTo(
          imageWrapRef.current,
          { autoAlpha: 0.65, scale: 1.04 },
          { autoAlpha: 1, scale: 1, duration: 0.45, ease: "power2.out", clearProps: "transform,opacity,visibility" },
        );
      }
      if (captionRef.current) {
        gsap.fromTo(
          captionRef.current,
          { autoAlpha: 0, y: 14 },
          { autoAlpha: 1, y: 0, duration: 0.4, ease: "power3.out", clearProps: "transform,opacity,visibility" },
        );
      }
    });

    return () => ctx.revert();
  }, [activeIndex]);

  return (
    <section className="py-16 md:py-24 bg-white border-b border-border" aria-labelledby="spotlight-heading">
      <ScrollReveal className="container-main space-y-10" y={20}>
        <div className="text-center max-w-3xl mx-auto">
          <h2
            id="spotlight-heading"
            className="font-display font-medium text-3xl sm:text-4xl lg:text-5xl text-primary tracking-tight flex flex-wrap items-center justify-center gap-x-3 gap-y-2"
          >
            <span>Setiap Titik Data</span>
            <span className="relative inline-block w-16 h-10 rounded-xl overflow-hidden border border-border shadow-xs align-middle">
              <Image
                src="/images/case-aceh-hydro.jpg"
                alt="Ilustrasi kepulauan Nusantara"
                fill
                sizes="64px"
                className="object-cover"
              />
            </span>
            <span>Punya Arti Nyata</span>
          </h2>
        </div>

        <div className="relative rounded-[28px] bg-gradient-to-br from-[#081d29] via-[#0f3548] to-[#155066] overflow-hidden border border-sky-200/20 shadow-xl p-4 sm:p-8 lg:p-10">
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-center">
            {/* Left Thumbnail Preview */}
            <button
              type="button"
              onClick={() => setActiveIndex((activeIndex - 1 + total) % total)}
              aria-label={`Sebelumnya: ${prevSlide.title}`}
              className="hidden lg:block lg:col-span-2 relative h-52 rounded-2xl overflow-hidden border border-white/15 opacity-55 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Image
                src={prevSlide.image}
                alt={prevSlide.imageAlt}
                fill
                sizes="180px"
                className="object-cover"
              />
              <span className="absolute inset-0 bg-[#092230]/40" aria-hidden="true" />
            </button>

            {/* Center Active Showcase */}
            <div
              onTouchStart={(e) => {
                if (e.touches.length === 1) {
                  handleSwipeStart(e.touches[0].clientX, e.touches[0].clientY);
                }
              }}
              onTouchEnd={(e) => {
                if (e.changedTouches.length > 0) {
                  handleSwipeEnd(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
                }
              }}
              onPointerDown={(e) => {
                if (e.pointerType === "mouse" && e.button === 0) {
                  handleSwipeStart(e.clientX, e.clientY);
                }
              }}
              onPointerUp={(e) => {
                if (e.pointerType === "mouse") {
                  handleSwipeEnd(e.clientX, e.clientY);
                }
              }}
              className="min-w-0 lg:col-span-8 relative min-h-[380px] sm:min-h-[410px] rounded-2xl overflow-hidden border border-white/25 touch-pan-y select-none cursor-grab active:cursor-grabbing"
            >
              <div ref={imageWrapRef} className="absolute inset-0">
                <Image
                  src={active.image}
                  alt={active.imageAlt}
                  fill
                  sizes="(max-width: 1024px) 100vw, 66vw"
                  className="object-cover object-center"
                />
              </div>
              <div
                className="absolute inset-0 bg-gradient-to-t from-[#071d2a]/90 via-[#0f3548]/25 to-transparent"
                aria-hidden="true"
              />

              <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex - 1 + total) % total)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/95 text-[#0f3548] px-3.5 py-1.5 text-xs font-medium hover:bg-white transition-colors cursor-pointer"
                >
                  <ArrowLeftIcon className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <span className="rounded-full bg-[#092230]/75 backdrop-blur-md border border-white/20 px-3 py-1 font-mono text-[11px] text-white">
                  {activeIndex + 1} / {total}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveIndex((activeIndex + 1) % total)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/95 text-[#0f3548] px-3.5 py-1.5 text-xs font-medium hover:bg-white transition-colors cursor-pointer"
                >
                  <span>Next</span>
                  <ArrowRightIcon className="w-3.5 h-3.5" />
                </button>
              </div>

              <div
                ref={captionRef}
                className="absolute bottom-4 left-4 right-4 rounded-2xl bg-white/96 backdrop-blur-md p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4 text-primary-text shadow-lg"
              >
                <div className="space-y-1 max-w-xl">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
                    {active.eyebrow}
                  </p>
                  <h3 className="font-display font-bold text-xl sm:text-2xl text-primary">
                    {active.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-secondary-text leading-relaxed">
                    {active.description}
                  </p>
                </div>
                <Link
                  href={active.href}
                  className="inline-flex items-center justify-center rounded-full bg-[#0f3548] px-5 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-[#16697a] transition-colors flex-shrink-0"
                >
                  {active.ctaLabel}
                </Link>
              </div>
            </div>

            {/* Right Thumbnail Preview */}
            <button
              type="button"
              onClick={() => setActiveIndex((activeIndex + 1) % total)}
              aria-label={`Berikutnya: ${nextSlide.title}`}
              className="hidden lg:block lg:col-span-2 relative h-52 rounded-2xl overflow-hidden border border-white/15 opacity-55 hover:opacity-90 transition-opacity cursor-pointer"
            >
              <Image
                src={nextSlide.image}
                alt={nextSlide.imageAlt}
                fill
                sizes="180px"
                className="object-cover"
              />
              <span className="absolute inset-0 bg-[#092230]/40" aria-hidden="true" />
            </button>
          </div>

          {/* Dot Indicators */}
          <div className="mt-5 flex justify-center gap-2">
            {SPOTLIGHT_SLIDES.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Pilih slide ${idx + 1}: ${s.title}`}
                aria-current={idx === activeIndex ? "true" : undefined}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === activeIndex ? "w-8 bg-[#f5b731]" : "w-2 bg-white/35 hover:bg-white/60"
                }`}
              />
            ))}
          </div>
        </div>
      </ScrollReveal>
    </section>
  );
}
