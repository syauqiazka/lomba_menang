"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  staggerSelector?: string;
}

/**
 * Animasi masuk editorial berbasis GSAP + IntersectionObserver.
 * Menghormati preferensi `prefers-reduced-motion` dan langsung terungkap tanpa delay saat terlihat.
 */
export function ScrollReveal({
  children,
  className = "",
  delay = 0,
  y = 22,
  staggerSelector,
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const targets = staggerSelector
      ? Array.from(el.querySelectorAll<HTMLElement>(staggerSelector))
      : [el];

    if (targets.length === 0) return;

    gsap.set(targets, { opacity: 0, y });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          gsap.to(targets, {
            opacity: 1,
            y: 0,
            duration: 0.72,
            delay,
            stagger: staggerSelector ? 0.08 : 0,
            ease: "power3.out",
            clearProps: "transform",
          });
          observer.disconnect();
          break;
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -32px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [delay, y, staggerSelector]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
