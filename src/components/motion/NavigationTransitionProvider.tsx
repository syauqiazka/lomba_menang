"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import gsap from "gsap";

const NAV_EVENT = "bismillah-nav-start";

const ROUTE_LABELS: Array<{ prefix: string; label: string }> = [
  { prefix: "/peta", label: "Peta Kebencanaan ResQMap" },
  { prefix: "/kejadian", label: "Detail Kejadian & Dampak" },
  { prefix: "/kebutuhan", label: "Kebutuhan & Bantuan Terkonfirmasi" },
  { prefix: "/verifikasi", label: "Panel Verifikator Bantuan" },
  { prefix: "/tren", label: "Tren Bencana 38 Provinsi" },
  { prefix: "/asisten", label: "Asisten Analis AI" },
  { prefix: "/community/create", label: "Kirim Laporan Komunitas" },
  { prefix: "/community/guidelines", label: "Pedoman Komunitas" },
  { prefix: "/community/moderation", label: "Panel Moderasi Komunitas" },
  { prefix: "/community", label: "Laporan Komunitas" },
  { prefix: "/bantu", label: "Saluran Resmi Pemerintah" },
  { prefix: "/kasus", label: "Studi Kasus Bencana" },
  { prefix: "/metodologi", label: "Metodologi" },
  { prefix: "/sumber", label: "Sumber Data Resmi" },
  { prefix: "/login", label: "Masuk Akun" },
  { prefix: "/akun", label: "Dasbor Akun" },
];

function resolveRouteLabel(rawPath: string): string {
  const clean = rawPath.split("#")[0]?.split("?")[0] || "/";
  if (clean === "/") return "Beranda";
  for (const item of ROUTE_LABELS) {
    if (clean === item.prefix || clean.startsWith(`${item.prefix}/`)) {
      return item.label;
    }
  }
  return "Halaman";
}

/**
 * Memicu animasi transisi rute sebelum pemanggilan `router.push(...)` programatis.
 */
export function dispatchRouteTransition(href: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<{ href: string }>(NAV_EVENT, { detail: { href } }));
}

