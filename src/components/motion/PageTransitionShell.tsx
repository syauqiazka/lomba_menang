"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";

/**
 * Pembungkus transisi masuk halaman saat rute baru dirender (`src/app/template.tsx`).
 */
export function PageTransitionShell({ children }: { children: ReactNode }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    gsap.fromTo(
      el,
      { opacity: 0 },
      {
        opacity: 1,
        duration: 0.34,
        ease: "power2.out",
        clearProps: "opacity",
      }
    );
  }, []);

  return (
    <div ref={containerRef} className="min-h-full flex-1 flex flex-col">
      {children}
    </div>
  );
}
