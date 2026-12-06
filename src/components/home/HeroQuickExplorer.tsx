"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightIcon } from "@/components/ui/DirectionIcon";
import { CustomSelect } from "@/components/ui/CustomSelect";

const PROVINCES = [
  { value: "", label: "Seluruh Indonesia (38 Prov)" },
  { value: "11", label: "Aceh" },
  { value: "12", label: "Sumatera Utara" },
  { value: "32", label: "Jawa Barat" },
  { value: "33", label: "Jawa Tengah" },
  { value: "35", label: "Jawa Timur" },
  { value: "51", label: "Bali" },
  { value: "53", label: "Nusa Tenggara Timur" },
  { value: "72", label: "Sulawesi Tengah" },
  { value: "93", label: "Papua Selatan" },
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
  const router = useRouter();
  const [provinceCode, setProvinceCode] = useState("");
  const [status, setStatus] = useState("");
  const [targetRoute, setTargetRoute] = useState("/peta");

  function handleNavigate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (targetRoute === "/peta") {
      const qs = new URLSearchParams();
      if (provinceCode) qs.set("prov", provinceCode);
      if (status) qs.set("status", status);
      const query = qs.toString();
      const destUrl = query ? `/peta?${query}` : "/peta";
      router.push(destUrl);
      return;
    }
    router.push(targetRoute);
  }

  return (
    <form
      onSubmit={handleNavigate}
      aria-label="Navigasi cepat data bencana nasional"
      className="w-full rounded-2xl bg-white/96 backdrop-blur-xl text-primary-text border border-white/80 shadow-[0_20px_50px_rgba(0,0,0,0.3)] p-2.5 sm:p-3"
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-12 lg:gap-0 lg:divide-x lg:divide-border items-center">
        <div className="min-w-0 lg:col-span-4 px-3 py-1.5">
          <label
            htmlFor="hero-prov"
            className="block font-mono text-xs uppercase tracking-wider text-primary"
          >
            Wilayah / Provinsi
          </label>
          <CustomSelect
            id="hero-prov"
            variant="bare"
            menuMinWidth={250}
            ariaLabel="Wilayah atau Provinsi"
            value={provinceCode}
            onChange={setProvinceCode}
            options={PROVINCES}
          />
        </div>

        <div className="lg:col-span-3 px-3 py-1.5">
          <label
            htmlFor="hero-status"
            className="block font-mono text-xs uppercase tracking-wider text-primary"
          >
            Status Akses
          </label>
          <CustomSelect
            id="hero-status"
            variant="bare"
            menuMinWidth={230}
            ariaLabel="Status Akses Wilayah"
            value={status}
            onChange={setStatus}
            options={ACCESS_STATUSES}
          />
        </div>

        <div className="lg:col-span-3 px-3 py-1.5">
          <label
            htmlFor="hero-dest"
            className="block font-mono text-xs uppercase tracking-wider text-primary"
          >
            Modul Tujuan
          </label>
          <CustomSelect
            id="hero-dest"
            variant="bare"
            menuMinWidth={240}
            ariaLabel="Modul Tujuan"
            value={targetRoute}
            onChange={setTargetRoute}
            options={DESTINATIONS}
          />
        </div>

        <div className="lg:col-span-2 lg:pl-3">
          <button
            type="submit"
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0f3548] px-4 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-[#16697a] transition-colors cursor-pointer"
          >
            <span>Jelajahi Data</span>
            <ArrowRightIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </form>
  );
}