export function NavigationTransitionProvider() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeSignature = `${pathname}?${searchParams.toString()}`;

  const progressRef = useRef<HTMLDivElement>(null);
  const veilRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const labelTextRef = useRef<HTMLSpanElement>(null);

  const hasMountedRef = useRef(false);
  const isTransitioningRef = useRef(false);
  const safetyTimerRef = useRef<number | null>(null);
  const latestSignatureRef = useRef(routeSignature);

  useEffect(() => {
    latestSignatureRef.current = routeSignature;
  }, [routeSignature]);

  useEffect(() => {
    const progressEl = progressRef.current;
    const veilEl = veilRef.current;
    const pillEl = pillRef.current;
    const labelEl = labelTextRef.current;

    if (!progressEl || !veilEl || !pillEl || !labelEl) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const clearTimer = () => {
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };

    const completeTransition = () => {
      clearTimer();
      if (!isTransitioningRef.current) return;
      isTransitioningRef.current = false;

      gsap.killTweensOf([progressEl, veilEl, pillEl]);

      if (prefersReduced) {
        gsap.set(progressEl, { opacity: 0, scaleX: 0 });
        gsap.set(veilEl, { opacity: 0 });
        return;
      }

      const tl = gsap.timeline();
      tl.to(progressEl, { scaleX: 1, duration: 0.2, ease: "power2.out" }, 0)
        .to(progressEl, { opacity: 0, duration: 0.24, ease: "power2.out" }, 0.14)
        .to(pillEl, { y: -6, opacity: 0, duration: 0.2, ease: "power2.in" }, 0)
        .to(veilEl, { opacity: 0, duration: 0.26, ease: "power2.out" }, 0.04)
        .set(progressEl, { scaleX: 0 });
    };

    const startTransition = (targetHref: string) => {
      clearTimer();
      isTransitioningRef.current = true;
      labelEl.textContent = `Menuju ${resolveRouteLabel(targetHref)}…`;

      gsap.killTweensOf([progressEl, veilEl, pillEl]);

      if (prefersReduced) {
        gsap.set(progressEl, { opacity: 1, scaleX: 0.72 });
        safetyTimerRef.current = window.setTimeout(completeTransition, 6500);
        return;
      }

      gsap.set(progressEl, { opacity: 1, scaleX: 0.06, transformOrigin: "left center" });
      gsap.to(progressEl, { scaleX: 0.78, duration: 0.65, ease: "power2.out" });

      gsap.to(veilEl, { opacity: 1, duration: 0.22, ease: "power2.out" });
      gsap.fromTo(
        pillEl,
        { opacity: 0, y: 10, scale: 0.96 },
        { opacity: 1, y: 0, scale: 1, duration: 0.24, ease: "power3.out" }
      );

      safetyTimerRef.current = window.setTimeout(completeTransition, 6500);
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

      const target = e.target as Element | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      if (anchor.hasAttribute("download")) return;
      const targetAttr = anchor.getAttribute("target");
      if (targetAttr && targetAttr !== "_self") return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      let parsed: URL;
      try {
        parsed = new URL(anchor.href, window.location.origin);
      } catch {
        return;
      }

      if (parsed.origin !== window.location.origin) return;

      const nextSig = `${parsed.pathname}?${parsed.searchParams.toString()}`;
      if (nextSig === latestSignatureRef.current) return;

      startTransition(parsed.pathname);
    };

    const handleCustomNav = (e: Event) => {
      const detail = (e as CustomEvent<{ href?: string }>).detail;
      if (!detail?.href) return;
      try {
        const parsed = new URL(detail.href, window.location.origin);
        const nextSig = `${parsed.pathname}?${parsed.searchParams.toString()}`;
        if (nextSig === latestSignatureRef.current) return;
        startTransition(parsed.pathname);
      } catch {
        startTransition(detail.href);
      }
    };

    document.addEventListener("click", handleDocumentClick);
    window.addEventListener(NAV_EVENT, handleCustomNav);

    return () => {
      clearTimer();
      document.removeEventListener("click", handleDocumentClick);
      window.removeEventListener(NAV_EVENT, handleCustomNav);
    };
  }, []);

  // Complete departure transition cleanly whenever Next.js commits the new route
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    const progressEl = progressRef.current;
    const veilEl = veilRef.current;
    const pillEl = pillRef.current;
    if (!progressEl || !veilEl || !pillEl) return;

    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }

    if (!isTransitioningRef.current) return;
    isTransitioningRef.current = false;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    gsap.killTweensOf([progressEl, veilEl, pillEl]);

    if (prefersReduced) {
      gsap.set(progressEl, { opacity: 0, scaleX: 0 });
      gsap.set(veilEl, { opacity: 0 });
      return;
    }

    const tl = gsap.timeline();
    tl.to(progressEl, { scaleX: 1, duration: 0.2, ease: "power2.out" }, 0)
      .to(progressEl, { opacity: 0, duration: 0.24, ease: "power2.out" }, 0.12)
      .to(pillEl, { y: -6, opacity: 0, duration: 0.2, ease: "power2.in" }, 0)
      .to(veilEl, { opacity: 0, duration: 0.26, ease: "power2.out" }, 0.04)
      .set(progressEl, { scaleX: 0 });
  }, [routeSignature]);

  return (
    <>
      {/* Top 3px Ocean-Teal to Sunlit Amber Navigation Progress Bar */}
      <div
        ref={progressRef}
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 z-[70] h-[3px] bg-gradient-to-r from-[#16697a] via-[#38bdf8] to-[#f5b731] opacity-0 pointer-events-none origin-left"
        style={{ transform: "scaleX(0)" }}
      />

      {/* Non-blocking Coastal Glass Transition Veil + Destination Pill */}
      <div
        ref={veilRef}
        aria-hidden="true"
        className="fixed inset-0 z-[60] flex items-center justify-center bg-[#092230]/22 backdrop-blur-[5px] opacity-0 pointer-events-none"
      >
        <div
          ref={pillRef}
          className="inline-flex items-center gap-3 rounded-full bg-[#092230]/92 border border-sky-200/25 px-5 py-2.5 text-white shadow-[0_18px_45px_rgba(7,25,36,0.38)] opacity-0"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-[#f5b731] animate-pulse" />
          <span
            ref={labelTextRef}
            className="font-mono text-xs uppercase tracking-wider text-sky-100"
          >
            Menuju Halaman…
          </span>
        </div>
      </div>
    </>
  );
}
