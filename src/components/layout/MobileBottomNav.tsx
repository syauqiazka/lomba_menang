"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthSession } from "@/hooks/useAuthSession";

interface BottomNavItem {
  key: string;
  label: string;
  href: string;
  matchPrefixes: string[];
  icon: "home" | "map" | "aid" | "community" | "account";
}

function NavIcon({ kind, active }: { kind: BottomNavItem["icon"]; active: boolean }) {
  const strokeWidth = active ? 2.2 : 1.85;

  switch (kind) {
    case "home":
      return (
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5.5 9.5V20a1 1 0 0 0 1 1h4v-5.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1V21h4a1 1 0 0 0 1-1V9.5" />
        </svg>
      );
    case "map":
      return (
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
          <line x1="9" y1="3" x2="9" y2="18" />
          <line x1="15" y1="6" x2="15" y2="21" />
        </svg>
      );
    case "aid":
      return (
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M16 16h6" />
          <path d="M19 13v6" />
          <path d="M20.4 9.5A8 8 0 0 0 4.5 10.7C3.2 12.1 2.5 14 2.5 16a4.5 4.5 0 0 0 4.5 4.5h6.5" />
          <path d="M8.5 10.5h5" />
          <path d="M8.5 14h4" />
        </svg>
      );
    case "community":
      return (
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V4s-1 1-4 1-5-2-8-2-4 1-4 1z" />
          <line x1="4" y1="22" x2="4" y2="15" />
        </svg>
      );
    case "account":
      return (
        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
  }
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const { authenticated, user } = useAuthSession();

  const isStaff = Boolean(authenticated && user && (user.role === "ADMIN" || user.role === "MODERATOR"));
  const fifthItem: BottomNavItem = isStaff
    ? {
        key: "verify",
        label: "Verifikasi",
        href: "/verifikasi",
        matchPrefixes: ["/verifikasi", "/community/moderation", "/akun"],
        icon: "account",
      }
    : authenticated
      ? {
          key: "account",
          label: "Akun",
          href: "/akun",
          matchPrefixes: ["/akun"],
          icon: "account",
        }
      : {
          key: "login",
          label: "Masuk",
          href: "/login",
          matchPrefixes: ["/login", "/register"],
          icon: "account",
        };

  const items: BottomNavItem[] = [
    {
      key: "home",
      label: "Beranda",
      href: "/",
      matchPrefixes: ["/"],
      icon: "home",
    },
    {
      key: "map",
      label: "Peta",
      href: "/peta",
      matchPrefixes: ["/peta", "/kejadian"],
      icon: "map",
    },
    {
      key: "aid",
      label: "Kebutuhan",
      href: "/kebutuhan",
      matchPrefixes: ["/kebutuhan"],
      icon: "aid",
    },
    {
      key: "community",
      label: "Laporan",
      href: "/community",
      matchPrefixes: ["/community"],
      icon: "community",
    },
    fifthItem,
  ];

  const isActive = (item: BottomNavItem) => {
    if (item.href === "/") return pathname === "/";
    return item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  };

  return (
    <nav
      aria-label="Navigasi bawah seluler"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#faf9f6]/96 backdrop-blur-xl border-t border-border shadow-[0_-6px_24px_rgba(15,53,72,0.08)] pb-safe"
    >
      <div className="mx-auto flex max-w-2xl items-stretch justify-around px-1.5 py-1">
        {items.map((item) => {
          const active = isActive(item);
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex-1 min-h-[54px] flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                active
                  ? "bg-[#0f3548]/10 text-[#0f3548] font-semibold"
                  : "text-secondary-text hover:text-primary hover:bg-secondary-background/60"
              }`}
            >
              <NavIcon kind={item.icon} active={active} />
              <span className="truncate max-w-full leading-tight">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
