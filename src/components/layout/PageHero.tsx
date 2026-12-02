import Image from "next/image";
import type { ReactNode } from "react";
import { PageHeroMotion } from "@/components/motion/PageHeroMotion";

interface PageHeroProps {
  eyebrow: string;
  title: string;
  description?: string;
  imageSrc: string;
  imageAlt: string;
  actions?: ReactNode;
  badges?: ReactNode;
  compact?: boolean;
}

/**
 * Header editorial gelap berlapis foto untuk seluruh halaman dalam platform.
 */
export function PageHero({
  eyebrow,
  title,
  description,
  imageSrc,
  imageAlt,
  actions,
  badges,
  compact = false,
}: PageHeroProps) {
  return (
    <section
      className={`relative overflow-hidden bg-[#092230] text-white ${
        compact ? "pt-28 pb-10 md:pt-32 md:pb-12" : "pt-28 pb-12 md:pt-36 md:pb-16"
      }`}
    >
      <Image
        src={imageSrc}
        alt={imageAlt}
        fill
        priority
        sizes="100vw"
        className="object-cover object-center opacity-50 scale-[1.01]"
      />
      <div
        className="absolute inset-0 bg-gradient-to-r from-[#071d2a]/92 via-[#0f3548]/78 to-[#165b70]/50"
        aria-hidden="true"
      />
      <div
        className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#092230]/85 to-transparent"
        aria-hidden="true"
      />

      <PageHeroMotion className="container-main relative z-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-3xl space-y-3">
            <div className="hero-stagger flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 backdrop-blur-md px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-white/90">
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80]" aria-hidden="true" />
                {eyebrow}
              </span>
              {badges}
            </div>
            <h1 className="hero-stagger font-display font-bold text-3xl sm:text-4xl lg:text-5xl tracking-tight text-white">
              {title}
            </h1>
            {description && (
              <p className="hero-stagger text-sm sm:text-base text-white/80 leading-relaxed max-w-2xl">
                {description}
              </p>
            )}
          </div>
          {actions && <div className="hero-stagger flex flex-wrap items-center gap-3 flex-shrink-0">{actions}</div>}
        </div>
      </PageHeroMotion>
    </section>
  );
}
