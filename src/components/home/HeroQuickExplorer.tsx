"use client";

import { useRef, useState, FormEvent } from "react";
import { useRippleTransition } from "@/components/transition/RippleTransitionProvider";

const PROVINCES = [
  { code: "", label: "Seluruh Indonesia (38 Prov)" },
  { code: "11", label: "Aceh" },
  { code: "12", label: "Sumatera Utara" },
  { code: "32", label: "Jawa Barat" },
  { code: "33", label: "Jawa Tengah" },
  { code: "35", label: "Jawa Timur" },
  { code: "51", label: "Bali" },
  { code: "53", label: "Nusa Tenggara Timur" },
  { code: "72", label: "Sulawesi Tengah" },
  { code: "93", label: "Papua Selatan" },
];

const ACCESS_STATUSES = [
  { value: "", label: "Semua Status Wilayah" },
  { value: "AKSES_TERISOLIR", label: "Akses Terisolir" },
  { value: "DILAPORKAN_BELUM_MENERIMA_BANTUAN", label: "Belum Terima Bantuan" },
  { value: "BELUM_TERVERIFIKASI", label: "Belum Terverifikasi" },
];

const DESTINATIONS = [
  { value: "/peta", label: "Peta Kebencanaan" },
  { value: "/kejadian", label: "Daftar Kejadian & Dampak" },
  { value: "/kebutuhan", label: "Kebutuhan & Bantuan" },
  { value: "/asisten", label: "Asisten Analis AI" },
];

export function HeroQuickExplorer() {
  const { navigateWithRipple } = useRippleTransition();
  const submitBtnRef = useRef<HTMLButtonElement>(null);
  const [provinceCode, setProvinceCode] = useState("");
  const [status, setStatus] = useState("");
  const [targetRoute, setTargetRoute] = useState("/peta");

  function handleNavigate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const rect = submitBtnRef.current?.getBoundingClientRect();
    const origin = rect
      ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
      : null;

    if (targetRoute === "/peta") {
      const qs = new URLSearchParams();
      if (provinceCode) qs.set("prov", provinceCode);
      if (status) qs.set("status", status);
      const query = qs.toString();
      const destUrl = query ? `/peta?${query}` : "/peta";
      navigateWithRipple(destUrl, origin);
      return;
    }
    navigateWithRipple(targetRoute, origin);
  }

  return (
    <form
      onSubmit={handleNavigate}
      aria-label="Navigasi cepat data bencana nasional"
      className="w-full rounded-2xl bg-white/96 backdrop-blur-xl text-primary-text border border-white/80 shadow-[0_20px_50px_rgba(0,0,0,0.3)] p-2.5 sm:p-3"
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12 items-center">
        <div className="min-w-0 lg:col-span-4 px-3 py-1.5 rounded-xl bg-[#f3f7f9] border border-[#d5e2ea]">
          <label
            htmlFor="hero-prov"
            className="block font-mono text-[10px] uppercase tracking-wider text-[#16697a]"
          >
            Wilayah / Provinsi
          </label>
          <select
            id="hero-prov"
            value={provinceCode}
            onChange={(e) => setProvinceCode(e.target.value)}
            className="mt-0.5 w-full bg-transparent text-xs sm:text-sm font-medium text-primary focus:outline-none"
          >
            {PROVINCES.map((p) => (
              <option key={p.code || "all"} value={p.code}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3 px-3 py-1.5 rounded-xl bg-[#f3f7f9] border border-[#d5e2ea]">
          <label
            htmlFor="hero-status"
            className="block font-mono text-[10px] uppercase tracking-wider text-[#16697a]"
          >
            Status Akses
          </label>
          <select
            id="hero-status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="mt-0.5 w-full bg-transparent text-xs sm:text-sm font-medium text-primary focus:outline-none"
          >
            {ACCESS_STATUSES.map((s) => (
              <option key={s.value || "all"} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3 px-3 py-1.5 rounded-xl bg-[#f3f7f9] border border-[#d5e2ea]">
          <label
            htmlFor="hero-dest"
            className="block font-mono text-[10px] uppercase tracking-wider text-[#16697a]"
          >
            Modul Tujuan
          </label>
          <select
            id="hero-dest"
            value={targetRoute}
            onChange={(e) => setTargetRoute(e.target.value)}
            className="mt-0.5 w-full bg-transparent text-xs sm:text-sm font-medium text-primary focus:outline-none"
          >
            {DESTINATIONS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-2">
          <button
            ref={submitBtnRef}
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-[#0f3548] px-4 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-[#16697a] transition-colors cursor-pointer"
          >
            Jelajahi Data →
          </button>
        </div>
      </div>
    </form>
  );
}
