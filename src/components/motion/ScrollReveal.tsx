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

    let revealed = false;
    let fallbackTimer: number | null = null;
    let observer: IntersectionObserver | null = null;

    const reveal = (immediate = false) => {
      if (revealed) return;
      revealed = true;
      observer?.disconnect();
      observer = null;
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      if (immediate) {
        gsap.set(targets, { opacity: 1, y: 0, clearProps: "transform,opacity" });
        return;
      }
      gsap.to(targets, {
        opacity: 1,
        y: 0,
        duration: 0.72,
        delay,
        stagger: staggerSelector ? 0.08 : 0,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    };

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.98) {
      // Element is already inside or above the viewport on mount — animate in smoothly right away
      gsap.set(targets, { opacity: 0, y });
      reveal(false);
      return;
    }

    gsap.set(targets, { opacity: 0, y });

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          reveal(false);
          break;
        }
      },
      { threshold: 0.01, rootMargin: "0px 0px -8px 0px" }
    );

    observer.observe(el);

    fallbackTimer = window.setTimeout(() => {
      const currentRect = el.getBoundingClientRect();
      if (currentRect.top < window.innerHeight * 1.15) {
        reveal(false);
      }
    }, 1200);

    return () => {
      observer?.disconnect();
      if (fallbackTimer !== null) {
        window.clearTimeout(fallbackTimer);
      }
    };
  }, [delay, y, staggerSelector]);

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
