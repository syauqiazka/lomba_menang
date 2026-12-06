"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useAuthSession } from "@/hooks/useAuthSession";
import type {
  CommunityReportCategory,
  CommunityVerificationLabel,
  PublicCommunityReportDTO,
} from "@/types/community";

const CATEGORY_LABEL: Record<CommunityReportCategory, string> = {
  DISASTER_CONDITION: "Kondisi Bencana",
  INFRASTRUCTURE_DAMAGE: "Kerusakan Infrastruktur",
  ROAD_ACCESS: "Kondisi Jalan & Akses",
  EVACUATION_SHELTER: "Evakuasi & Posko",
  COMMUNITY_NEEDS: "Kebutuhan Warga",
  PUBLIC_FACILITY: "Fasilitas Umum",
  VERIFIED_FIELD_UPDATE: "Pembaruan Lapangan",
};

const VERIFICATION_TEXT: Record<CommunityVerificationLabel, { label: string; cls: string }> = {
  AWAITING_REVIEW: { label: "Menunggu Tinjauan", cls: "bg-amber-50 text-amber-900 border-amber-200" },
  UNDER_VERIFICATION: { label: "Dalam Verifikasi", cls: "bg-sky-50 text-sky-900 border-sky-200" },
  CONFIRMED: { label: "Terkonfirmasi", cls: "bg-emerald-50 text-emerald-900 border-emerald-200" },
  PARTIALLY_CONFIRMED: { label: "Terkonfirmasi Sebagian", cls: "bg-teal-50 text-teal-900 border-teal-200" },
  UNCONFIRMED: { label: "Belum Terkonfirmasi", cls: "bg-stone-100 text-stone-800 border-stone-300" },
  REJECTED: { label: "Ditolak", cls: "bg-red-50 text-red-900 border-red-200" },
};

export interface CommunityFeedClientProps {
  initialReports?: PublicCommunityReportDTO[];
}

