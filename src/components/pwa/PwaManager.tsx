"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_STORAGE_KEY = "resqmap_pwa_install_dismissed";

export function PwaManager() {
  const [isOffline, setIsOffline] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [promptDismissed, setPromptDismissed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    Promise.resolve().then(() => {
      if (cancelled) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setIsOffline(true);
      }
      try {
        if (window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === "1") {
          setPromptDismissed(true);
        }
      } catch {
        // Ignore private browsing storage restrictions
      }
    });

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    if (
      typeof navigator !== "undefined" &&
      "serviceWorker" in navigator &&
      (window.location.protocol === "https:" || window.location.hostname === "localhost")
    ) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Silent fail on unsupported environments; browsing continues normally
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstallPrompt(null);
      } else {
        setPromptDismissed(true);
      }
    } catch {
      setPromptDismissed(true);
    }
  };

  const handleDismiss = () => {
    setPromptDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage error
    }
  };

  return (
    <>
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[4.5rem] lg:bottom-4 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md z-50 rounded-2xl border border-amber-300 bg-[#fffbeb] px-4 py-3 text-xs text-amber-950 shadow-lg"
        >
          <p className="font-semibold">Koneksi internet terputus</p>
          <p className="mt-0.5 leading-snug">
            Menampilkan halaman publik dari cache jika tersedia. Pengiriman laporan dan verifikasi
            memerlukan koneksi internet aktif.
          </p>
        </div>
      )}

      {!isOffline && installPrompt && !promptDismissed && (
        <aside
          aria-label="Opsi pasang aplikasi web ResQMap"
          className="fixed bottom-[4.5rem] lg:bottom-4 right-3 left-3 sm:left-auto sm:max-w-sm z-40 rounded-2xl border border-border bg-[#faf9f6]/96 backdrop-blur-md px-4 py-3 shadow-[0_12px_32px_rgba(15,53,72,0.16)] flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <p className="text-xs font-semibold text-primary">Akses cepat di layar utama</p>
            <p className="text-xs text-secondary-text">Opsional — tetap berfungsi penuh di browser.</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[38px] rounded-full px-2.5 text-xs font-medium text-secondary-text hover:text-primary cursor-pointer"
            >
              Nanti
            </button>
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="min-h-[38px] rounded-full bg-[#0f3548] px-3.5 text-xs font-semibold text-white hover:bg-[#16697a] cursor-pointer"
            >
              Pasang
            </button>
          </div>
        </aside>
      )}
    </>
  );
}
