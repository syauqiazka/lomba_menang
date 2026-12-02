"use client";

import { useEffect, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import gsap from "gsap";
import { useAuthSession } from "@/hooks/useAuthSession";
import type {
  ApplicantType,
  CampaignPublicStatus,
  ComplaintCategory,
  PublicCampaignDTO,
  PublicPlatformDTO,
} from "@/types/donation";

const APPLICANT_LABEL: Record<ApplicantType, string> = {
  OFFICIAL_ORGANIZATION: "Organisasi Resmi",
  COMMUNITY_GROUP: "Kelompok Komunitas",
  INDIVIDUAL: "Individu Terverifikasi",
};

const PLATFORM_STATUS_LABEL: Record<string, string> = {
  APPROVED: "Disetujui (Tautan Publik)",
  PENDING_REVIEW: "Menunggu Tinjauan (Kandidat Riset)",
  SUSPENDED: "Ditangguhkan",
  REJECTED: "Ditolak",
  EXPIRED: "Kedaluwarsa",
};

const COMPLAINT_CATEGORIES: Array<{ value: ComplaintCategory; label: string }> = [
  { value: "SUSPECTED_FRAUD", label: "Dugaan Penipuan" },
  { value: "IMPERSONATION", label: "Peniruan Identitas / Organisasi" },
  { value: "MISLEADING_CLAIMS", label: "Klaim Dampak / Progres Menyesatkan" },
  { value: "UNAUTHORIZED_FUNDRAISING", label: "Penggalangan Tanpa Otorisasi" },
  { value: "INCORRECT_DESTINATION", label: "Tautan Tujuan Tidak Sesuai" },
  { value: "PRIVACY_VIOLATION", label: "Pelanggaran Privasi / Data Pribadi" },
];

export function DonationDirectoryClient() {
  const { authenticated } = useAuthSession();
  const [campaigns, setCampaigns] = useState<PublicCampaignDTO[]>([]);
  const [platforms, setPlatforms] = useState<PublicPlatformDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterContext, setFilterContext] = useState("");
  const [filterProvince, setFilterProvince] = useState("");
  const [filterApplicantType, setFilterApplicantType] = useState("");
  const [filterPlatformId, setFilterPlatformId] = useState("");
  const [filterStatus, setFilterStatus] = useState<CampaignPublicStatus | "">("ACTIVE");

  const [pendingExternalCampaign, setPendingExternalCampaign] =
    useState<PublicCampaignDTO | null>(null);
  const [reportingCampaign, setReportingCampaign] = useState<PublicCampaignDTO | null>(null);
  const [reportCategory, setReportCategory] = useState<ComplaintCategory>("SUSPECTED_FRAUD");
  const [reportDescription, setReportDescription] = useState("");
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [submittingReport, setSubmittingReport] = useState(false);
  const campaignGridRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (loading || campaigns.length === 0) return;
    const grid = campaignGridRef.current;
    if (!grid) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const cards = grid.querySelectorAll(".campaign-card");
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
    }, campaignGridRef);

    return () => ctx.revert();
  }, [loading, campaigns.length, filterApplicantType, filterStatus, filterPlatformId]);

  async function fetchDirectory() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filterContext.trim()) qs.set("context", filterContext.trim());
      if (filterProvince.trim()) qs.set("province", filterProvince.trim());
      if (filterApplicantType) qs.set("applicantType", filterApplicantType);
      if (filterPlatformId) qs.set("platformId", filterPlatformId);
      if (filterStatus) qs.set("status", filterStatus);

      const [campRes, platRes] = await Promise.all([
        fetch(`/api/donations/campaigns?${qs.toString()}`, { cache: "no-store" }),
        fetch("/api/donations/platforms", { cache: "no-store" }),
      ]);
      if (campRes.ok) {
        const data = (await campRes.json()) as { campaigns?: PublicCampaignDTO[] };
        setCampaigns(data.campaigns ?? []);
      }
      if (platRes.ok) {
        const data = (await platRes.json()) as { platforms?: PublicPlatformDTO[] };
        setPlatforms(data.platforms ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const qs = new URLSearchParams();
    if (filterContext.trim()) qs.set("context", filterContext.trim());
    if (filterProvince.trim()) qs.set("province", filterProvince.trim());
    if (filterApplicantType) qs.set("applicantType", filterApplicantType);
    if (filterPlatformId) qs.set("platformId", filterPlatformId);
    if (filterStatus) qs.set("status", filterStatus);

    Promise.all([
      fetch(`/api/donations/campaigns?${qs.toString()}`, { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ campaigns?: PublicCampaignDTO[] }>) : null
      ),
      fetch("/api/donations/platforms", { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ platforms?: PublicPlatformDTO[] }>) : null
      ),
    ])
      .then(([campData, platData]) => {
        if (!active) return;
        if (campData) setCampaigns(campData.campaigns ?? []);
        if (platData) setPlatforms(platData.platforms ?? []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterApplicantType, filterPlatformId, filterStatus]);

  function handleFilterSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void fetchDirectory();
  }

  async function handleReportSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reportingCampaign || submittingReport) return;
    setSubmittingReport(true);
    setReportNotice(null);

    try {
      const res = await fetch("/api/donations/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignId: reportingCampaign.id,
          category: reportCategory,
          description: reportDescription.trim(),
        }),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setReportNotice(data.error?.message ?? "Gagal mengirim laporan.");
      } else {
        setReportNotice(
          "Laporan diterima dan dicatat ke antrean moderasi Trust & Safety untuk ditinjau."
        );
        setReportDescription("");
      }
    } catch {
      setReportNotice("Koneksi terputus saat mengirim laporan.");
    } finally {
      setSubmittingReport(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Product Positioning Notice */}
      <section className="rounded-xl border border-primary/25 bg-white p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="font-mono text-xs uppercase tracking-wider text-secondary-text">
              Community Trust &amp; Safety · Ekosistem Donasi Eksternal
            </p>
            <h2 className="font-display text-xl font-semibold text-primary">
              Pemroses Pembayaran Tetap Berada di Luar Bismillah Menang
            </h2>
            <p className="text-sm text-secondary-text leading-relaxed">
              Bismillah Menang membantu masyarakat menemukan dan mengevaluasi kampanye kemanusiaan
              yang telah ditinjau. Kami <strong>tidak menerima, menyimpan, atau menyalurkan dana</strong>,
              tidak menyediakan QRIS/rekening internal, dan tidak menerbitkan kuitansi donasi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 flex-shrink-0">
            <Link
              href={authenticated ? "/bantuan/ajukan-kampanye" : "/login?next=/bantuan/ajukan-kampanye"}
              className="min-h-[44px] inline-flex items-center justify-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90 transition-opacity"
            >
              {authenticated ? "Ajukan Kampanye →" : "Masuk untuk Ajukan Kampanye →"}
            </Link>
            <Link
              href="/bantu"
              className="min-h-[44px] inline-flex items-center justify-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary hover:bg-secondary-background transition-colors"
            >
              Saluran Darurat Resmi
            </Link>
          </div>
        </div>
      </section>

      {/* Applicant Tier Filter Chip Bar (Al-Ihsan Projects Inspired) */}
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter tipe pemohon kampanye">
        {[
          { value: "", label: "Semua Pengaju" },
          { value: "OFFICIAL_ORGANIZATION", label: "Organisasi Resmi" },
          { value: "COMMUNITY_GROUP", label: "Kelompok Komunitas" },
          { value: "INDIVIDUAL", label: "Individu Terverifikasi" },
        ].map((chip) => {
          const active = filterApplicantType === chip.value;
          return (
            <button
              key={chip.value || "ALL"}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilterApplicantType(chip.value)}
              className={`min-h-[40px] rounded-full px-4 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? "bg-[#0f3548] text-white shadow-xs"
                  : "border border-border bg-white text-secondary-text hover:text-primary hover:bg-secondary-background"
              }`}
            >
              {chip.label}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <section className="rounded-xl border border-border bg-white p-5" aria-label="Filter direktori donasi">
        <form onSubmit={handleFilterSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
          <div>
            <label htmlFor="filter-context" className="block text-xs font-medium text-secondary-text mb-1">
              Konteks Bencana
            </label>
            <input
              id="filter-context"
              type="text"
              value={filterContext}
              onChange={(e) => setFilterContext(e.target.value)}
              placeholder="Contoh: Banjir, Gempa"
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-primary"
            />
          </div>
          <div>
            <label htmlFor="filter-province" className="block text-xs font-medium text-secondary-text mb-1">
              Kode Provinsi
            </label>
            <input
              id="filter-province"
              type="text"
              value={filterProvince}
              onChange={(e) => setFilterProvince(e.target.value)}
              placeholder="Misal: 11, 53"
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-primary"
            />
          </div>
          <div>
            <label htmlFor="filter-applicant" className="block text-xs font-medium text-secondary-text mb-1">
              Kategori Pemohon
            </label>
            <select
              id="filter-applicant"
              value={filterApplicantType}
              onChange={(e) => setFilterApplicantType(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-primary"
            >
              <option value="">Semua Pemohon</option>
              <option value="OFFICIAL_ORGANIZATION">Organisasi Resmi</option>
              <option value="COMMUNITY_GROUP">Kelompok Komunitas</option>
              <option value="INDIVIDUAL">Individu Terverifikasi</option>
            </select>
          </div>
          <div>
            <label htmlFor="filter-platform" className="block text-xs font-medium text-secondary-text mb-1">
              Platform Eksternal
            </label>
            <select
              id="filter-platform"
              value={filterPlatformId}
              onChange={(e) => setFilterPlatformId(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-primary"
            >
              <option value="">Semua Platform</option>
              {platforms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-status" className="block text-xs font-medium text-secondary-text mb-1">
              Status Kampanye
            </label>
            <select
              id="filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as CampaignPublicStatus | "")}
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-primary"
            >
              <option value="ACTIVE">Aktif</option>
              <option value="">Semua Status</option>
              <option value="SUSPENDED">Ditangguhkan</option>
              <option value="EXPIRED">Kedaluwarsa</option>
            </select>
          </div>
          <div>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Terapkan Filter
            </button>
          </div>
        </form>
      </section>

      {/* Campaign List */}
      <section aria-label="Daftar kampanye terverifikasi">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="font-display text-2xl font-semibold text-primary">
            Kampanye Kemanusiaan Terverifikasi ({campaigns.length})
          </h3>
        </div>

        {loading ? (
          <div className="rounded-xl border border-border bg-white p-8 text-center text-sm text-secondary-text">
            Memuat direktori kampanye terverifikasi...
          </div>
        ) : campaigns.length === 0 ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-white p-8 text-center space-y-3">
              <p className="font-display text-lg font-semibold text-primary">
                Belum Ada Kampanye Eksternal yang Lolos Verifikasi Penuh
              </p>
              <p className="text-sm text-secondary-text max-w-xl mx-auto leading-relaxed">
                Platform tidak menerbitkan kampanye secara otomatis atau mengarang daftar penggalangan dana.
                Setiap pengajuan wajib melewati verifikasi identitas, relasi penerima manfaat, kelayakan
                hukum PUB Indonesia, dan tinjauan moderator sebelum tampil di sini.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/bantuan/ajukan-kampanye"
                  className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
                >
                  Ajukan Verifikasi Kampanye
                </Link>
                <Link
                  href="/bantu"
                  className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
                >
                  Lihat Saluran Bantuan Instansi Resmi
                </Link>
              </div>
            </div>

            <aside
              aria-label="Ilustrasi format kartu kampanye eksternal terverifikasi"
              className="rounded-2xl border border-dashed border-border bg-secondary-background/40 p-5 opacity-90 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono uppercase tracking-wider text-secondary-text">
                  Contoh Format Kartu Kampanye Eksternal (Ilustrasi — Bukan Data Aktif)
                </span>
                <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-medium text-sky-900">
                  0% Penampungan Dana Internal
                </span>
              </div>
              <div className="rounded-2xl border border-border bg-white p-4 space-y-2 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] text-emerald-800">
                    ACTIVE
                  </span>
                  <span className="rounded-full border border-border bg-secondary-background px-2 py-0.5 text-primary">
                    Organisasi Resmi
                  </span>
                </div>
                <p className="font-display text-base font-semibold text-primary">
                  [Contoh Format] Kampanye Bantuan Logistik Terverifikasi pada Platform Resmi Eksternal
                </p>
                <p className="text-secondary-text">
                  Menampilkan daftar pemeriksaan legalitas PUB yang telah diselesaikan serta tombol pengalihan
                  aman dengan layar konfirmasi eksternal.
                </p>
              </div>
            </aside>
          </div>
        ) : (
          <div ref={campaignGridRef} className="grid gap-5 md:grid-cols-2">
            {campaigns.map((camp) => (
              <article
                key={camp.id}
                className="campaign-card rounded-3xl border border-border bg-white overflow-hidden flex flex-col justify-between shadow-[0_2px_10px_rgba(11,13,15,0.04)] hover:border-primary/35 transition-colors"
              >
                <div>
                  <div className="px-5 py-3 bg-[#ebf3f7] border-b border-border-inner flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-medium ${
                          camp.publicStatus === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-red-50 text-red-800 border border-red-200"
                        }`}
                      >
                        {camp.publicStatus}
                      </span>
                      <span className="rounded-full border border-border bg-white px-2.5 py-0.5 text-primary font-medium">
                        {APPLICANT_LABEL[camp.applicantType]}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-secondary-text">
                      {camp.externalPlatformName}
                    </span>
                  </div>

                  <div className="p-5 sm:p-6 space-y-3">
                    <h4 className="font-display text-xl font-semibold text-primary">
                      {camp.title}
                    </h4>

                    <p className="text-sm text-secondary-text leading-relaxed">{camp.purpose}</p>

                    <dl className="grid grid-cols-2 gap-2 text-xs border-t border-b border-border/70 py-3">
                      <div>
                        <dt className="text-secondary-text">Penyelenggara</dt>
                        <dd className="font-medium text-primary mt-0.5">{camp.organizerDisplayName}</dd>
                      </div>
                      <div>
                        <dt className="text-secondary-text">Lokasi / Konteks</dt>
                        <dd className="font-medium text-primary mt-0.5">
                          {camp.disasterContext}
                          {camp.provinceCode ? ` · Prov. ${camp.provinceCode}` : ""}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-secondary-text">Pemeriksaan Terakhir</dt>
                        <dd className="font-mono text-primary mt-0.5">
                          {new Date(camp.lastCheckedAt).toLocaleDateString("id-ID")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-secondary-text">Berakhir Pada</dt>
                        <dd className="font-mono text-primary mt-0.5">
                          {new Date(camp.expiresAt).toLocaleDateString("id-ID")}
                        </dd>
                      </div>
                    </dl>

                    {/* Claim-specific completed verification checks (no generic "100% verified") */}
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-secondary-text mb-1.5">
                        Pemeriksaan Selesai ({camp.verificationLabels.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {camp.verificationLabels.map((lbl) => (
                          <span
                            key={lbl}
                            className="rounded-md border border-emerald-200 bg-emerald-50/80 px-2 py-0.5 text-[11px] text-emerald-900"
                          >
                            ✓ {lbl}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Optional API-synced financial figures — omitted when API unavailable */}
                    {camp.syncedFinancials && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-xs space-y-1">
                        <div className="font-semibold text-sky-950">
                          Data Tersinkronisasi Resmi ({camp.syncedFinancials.sourceName})
                        </div>
                        <div className="text-sky-900">
                          {typeof camp.syncedFinancials.collectedAmountIdr === "number" && (
                            <span>
                              Terkumpul: Rp{" "}
                              {camp.syncedFinancials.collectedAmountIdr.toLocaleString("id-ID")}
                            </span>
                          )}
                          {typeof camp.syncedFinancials.donorCount === "number" && (
                            <span> · {camp.syncedFinancials.donorCount} donatur</span>
                          )}
                        </div>
                        <div className="text-[11px] text-sky-800">
                          Sinkronisasi: {new Date(camp.syncedFinancials.syncedAt).toLocaleString("id-ID")}
                          {camp.syncedFinancials.isStale ? " (Data berpotensi kedaluwarsa)" : ""}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 sm:px-6 pb-5 flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!camp.actionEnabled}
                    onClick={() => setPendingExternalCampaign(camp)}
                    className={`min-h-[44px] flex-1 rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      camp.actionEnabled
                        ? "bg-[#f5b731] text-[#092230] hover:bg-[#facc15]"
                        : "bg-secondary-background text-secondary-text"
                    }`}
                  >
                    {camp.actionEnabled
                      ? "Donasi melalui platform eksternal →"
                      : `Tautan Dinonaktifkan (${camp.publicStatus})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportingCampaign(camp);
                      setReportNotice(null);
                    }}
                    className="min-h-[44px] rounded-full border border-border bg-white px-4 py-2 text-xs font-medium text-secondary-text hover:text-primary cursor-pointer"
                  >
                    Laporkan
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* External Fundraising Platform Directory */}
      <section aria-label="Registri platform penggalangan dana eksternal">
        <h3 className="font-display text-2xl font-semibold text-primary mb-2">
          Direktori &amp; Status Evaluasi Platform Eksternal
        </h3>
        <p className="text-sm text-secondary-text mb-4">
          Keberadaan suatu platform dalam daftar riset tidak berarti kemitraan resmi atau ketersediaan API.
          Hanya platform berstatus <strong>APPROVED</strong> yang diizinkan untuk tautan donasi publik.
        </p>
        <div className="table-container bg-white overflow-x-auto">
          <table>
            <thead>
              <tr>
                <th>Platform &amp; Domain</th>
                <th>Operator Hukum</th>
                <th>Status Evaluasi</th>
                <th>Ketersediaan &amp; Otorisasi API</th>
                <th>Status Kemitraan</th>
              </tr>
            </thead>
            <tbody>
              {platforms.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div className="font-semibold text-primary">{p.name}</div>
                    <div className="font-mono text-xs text-secondary-text">{p.officialDomain}</div>
                  </td>
                  <td className="text-xs text-secondary-text max-w-xs">{p.legalOperator}</td>
                  <td>
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        p.verificationStatus === "APPROVED"
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {PLATFORM_STATUS_LABEL[p.verificationStatus] ?? p.verificationStatus}
                    </span>
                  </td>
                  <td className="text-xs">
                    <div>API: {p.apiAvailability}</div>
                    <div className="text-secondary-text">Otorisasi: {p.apiAuthorizationStatus}</div>
                  </td>
                  <td className="font-mono text-xs text-secondary-text">{p.partnershipStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* External Departure Disclosure Modal */}
      {pendingExternalCampaign && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="external-leave-title">
          <div className="modal-content max-w-lg space-y-4">
            <h3 id="external-leave-title" className="font-display text-xl font-bold text-primary">
              Anda Akan Meninggalkan Bismillah Menang
            </h3>
            <p className="text-sm text-primary-text leading-relaxed">
              You are leaving Bismillah Menang and will continue to the external fundraising platform.
              Payment processing, donation collection, donation receipts, refunds, and fund distribution
              are handled by the external platform or campaign organizer, according to their applicable terms.
            </p>
            <div className="rounded-lg border border-border bg-secondary-background/60 p-3 text-xs space-y-1">
              <div>
                <strong>Platform Tujuan:</strong> {pendingExternalCampaign.externalPlatformName} (
                <code className="font-mono">{pendingExternalCampaign.externalPlatformDomain}</code>)
              </div>
              <div className="break-all">
                <strong>URL:</strong>{" "}
                <code className="font-mono">{pendingExternalCampaign.externalCampaignUrl}</code>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingExternalCampaign(null)}
                className="min-h-[44px] rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
              >
                Batal
              </button>
              <a
                href={pendingExternalCampaign.externalCampaignUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setPendingExternalCampaign(null)}
                className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white hover:opacity-90"
              >
                Lanjutkan ke Platform Eksternal →
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Public Campaign Complaint Modal */}
      {reportingCampaign && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="report-campaign-title">
          <div className="modal-content max-w-lg space-y-4">
            <h3 id="report-campaign-title" className="font-display text-xl font-bold text-primary">
              Laporkan Kampanye: {reportingCampaign.title}
            </h3>
            <form onSubmit={handleReportSubmit} className="space-y-3">
              <div>
                <label htmlFor="report-category" className="block text-xs font-medium text-secondary-text mb-1">
                  Kategori Pelanggaran
                </label>
                <select
                  id="report-category"
                  value={reportCategory}
                  onChange={(e) => setReportCategory(e.target.value as ComplaintCategory)}
                  className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                >
                  {COMPLAINT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="report-desc" className="block text-xs font-medium text-secondary-text mb-1">
                  Uraian Bukti / Kekhawatiran
                </label>
                <textarea
                  id="report-desc"
                  required
                  minLength={10}
                  maxLength={1500}
                  rows={4}
                  value={reportDescription}
                  onChange={(e) => setReportDescription(e.target.value)}
                  placeholder="Jelaskan dugaan penipuan, tautan tidak sesuai, klaim menyesatkan, atau pelanggaran privasi..."
                  className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
              {reportNotice && (
                <p className="rounded-lg border border-border bg-secondary-background p-2.5 text-xs text-primary">
                  {reportNotice}
                </p>
              )}
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setReportingCampaign(null)}
                  className="min-h-[44px] rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
                >
                  {submittingReport ? "Mengirim..." : "Kirim Laporan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
