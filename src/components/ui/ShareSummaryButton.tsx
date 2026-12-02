"use client";

import { useEffect, useRef, useState } from "react";

interface ShareSummaryButtonProps {
  title: string;
  summary: string;
  attribution: string;
  path: string;
  variant?: "light" | "dark";
}

export function ShareSummaryButton({
  title,
  summary,
  attribution,
  path,
  variant = "light",
}: ShareSummaryButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const normalizedPath = path.startsWith("/") ? path : `/${path}`;
    const fullUrl = `${origin}${normalizedPath}`;
    const timestampWib = `${new Date().toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })} WIB`;

    const conciseSummary =
      summary.trim().length > 220 ? `${summary.trim().slice(0, 217)}...` : summary.trim();

    const text = [
      title.trim(),
      conciseSummary,
      `Sumber/Status: ${attribution}`,
      `Diakses: ${timestampWib}`,
      `Tautan: ${fullUrl}`,
    ].join("\n\n");

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      onClick={() => void handleCopy()}
      aria-live="polite"
      className={`min-h-[42px] inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
        variant === "dark"
          ? "border-white/30 bg-white/10 text-white hover:bg-white/20 backdrop-blur-md"
          : "border-border bg-white text-primary hover:bg-secondary-background"
      }`}
    >
      <svg
        className="w-4 h-4 flex-shrink-0"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.75}
          d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
        />
      </svg>
      <span>{copied ? "Ringkasan Tersalin ✓" : "Salin Ringkasan Terverifikasi"}</span>
    </button>
  );
}
