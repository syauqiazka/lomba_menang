"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import { useAuthSession } from "@/hooks/useAuthSession";

const primaryNav = [
  { name: "Beranda", href: "/" },
  { name: "Peta", href: "/peta" },
  { name: "Tren", href: "/tren" },
  { name: "Asisten AI", href: "/asisten" },
  { name: "Komunitas", href: "/community" },
  { name: "Donasi", href: "/bantuan/donasi" },
  { name: "Studi Kasus", href: "/kasus" },
];

const secondaryInfoNav = [
  { name: "Metodologi", href: "/metodologi" },
  { name: "Sumber Data", href: "/sumber" },
  { name: "Saluran Bantuan", href: "/bantu" },
];

const allMobileNav = [...primaryNav, ...secondaryInfoNav];

export function Navigation({ overlayHero = false }: { overlayHero?: boolean }) {
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const { loading, authenticated, user, logout } = useAuthSession();
  const infoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 24);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMobileMenuOpen(false);
        setIsInfoOpen(false);
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (infoRef.current && !infoRef.current.contains(e.target as Node)) {
        setIsInfoOpen(false);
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
  const isStaff = Boolean(
    authenticated && user && (user.role === "MODERATOR" || user.role === "ADMIN")
  );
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
            aria-label="Transparansi Bantuan Bencana - Beranda"
          >
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
                useDarkOverlayHeader
                  ? "border-white/30 bg-white/15 backdrop-blur-md text-white"
                  : "border-primary/15 bg-primary text-white"
              }`}
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"
                />
              </svg>
            </span>
            <span className="hidden sm:inline">Transparansi Bencana</span>
            <span className="sm:hidden">Transparansi</span>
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
              const isMapLink = item.href === "/peta";
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`text-xs xl:text-[13px] rounded-full px-2.5 xl:px-3.5 py-1.5 whitespace-nowrap inline-flex items-center gap-1.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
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
                  {isMapLink && (
                    <span className="relative flex h-2 w-2" aria-hidden="true">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                    </span>
                  )}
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
                <span aria-hidden="true" className="text-[10px]">
                  ▾
                </span>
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
                  useDarkOverlayHeader ? "text-white/70" : "text-secondary-text"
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
                <span aria-hidden="true">→</span>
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
                  className={`min-h-[38px] rounded-full border px-3 py-1.5 text-xs transition-colors ${
                    useDarkOverlayHeader
                      ? "border-white/25 bg-black/30 text-white/90 hover:bg-black/50"
                      : "border-border bg-white text-secondary-text hover:text-primary"
                  }`}
                >
                  Keluar
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/community/moderation"
                  className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
                    user.role === "ADMIN"
                      ? "border-amber-300 bg-amber-50 text-amber-950"
                      : "border-indigo-300 bg-indigo-50 text-indigo-950"
                  }`}
                >
                  <span className="font-mono font-bold text-[10px]">{user.role}</span>
                  <span>Panel Moderasi</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className={`min-h-[38px] rounded-full border px-3 py-1.5 text-xs transition-colors ${
                    useDarkOverlayHeader
                      ? "border-white/25 bg-black/30 text-white/90 hover:bg-black/50"
                      : "border-border bg-white text-secondary-text hover:text-primary"
                  }`}
                >
                  Keluar
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            className={`lg:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] p-2 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              useDarkOverlayHeader
                ? "text-white bg-white/15 backdrop-blur-md border border-white/25"
                : "text-secondary-text hover:text-primary bg-white border border-border"
            }`}
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu"
            aria-label={isMobileMenuOpen ? "Tutup menu" : "Buka menu"}
          >
            {isMobileMenuOpen ? (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>

        {/* Distinct Role Mode Strip — visible ONLY for logged-in MODERATOR or ADMIN */}
        {isStaff && user && (
          <div className="mt-2 rounded-full border border-sky-200/20 bg-[#092230]/95 backdrop-blur-md text-white px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] shadow-md">
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 font-mono font-semibold ${
                  user.role === "ADMIN"
                    ? "bg-[#f5b731] text-[#092230]"
                    : "bg-sky-400 text-[#092230]"
                }`}
              >
                {user.role === "ADMIN" ? "MODE ADMINISTRATOR" : "MODE MODERATOR"}
              </span>
              <span className="text-white/75">Petugas: {user.displayName}</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/community/moderation"
                className={`underline hover:text-white ${
                  pathname.startsWith("/community/moderation") ? "font-semibold text-white" : "text-white/75"
                }`}
              >
                Moderasi Komunitas
              </Link>
              <Link
                href="/moderasi"
                className={`underline hover:text-white ${
                  pathname.startsWith("/moderasi") ? "font-semibold text-white" : "text-white/75"
                }`}
              >
                Moderasi Donasi Eksternal
              </Link>
              <Link
                href="/akun"
                className={`underline hover:text-white ${
                  pathname.startsWith("/akun") ? "font-semibold text-white" : "text-white/75"
                }`}
              >
                Dasbor Akun
              </Link>
            </div>
          </div>
        )}

        {isMobileMenuOpen && (
          <div
            id="mobile-menu"
            className="lg:hidden mt-3 p-4 rounded-2xl border border-border bg-white shadow-2xl animate-slide-up text-primary-text max-h-[calc(100dvh-5.5rem)] overflow-y-auto overscroll-contain"
            role="navigation"
            aria-label="Menu mobile"
          >
            <div className="flex flex-col gap-1.5">
              {allMobileNav.map((item) => {
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    className={`min-h-[44px] flex items-center px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#0f3548] text-white"
                        : "text-secondary-text hover:text-primary hover:bg-secondary-background"
                    }`}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    {item.name}
                  </Link>
                );
              })}

              <div className="pt-3 mt-2 border-t border-border flex flex-col gap-2">
                {!authenticated || !user ? (
                  <Link
                    href="/login"
                    className="px-4 py-2.5 rounded-full bg-[#0f3548] text-white text-center text-sm font-medium"
                    onClick={() => setIsMobileMenuOpen(false)}
                  >
                    Masuk / Login →
                  </Link>
                ) : isRegularUser ? (
                  <>
                    <Link
                      href="/akun"
                      className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-sm font-medium"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      Pengguna: {user.displayName} (Dasbor Akun)
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        void logout();
                      }}
                      className="px-4 py-2 rounded-full border border-border text-sm text-secondary-text"
                    >
                      Keluar
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      href="/community/moderation"
                      className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-sm font-medium"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      [{user.role}] Panel Moderasi Komunitas
                    </Link>
                    <Link
                      href="/moderasi"
                      className="px-4 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-sm font-medium"
                      onClick={() => setIsMobileMenuOpen(false)}
                    >
                      [{user.role}] Moderasi Donasi Eksternal
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        void logout();
                      }}
                      className="px-4 py-2 rounded-full border border-border text-sm text-secondary-text"
                    >
                      Keluar
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
