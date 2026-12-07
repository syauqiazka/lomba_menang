"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useOverlayScrollLock } from "@/hooks/useOverlayScrollLock";
import { ArrowRightIcon, ChevronDownIcon } from "@/components/ui/DirectionIcon";

const primaryNav = [
  { name: "Beranda", href: "/" },
  { name: "Peta", href: "/peta" },
  { name: "Kejadian", href: "/kejadian" },
  { name: "Kebutuhan & Bantuan", href: "/kebutuhan" },
  { name: "Tren", href: "/tren" },
  { name: "Komunitas", href: "/community" },
  { name: "Asisten AI", href: "/asisten" },
];

const secondaryInfoNav = [
  { name: "Studi Kasus", href: "/kasus" },
  { name: "Metodologi", href: "/metodologi" },
  { name: "Sumber Data", href: "/sumber" },
  { name: "Saluran Resmi", href: "/bantu" },
];

const mobileExploreNav = [
  { name: "Kejadian", href: "/kejadian" },
  { name: "Tren 38 Prov", href: "/tren" },
  { name: "Asisten AI", href: "/asisten" },
  { name: "Studi Kasus", href: "/kasus" },
];

const mobileTransparencyNav = [
  { name: "Saluran Resmi", href: "/bantu" },
  { name: "Metodologi", href: "/metodologi" },
  { name: "Sumber Data", href: "/sumber" },
  { name: "Pedoman Warga", href: "/community/guidelines" },
];

const staffNav = [
  { name: "Moderasi Komunitas", href: "/community/moderation" },
  { name: "Verifikasi Kebutuhan & Bantuan", href: "/verifikasi" },
  { name: "Dasbor Akun", href: "/akun" },
];