export function CommunityFeedClient({ initialReports }: CommunityFeedClientProps = {}) {
  const { authenticated } = useAuthSession();
  const skipInitialFetchRef = useRef(initialReports !== undefined);
  const [reports, setReports] = useState<PublicCommunityReportDTO[]>(initialReports ?? []);
  const [loading, setLoading] = useState(initialReports === undefined);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const feedGridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (loading || reports.length === 0) return;
    const grid = feedGridRef.current;
    if (!grid) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const cards = grid.querySelectorAll(".feed-card");
    if (cards.length === 0) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        cards,
        { autoAlpha: 0, y: 16 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "transform,opacity,visibility",
        },
      );
    }, feedGridRef);

    return () => ctx.revert();
  }, [loading, reports.length, categoryFilter, provinceFilter]);

  useEffect(() => {
    if (skipInitialFetchRef.current && !categoryFilter && !provinceFilter.trim()) {
      skipInitialFetchRef.current = false;
      return;
    }
    skipInitialFetchRef.current = false;

    let active = true;
    const qs = new URLSearchParams();
    if (categoryFilter) qs.set("category", categoryFilter);
    if (provinceFilter.trim()) qs.set("province", provinceFilter.trim());

    fetch(`/api/community/reports?${qs.toString()}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ reports?: PublicCommunityReportDTO[] }>) : null))
      .then((data) => {
        if (active && data) setReports(data.reports ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [categoryFilter, provinceFilter]);

  return (
    <div className="space-y-6">
      {/* Distinction Banner: Community vs Official */}
      <section className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 sm:p-5 text-sm text-amber-950">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-semibold">
              Laporan Komunitas (Terpisah dari Data Resmi BNPB, BMKG &amp; PU)
            </p>
            <p className="text-xs text-amber-900 leading-relaxed">
              Seluruh unggahan di bawah merupakan laporan warga yang telah melalui penyaringan keamanan
              dan peninjauan moderator manusia. Laporan komunitas bukan pernyataan resmi instansi pemerintah.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 flex-shrink-0">
            <Link
              href={authenticated ? "/community/create" : "/login?next=/community/create"}
              className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
            >
              {authenticated ? "+ Kirim Laporan Lapangan" : "Masuk untuk Kirim Laporan →"}
            </Link>
            <Link
              href="/community/guidelines"
              className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
            >
              Pedoman Komunitas
            </Link>
          </div>
        </div>
      </section>

      {/* Category Filter Chip Bar & Province Search */}
      <section className="rounded-3xl border border-border bg-white p-5 space-y-4 shadow-[0_1px_4px_rgba(11,13,15,0.04)]" aria-label="Filter laporan komunitas">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Pilih kategori laporan">
            <button
              type="button"
              role="tab"
              aria-selected={categoryFilter === ""}
              onClick={() => setCategoryFilter("")}
              className={`min-h-[38px] rounded-full px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                categoryFilter === ""
                  ? "bg-[#0f3548] text-white shadow-xs"
                  : "border border-border bg-background text-secondary-text hover:text-primary hover:bg-secondary-background"
              }`}
            >
              Semua Kategori
            </button>
            {Object.entries(CATEGORY_LABEL).map(([val, lbl]) => {
              const active = categoryFilter === val;
              return (
                <button
                  key={val}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategoryFilter(val)}
                  className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0f3548] text-white shadow-xs"
                      : "border border-border bg-white text-secondary-text hover:text-primary hover:bg-secondary-background"
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>

          <div className="w-full lg:w-64 flex-shrink-0">
            <label htmlFor="comm-prov" className="sr-only">
              Filter Kode Provinsi (Misal: 11, 32, 53)
            </label>
            <input
              id="comm-prov"
              type="text"
              value={provinceFilter}
              onChange={(e) => setProvinceFilter(e.target.value)}
              placeholder="Kode provinsi (misal: 11, 53)"
              className="min-h-[40px] w-full rounded-full border border-border bg-background px-4 py-2 text-xs sm:text-sm text-primary focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        </div>
      </section>

      {/* Feed */}
      {loading ? (
        <div className="rounded-xl border border-border bg-white p-8 text-center text-sm text-secondary-text">
          Memuat laporan komunitas terverifikasi...
        </div>
      ) : reports.length === 0 ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-white p-8 text-center space-y-3">
            <p className="font-display text-lg font-semibold text-primary">
              Belum Ada Laporan Komunitas yang Dipublikasikan
            </p>
            <p className="text-sm text-secondary-text max-w-xl mx-auto leading-relaxed">
              Demi mencegah disinformasi dan melindungi korban, setiap laporan warga tidak tampil otomatis
              dan wajib melewati verifikasi moderator sebelum dipublikasikan ke umpan ini.
            </p>
            <div className="pt-2">
              <Link
                href="/community/create"
                className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
              >
                Ajukan Laporan Pertama →
              </Link>
            </div>
          </div>

          <aside
            aria-label="Ilustrasi format kartu laporan terverifikasi"
            className="rounded-2xl border border-dashed border-border bg-secondary-background/40 p-5 opacity-90 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-mono uppercase tracking-wider text-secondary-text">
                Contoh Format Kartu Terverifikasi (Ilustrasi — Bukan Data Aktif)
              </span>
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-900">
                Pra-Moderasi + Redaksi UU PDP
              </span>
            </div>
            <div className="rounded-xl bg-white p-4 space-y-2 text-xs">
              <div className="flex flex-wrap gap-1.5">
                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-indigo-900">
                  Laporan Komunitas (Non-Resmi)
                </span>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-teal-900">
                  Terkonfirmasi Sebagian
                </span>
                <span className="rounded-full border border-border bg-secondary-background px-2 py-0.5 text-primary">
                  Kondisi Jalan &amp; Akses
                </span>
              </div>
              <p className="font-display text-base font-semibold text-primary">
                [Contoh Format] Akses jembatan penghubung kecamatan terdampak luapan sungai
              </p>
              <p className="text-secondary-text">
                Lokasi publik hanya ditampilkan hingga tingkat Kab/Kota atau Kelurahan tanpa alamat rumah,
                nomor telepon pribadi, maupun foto wajah korban.
              </p>
            </div>
          </aside>
        </div>
      ) : (
        <div ref={feedGridRef} className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {reports.map((rep) => {
            const verBadge = VERIFICATION_TEXT[rep.verificationLabel];
            return (
              <article
                key={rep.id}
                className="feed-card rounded-xl border border-border bg-white p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-medium text-indigo-900">
                      {rep.sourceBadgeLabel}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 font-medium ${verBadge.cls}`}>
                      {verBadge.label}
                    </span>
                    <span className="rounded-full border border-border bg-secondary-background px-2.5 py-0.5 text-primary">
                      {CATEGORY_LABEL[rep.category]}
                    </span>
                  </div>

                  <h2 className="font-display text-xl font-semibold text-primary">
                    <Link href={`/community/${rep.id}`} className="hover:underline">
                      {rep.title}
                    </Link>
                  </h2>

                  <p className="text-sm text-secondary-text line-clamp-3 leading-relaxed">
                    {rep.description}
                  </p>

                  {rep.correctionNotice && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950">
                      <strong>Catatan Koreksi:</strong> {rep.correctionNotice}
                    </div>
                  )}

                  <dl className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-border/70">
                    <div>
                      <dt className="text-secondary-text">Lokasi Umum</dt>
                      <dd className="font-medium text-primary mt-0.5">{rep.generalLocation}</dd>
                    </div>
                    <div>
                      <dt className="text-secondary-text">Bukti Terlampir</dt>
                      <dd className="font-medium text-primary mt-0.5">
                        {rep.hasApprovedEvidence
                          ? `${rep.approvedEvidenceCount} berkas terverifikasi`
                          : "Belum ada bukti publik"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-secondary-text">Waktu Observasi</dt>
                      <dd className="font-mono text-primary mt-0.5">
                        {rep.observedAt ? new Date(rep.observedAt).toLocaleString("id-ID") : "Tidak dicatat"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-secondary-text">Dipublikasikan</dt>
                      <dd className="font-mono text-primary mt-0.5">
                        {new Date(rep.publishedAt).toLocaleString("id-ID")}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs font-mono text-secondary-text">
                    Diperbarui: {new Date(rep.updatedAt).toLocaleDateString("id-ID")}
                  </span>
                  <Link
                    href={`/community/${rep.id}`}
                    className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-medium text-primary hover:bg-secondary-background"
                  >
                    Lihat Detail &amp; Klaim →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
