import type { ReactNode } from "react";

/**
 * Pembungkus transisi halaman (`src/app/template.tsx`) tanpa animasi opacity: 0
 * agar snapshot `document.startViewTransition` selalu menangkap rute baru pada opasitas penuh.
 */
export function PageTransitionShell({ children }: { children: ReactNode }) {
  return <div className="min-h-full flex-1 flex flex-col">{children}</div>;
}
