import { ReactNode } from "react";
import { Navigation } from "./Navigation";
import { Footer } from "./Footer";
import { MobileBottomNav } from "./MobileBottomNav";

interface MainLayoutProps {
  children: ReactNode;
  hasHero?: boolean;
}

export function MainLayout({ children, hasHero = false }: MainLayoutProps) {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-full focus:bg-[#0f3548] focus:text-white focus:text-sm focus:font-medium"
      >
        Langsung ke konten utama
      </a>
      <Navigation overlayHero={hasHero} />
      <main id="main-content" className={`flex-1 ${hasHero ? "" : "pt-24"}`} tabIndex={-1}>
        {children}
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