export function Navigation({ overlayHero = false }: { overlayHero?: boolean }) {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isStaffMenuOpen, setIsStaffMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { loading, authenticated, user, logout } = useAuthSession();
  const infoRef = useRef<HTMLDivElement>(null);
  const staffMenuRef = useRef<HTMLDivElement>(null);
  const mobileBackdropRef = useRef<HTMLDivElement>(null);
  const mobileDrawerRef = useRef<HTMLDivElement>(null);

  useOverlayScrollLock({
    isOpen: isMobileMenuOpen,
    scrollContainerRef: mobileDrawerRef,
    backdropRef: mobileBackdropRef,
    onClose: () => setIsMobileMenuOpen(false),
    maxWidthPx: 1023,
  });

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileMenuOpen(false);
        setIsInfoOpen(false);
        setIsStaffMenuOpen(false);
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      const targetNode = e.target as Node;
      if (infoRef.current && !infoRef.current.contains(targetNode)) {
        setIsInfoOpen(false);
      }
      if (staffMenuRef.current && !staffMenuRef.current.contains(targetNode)) {
        setIsStaffMenuOpen(false);
      }
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, []);

  const isNavActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const isInfoActive = secondaryInfoNav.some((item) => isNavActive(item.href));
  const isStaffNavActive = staffNav.some((item) => isNavActive(item.href));
  const isRegularUser = Boolean(authenticated && user && user.role === "APPLICANT");

  const useDarkOverlayHeader = overlayHero && !isScrolled;

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
        useDarkOverlayHeader
          ? "bg-transparent py-3"
          : "bg-[#f3f7f9]/92 backdrop-blur-xl border-b border-border/80 shadow-[0_4px_24px_rgba(15,53,72,0.08)] py-2"
      }`}
      role="banner"
    >
      <nav className="container-main" aria-label="Navigasi utama">
        <div className="flex h-12 items-center justify-between gap-3">
          {/* Brand Logo */}
          <Link
            href="/"
            className={`flex items-center gap-2.5 font-display font-bold text-base sm:text-lg tracking-tight whitespace-nowrap min-w-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-full px-1 py-1 flex-shrink-0 ${
              useDarkOverlayHeader ? "text-white" : "text-primary"
            }`}
            aria-label="ResQMap - Beranda"
          >
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full overflow-hidden border transition-colors ${
                useDarkOverlayHeader
                  ? "border-white/35 ring-1 ring-white/20"
                  : "border-primary/20 ring-1 ring-primary/10"
              }`}
            >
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

          {/* Center Floating Frosted Glass Pill Container */}
          <div
            className={`hidden lg:flex items-center gap-0.5 rounded-full px-1.5 py-1 backdrop-blur-xl border transition-all ${
              useDarkOverlayHeader
                ? "bg-white/16 border-white/25 shadow-[0_8px_30px_rgba(0,0,0,0.18)]"
                : "bg-white/90 border-border shadow-xs"
            }`}
          >
            {primaryNav.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`text-xs xl:text-[13px] rounded-full px-2.5 xl:px-3 py-1.5 whitespace-nowrap inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active
                      ? useDarkOverlayHeader
                        ? "bg-[#16697a] text-white border border-white/25 font-medium shadow-xs"
                        : "bg-[#0f3548] text-white font-medium shadow-xs"
                      : useDarkOverlayHeader
                        ? "text-white/90 hover:text-white hover:bg-white/15 font-normal"
                        : "text-secondary-text hover:text-primary hover:bg-secondary-background font-medium"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <span>{item.name}</span>
                </Link>
              );
            })}

            {/* Info Dropdown */}
            <div className="relative" ref={infoRef}>
              <button
                type="button"
                onClick={() => setIsInfoOpen((prev) => !prev)}
                aria-expanded={isInfoOpen}
                aria-haspopup="menu"
                className={`text-xs xl:text-[13px] rounded-full px-2.5 xl:px-3.5 py-1.5 whitespace-nowrap inline-flex items-center gap-1 transition-all ${
                  isInfoActive
                    ? useDarkOverlayHeader
                      ? "bg-[#16697a] text-white border border-white/25 font-medium"
                      : "bg-[#0f3548] text-white font-medium"
                    : useDarkOverlayHeader
                      ? "text-white/90 hover:text-white hover:bg-white/15"
                      : "text-secondary-text hover:text-primary hover:bg-secondary-background font-medium"
                }`}
              >
                <span>Info</span>
                <ChevronDownIcon
                  className={`h-3.5 w-3.5 transition-transform duration-200 ${
                    isInfoOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {isInfoOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-48 rounded-2xl border border-border bg-white p-1.5 shadow-xl text-primary-text z-50"
                >
                  {secondaryInfoNav.map((sub) => (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      role="menuitem"
                      onClick={() => setIsInfoOpen(false)}
                      className={`block rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                        isNavActive(sub.href)
                          ? "bg-[#0f3548] text-white"
                          : "text-secondary-text hover:bg-secondary-background hover:text-primary"
                      }`}
                    >
                      {sub.name}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right-side Account & Role Status Controls (Desktop) */}
          <div className="hidden md:flex items-center gap-2 flex-shrink-0">
            {loading ? (
              <span
                className={`text-xs px-3 ${
                  useDarkOverlayHeader ? "text-white/90" : "text-secondary-text"
                }`}
              >
                ...
              </span>
            ) : !authenticated || !user ? (
              <Link
                href="/login"
                className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs transition-colors shadow-xs ${
                  useDarkOverlayHeader
                    ? "bg-[#f5b731] text-[#092230] font-semibold hover:bg-[#facc15]"
                    : "bg-[#0f3548] text-white font-medium hover:bg-[#16697a]"
                }`}
              >
                <span>Masuk</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            ) : isRegularUser ? (
              <>
                <Link
                  href="/akun"
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    isNavActive("/akun")
                      ? "border-[#0f3548] bg-[#0f3548] text-white"
                      : useDarkOverlayHeader
                        ? "border-white/30 bg-white/15 backdrop-blur-md text-white hover:bg-white/25"
                        : "border-border bg-white text-primary hover:bg-secondary-background"
                  }`}
                >
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-mono">
                    Pengguna
                  </span>
                  <span>Akun Saya</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className={`min-h-[38px] rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    useDarkOverlayHeader
                      ? "border-red-400/60 bg-red-600/85 text-white hover:bg-red-600"
                      : "border-red-300 bg-red-50 text-red-700 hover:bg-red-600 hover:border-red-600 hover:text-white"
                  }`}
                >
                  Keluar
                </button>
              </>
            ) : (
              <>
                <div ref={staffMenuRef} className="relative">
                  <button
                    type="button"
                    aria-expanded={isStaffMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => {
                      setIsStaffMenuOpen((prev) => !prev);
                      setIsInfoOpen(false);
                    }}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      isStaffNavActive
                        ? "border-[#0f3548] bg-[#0f3548] text-white"
                        : useDarkOverlayHeader
                          ? "border-white/30 bg-white/15 backdrop-blur-md text-white hover:bg-white/25"
                          : "border-border bg-white text-primary hover:bg-secondary-background"
                    }`}
                  >
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none ${
                        user.role === "ADMIN"
                          ? "bg-[#f5b731] text-[#092230]"
                          : "bg-indigo-100 text-indigo-950"
                      }`}
                    >
                      {user.role === "ADMIN" ? "ADMIN" : "MOD"}
                    </span>
                    <span>Panel Petugas</span>
                    <ChevronDownIcon
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        isStaffMenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isStaffMenuOpen && (
                    <div
                      role="menu"
                      aria-label="Navigasi panel petugas"
                      className="absolute right-0 mt-2 w-64 rounded-2xl border border-border bg-white p-2 shadow-xl text-primary-text z-50 space-y-1"
                    >
                      <div className="px-3 py-2 border-b border-border/70 mb-1">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            user.role === "ADMIN"
                              ? "bg-[#f5b731]/25 text-[#7c5600]"
                              : "bg-sky-100 text-[#0f3548]"
                          }`}
                        >
                          {user.role === "ADMIN" ? "MODE ADMINISTRATOR" : "MODE MODERATOR"}
                        </span>
                        <p className="mt-1 text-xs font-medium text-primary truncate">
                          Petugas: {user.displayName}
                        </p>
                      </div>

                      {staffNav.map((item) => {
                        const active = isNavActive(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            aria-current={active ? "page" : undefined}
                            onClick={() => setIsStaffMenuOpen(false)}
                            className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                              active
                                ? "bg-[#0f3548] text-white"
                                : "text-primary hover:bg-secondary-background"
                            }`}
                          >
                            <span>{item.name}</span>
                            {!active ? <ArrowRightIcon className="h-3.5 w-3.5 opacity-60" /> : null}
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => void logout()}
                  className={`min-h-[38px] rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    useDarkOverlayHeader
                      ? "border-red-400/60 bg-red-600/85 text-white hover:bg-red-600"
                      : "border-red-300 bg-red-50 text-red-700 hover:bg-red-600 hover:border-red-600 hover:text-white"
                  }`}
                >
                  Keluar
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className={`lg:hidden inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              useDarkOverlayHeader
                ? "text-white bg-white/15 backdrop-blur-md border border-white/25 hover:bg-white/25"
                : "text-primary bg-white border border-border hover:bg-secondary-background"
            }`}
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu"
            aria-label={isMobileMenuOpen ? "Tutup menu lainnya" : "Buka menu lainnya"}
          >
            {isMobileMenuOpen ? (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
                <span>Tutup</span>
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
                <span>Menu</span>
              </>
            )}
          </button>
        </div>

        {isMobileMenuOpen && (
          <>
            <div
              ref={mobileBackdropRef}
              className="fixed inset-0 top-[64px] z-30 bg-[#0f3548]/35 backdrop-blur-[1px] touch-none overscroll-none lg:hidden"
              aria-hidden="true"
            />
            <div
              ref={mobileDrawerRef}
              id="mobile-menu"
              className="lg:hidden relative z-40 mt-2.5 p-4 rounded-2xl border border-border bg-[#faf9f6] shadow-2xl animate-slide-up text-primary-text max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain space-y-4"
              role="navigation"
              aria-label="Menu seluler tambahan"
            >
              <div className="space-y-2">
                <p className="font-mono text-xs uppercase tracking-wider text-secondary-text">
                  Eksplorasi &amp; Analitik
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {mobileExploreNav.map((item) => {
                    const active = isNavActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`min-h-[44px] flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                          active
                            ? "bg-[#0f3548] border-[#0f3548] text-white"
                            : "bg-white border-border text-primary hover:bg-secondary-background"
                        }`}
                      >
                        <span className="truncate">{item.name}</span>
                        {!active && <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 opacity-60" />}
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="font-mono text-xs uppercase tracking-wider text-secondary-text">
                  Transparansi &amp; Saluran Resmi
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {mobileTransparencyNav.map((item) => {
                    const active = isNavActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={`min-h-[44px] flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors ${
                          active
                            ? "bg-[#0f3548] border-[#0f3548] text-white"
                            : "bg-white border-border text-primary hover:bg-secondary-background"
                        }`}
                      >
                        <span className="truncate">{item.name}</span>
                        {!active && <ArrowRightIcon className="h-3.5 w-3.5 shrink-0 opacity-60" />}
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-border flex flex-col gap-2">
                {!authenticated || !user ? (
                  <Link
                    href="/login"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#0f3548] text-white text-sm font-medium hover:bg-[#16697a] transition-colors"
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    <span>Masuk / Portal Verifikator</span>
                    <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                ) : isRegularUser ? (
                  <div className="flex items-center gap-2">
                    <Link
                      href="/akun"
                      className="flex-1 min-h-[44px] inline-flex items-center px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs font-medium truncate"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      Akun: {user.displayName}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        void logout();
                      }}
                      className="min-h-[44px] px-4 rounded-full border border-red-300 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                    >
                      Keluar
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="px-3 py-2 rounded-xl bg-secondary-background/70 border border-border text-xs">
                      <span className="font-mono font-semibold text-primary">
                        {user.role === "ADMIN" ? "MODE ADMINISTRATOR" : "MODE MODERATOR"}
                      </span>
                      <span className="text-secondary-text"> — {user.displayName}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {staffNav.map((item) => {
                        const active = isNavActive(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className={`min-h-[44px] flex items-center px-3.5 py-2 rounded-xl border text-xs font-medium transition-colors ${
                              active
                                ? "bg-[#0f3548] border-[#0f3548] text-white"
                                : "bg-white border-border text-primary hover:bg-secondary-background"
                            }`}
                          >
                            {item.name}
                          </Link>
                        );
                      })}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        void logout();
                      }}
                      className="w-full min-h-[44px] px-4 py-2 rounded-full border border-red-300 bg-red-50 text-xs font-medium text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
                    >
                      Keluar
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </nav>
    </header>
  );
}
