"use client";

import { useEffect, useRef, useState, FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { notifyAuthChanged, useAuthSession } from "@/hooks/useAuthSession";
import { useOverlayScrollLock } from "@/hooks/useOverlayScrollLock";
import { CustomSelect } from "@/components/ui/CustomSelect";
import type {
  AccountEnforcementAction,
  CommunityAbuseCategory,
  CommunityClaimStatus,
  CommunityEvidenceRecord,
  CommunityModerationOverviewDTO,
  CommunityModerationStatus,
  CommunityReportCategory,
  SafetyRiskLevel,
} from "@/types/community";

type ModTab =
  | "PENDING"
  | "RESTRICTED"
  | "UNDER_REVIEW"
  | "NEEDS_INFO"
  | "PUBLISHED"
  | "APPEALS"
  | "ABUSE"
  | "METRICS"
  | "AUDIT";

export function CommunityModerationClient() {
  const { loading: sessionLoading, authenticated, user, logout, refresh } = useAuthSession();
  const role = authenticated && user ? user.role : null;
  const [nameInput, setNameInput] = useState("");
  const [roleInput, setRoleInput] = useState<"MODERATOR" | "ADMIN">("MODERATOR");
  const [keyInput, setKeyInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [overview, setOverview] = useState<CommunityModerationOverviewDTO | null>(null);
  const [activeTab, setActiveTab] = useState<ModTab>("PENDING");
  const [catFilter, setCatFilter] = useState("");
  const [riskFilter, setRiskFilter] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const [reasonByReport, setReasonByReport] = useState<Record<string, string>>({});
  const [notesByReport, setNotesByReport] = useState<Record<string, string>>({});
  const [selectedEvidence, setSelectedEvidence] = useState<CommunityEvidenceRecord | null>(null);
  const [evidenceRevealed, setEvidenceRevealed] = useState(false);

  const evidenceBackdropRef = useRef<HTMLDivElement | null>(null);
  const evidenceModalScrollRef = useRef<HTMLDivElement | null>(null);

  useOverlayScrollLock({
    isOpen: Boolean(selectedEvidence),
    scrollContainerRef: evidenceModalScrollRef,
    backdropRef: evidenceBackdropRef,
    onClose: () => {
      setSelectedEvidence(null);
      setEvidenceRevealed(false);
    },
  });

  const tabContentRef = useRef<HTMLDivElement | null>(null);
  const isFirstTabRender = useRef(true);

  useEffect(() => {
    if (!selectedEvidence) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectedEvidence(null);
        setEvidenceRevealed(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedEvidence]);

  useEffect(() => {
    if (!overview) return;
    if (isFirstTabRender.current) {
      isFirstTabRender.current = false;
      return;
    }
    const container = tabContentRef.current;
    if (!container) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const tween = gsap.fromTo(
      container,
      { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.25, ease: "power2.out", clearProps: "transform,opacity,visibility" }
    );
    return () => {
      tween.kill();
    };
  }, [activeTab, overview]);

  async function refreshOverview(cat = catFilter, risk = riskFilter) {
    await refresh();
    const qs = new URLSearchParams();
    if (cat) qs.set("category", cat);
    if (risk) qs.set("riskLevel", risk);
    const ovRes = await fetch(`/api/community/moderation/overview?${qs.toString()}`, {
      cache: "no-store",
    });
    if (ovRes.ok) {
      setOverview((await ovRes.json()) as CommunityModerationOverviewDTO);
    }
  }

  useEffect(() => {
    if (role !== "MODERATOR" && role !== "ADMIN") return;
    let active = true;
    const qs = new URLSearchParams();
    if (catFilter) qs.set("category", catFilter);
    if (riskFilter) qs.set("riskLevel", riskFilter);

    fetch(`/api/community/moderation/overview?${qs.toString()}`, { cache: "no-store" })
      .then((ovRes) => (ovRes.ok ? (ovRes.json() as Promise<CommunityModerationOverviewDTO>) : null))
      .then((data) => {
        if (active && data) setOverview(data);
      });

    return () => {
      active = false;
    };
  }, [role, catFilter, riskFilter]);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: nameInput, role: roleInput, accessKey: keyInput }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setAuthError(data.error?.message ?? "Autentikasi gagal.");
      return;
    }
    setKeyInput("");
    notifyAuthChanged();
    await refreshOverview();
  }

  async function decideReport(reportId: string, nextStatus: CommunityModerationStatus) {
    setNotice(null);
    const reason =
      reasonByReport[reportId]?.trim() ||
      (nextStatus === "APPROVED"
        ? "Laporan lapangan memenuhi bukti dan kebijakan privasi."
        : nextStatus === "UNDER_REVIEW"
          ? "Laporan sedang ditinjau oleh moderator."
          : nextStatus === "NEEDS_MORE_INFORMATION"
            ? "Diperlukan bukti tambahan sebelum publikasi."
            : "Ditolak berdasarkan kebijakan keamanan komunitas.");

    const res = await fetch(`/api/community/moderation/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "DECIDE_STATUS",
        nextStatus,
        reason,
        internalNotes: notesByReport[reportId]?.trim() || undefined,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setNotice(res.ok ? `Status laporan diubah menjadi ${nextStatus}.` : data.error?.message ?? "Gagal.");
    await refreshOverview();
  }

  async function verifyClaim(reportId: string, claimId: string, status: CommunityClaimStatus) {
    setNotice(null);
    const res = await fetch(`/api/community/moderation/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "VERIFY_CLAIM",
        claimId,
        status,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setNotice(res.ok ? `Klaim diperbarui: ${status}.` : data.error?.message ?? "Gagal memverifikasi klaim.");
    await refreshOverview();
  }

  async function enforceUser(
    targetUserId: string,
    action: AccountEnforcementAction,
    violationCategory: CommunityAbuseCategory
  ) {
    setNotice(null);
    const res = await fetch("/api/community/moderation/enforcement", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        targetUserId,
        action,
        violationCategory,
        reason: `Penindakan proporsional melalui tinjauan moderator (${action}).`,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setNotice(res.ok ? `Penindakan akun (${action}) dicatat.` : data.error?.message ?? "Gagal.");
    await refreshOverview();
  }

  if (sessionLoading) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
        Memeriksa peran sesi...
      </div>
    );
  }

  if (authenticated && user && user.role === "APPLICANT") {
    return (
      <div className="rounded-xl border border-amber-300 bg-white p-8 max-w-xl mx-auto space-y-4">
        <span className="inline-block rounded-full bg-amber-50 border border-amber-200 px-3 py-0.5 text-xs font-medium text-amber-900">
          Akses Khusus Moderator &amp; Admin
        </span>
        <h2 className="font-display text-2xl font-bold text-primary">
          Anda Sedang Masuk sebagai Pengguna Biasa
        </h2>
        <p className="text-sm text-secondary-text leading-relaxed">
          Akun <strong>{user.displayName}</strong> berperan sebagai <strong>Pengguna Biasa</strong>.
          Dashboard moderasi komunitas, bukti privat pelapor lain, dan catatan internal hanya dapat
          dibuka oleh Moderator atau Administrator.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-2">
          <Link
            href="/akun"
            className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
          >
            Kembali ke Dasbor Pengguna →
          </Link>
          <button
            type="button"
            onClick={async () => {
              await logout();
              setOverview(null);
            }}
            className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-600 hover:border-red-600 hover:text-white transition-colors cursor-pointer"
          >
            Keluar &amp; Masuk sebagai Staff
          </button>
        </div>
      </div>
    );
  }

  if (role !== "MODERATOR" && role !== "ADMIN") {
    return (
      <div className="rounded-xl border border-border bg-white p-6 max-w-lg mx-auto space-y-4">
        <h2 className="font-display text-xl font-semibold text-primary">
          Autentikasi Moderator Komunitas
        </h2>
        <p className="text-xs text-secondary-text">
          Akses antrean laporan tertunda, antrean terbatas penggalangan dana, bukti privat, banding,
          dan catatan moderasi internal dibatasi untuk peran <strong>MODERATOR</strong> dan{" "}
          <strong>ADMIN</strong>.
        </p>
        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="text"
            required
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Nama Moderator / Admin"
            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
          />
          <CustomSelect
            ariaLabel="Peran Moderasi"
            value={roleInput}
            onChange={(val) => setRoleInput(val as "MODERATOR" | "ADMIN")}
            options={[
              { value: "MODERATOR", label: "MODERATOR" },
              { value: "ADMIN", label: "ADMIN" },
            ]}
          />
          <input
            type="password"
            required
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="Kunci akses server"
            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
          />
          {authError && <p className="text-xs text-red-700">{authError}</p>}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
          >
            Masuk Dashboard Moderasi Komunitas
          </button>
        </form>
      </div>
    );
  }

  const currentQueue =
    overview &&
    (activeTab === "PENDING"
      ? overview.pendingQueue
      : activeTab === "RESTRICTED"
        ? overview.restrictedFundraisingQueue
        : activeTab === "UNDER_REVIEW"
          ? overview.underReviewQueue
          : activeTab === "NEEDS_INFO"
            ? overview.needsMoreInfoQueue
            : activeTab === "PUBLISHED"
              ? overview.publishedAndCorrectedQueue
              : []);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span>
            Peran: <strong className="font-mono text-primary">{role}</strong>
          </span>
          <CustomSelect
            variant="compact"
            ariaLabel="Filter kategori moderasi"
            className="w-auto min-w-[180px]"
            value={catFilter}
            onChange={(val) => setCatFilter(val as CommunityReportCategory | "")}
            options={[
              { value: "", label: "Semua Kategori" },
              { value: "DISASTER_CONDITION", label: "Kondisi Bencana" },
              { value: "INFRASTRUCTURE_DAMAGE", label: "Kerusakan Infrastruktur" },
              { value: "ROAD_ACCESS", label: "Akses Jalan" },
              { value: "EVACUATION_SHELTER", label: "Evakuasi & Posko" },
              { value: "COMMUNITY_NEEDS", label: "Kebutuhan Warga" },
            ]}
          />
          <CustomSelect
            variant="compact"
            ariaLabel="Filter risiko moderasi"
            className="w-auto min-w-[140px]"
            value={riskFilter}
            onChange={(val) => setRiskFilter(val as SafetyRiskLevel | "")}
            options={[
              { value: "", label: "Semua Risiko" },
              { value: "LOW", label: "LOW" },
              { value: "MEDIUM", label: "MEDIUM" },
              { value: "HIGH", label: "HIGH" },
              { value: "CRITICAL", label: "CRITICAL" },
            ]}
          />
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            setOverview(null);
          }}
          className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-600 hover:border-red-600 hover:text-white transition-colors cursor-pointer"
        >
          Keluar
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border border-primary/30 bg-white p-3 text-xs text-primary">
          {notice}
        </div>
      )}

      {overview && (
        <div className="flex overflow-x-auto gap-2 pb-1.5" role="tablist" aria-label="Antrean moderasi komunitas">
          {(
            [
              ["PENDING", "Tertunda", overview.pendingQueue.length],
              ["RESTRICTED", "Terbatas Donasi", overview.restrictedFundraisingQueue.length],
              ["UNDER_REVIEW", "Ditinjau", overview.underReviewQueue.length],
              ["NEEDS_INFO", "Perlu Info", overview.needsMoreInfoQueue.length],
              ["PUBLISHED", "Terbit/Dikoreksi", overview.publishedAndCorrectedQueue.length],
              ["APPEALS", "Banding", overview.appeals.length],
              ["ABUSE", "Pelanggaran", overview.abuseReports.length],
              ["METRICS", "Metrik Kualitas", null],
              ["AUDIT", "Log Audit", overview.auditTrail.length],
            ] as Array<[ModTab, string, number | null]>
          ).map(([id, label, count]) => {
            const isActive = activeTab === id;
            const isUrgentRestricted = id === "RESTRICTED" && (count ?? 0) > 0;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(id)}
                className={`min-h-[40px] flex-shrink-0 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  isActive
                    ? isUrgentRestricted
                      ? "border-red-700 bg-red-700 text-white"
                      : "border-[#0f3548] bg-[#0f3548] text-white"
                    : isUrgentRestricted
                      ? "border-red-300 bg-red-50 text-red-900 hover:bg-red-100"
                      : "border-border bg-white text-primary hover:bg-secondary-background"
                }`}
              >
                <span>{label}</span>
                {count !== null && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] leading-none ${
                      isActive
                        ? "bg-white/20 text-white"
                        : isUrgentRestricted
                          ? "bg-red-700 text-white"
                          : "bg-secondary-background text-primary"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div ref={tabContentRef} className="space-y-4">
      {overview && currentQueue && currentQueue.length >= 0 && ["PENDING", "RESTRICTED", "UNDER_REVIEW", "NEEDS_INFO", "PUBLISHED"].includes(activeTab) && (
        <div className="space-y-4">
          {currentQueue.length === 0 ? (
            <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
              Tidak ada laporan pada antrean ini.
            </div>
          ) : (
            currentQueue.map((rep) => {
              const checks = overview.safetyChecksByReport[rep.id] ?? [];
              const claims = overview.claimsByReport[rep.id] ?? [];
              const evs = overview.evidenceByReport[rep.id] ?? [];
              return (
                <div key={rep.id} className="rounded-xl border border-border bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs font-mono text-secondary-text">
                        {rep.id} | {rep.category} | Risiko: <strong>{rep.overallRiskLevel}</strong> | Status:{" "}
                        <strong>{rep.moderationStatus}</strong>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-primary mt-0.5">
                        {rep.title}
                      </h3>
                      <p className="text-xs text-secondary-text">
                        {rep.regencyName}, {rep.provinceName} — Pengirim ID: {rep.submitterUserId}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {!rep.restrictedQueue && (
                        <button
                          type="button"
                          onClick={() => void decideReport(rep.id, "APPROVED")}
                          className="min-h-[44px] rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white"
                        >
                          Setujui &amp; Publikasikan
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void decideReport(rep.id, "UNDER_REVIEW")}
                        className="min-h-[44px] rounded-lg border border-border bg-white px-3 py-1.5 text-xs"
                      >
                        Tinjau
                      </button>
                      <button
                        type="button"
                        onClick={() => void decideReport(rep.id, "NEEDS_MORE_INFORMATION")}
                        className="min-h-[44px] rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs text-amber-900"
                      >
                        Minta Info
                      </button>
                      <button
                        type="button"
                        onClick={() => void decideReport(rep.id, "REJECTED")}
                        className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs text-red-900"
                      >
                        Tolak
                      </button>
                    </div>
                  </div>

                  <p className="text-sm text-primary-text bg-[#faf9f5] p-3 rounded-lg border border-border/70">
                    {rep.description}
                  </p>

                  {/* Safety Checks */}
                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    {checks.map((c) => (
                      <div key={c.id} className="rounded border border-border/80 p-2">
                        <strong>{c.checkName}:</strong> {c.result} ({c.riskLevel}) — {c.reasonSummary}
                      </div>
                    ))}
                  </div>

                  {/* Claim-by-claim verification */}
                  <div className="space-y-1.5 text-xs">
                    <strong>Verifikasi per Klaim:</strong>
                    {claims.map((cl) => (
                      <div key={cl.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/70 p-2">
                        <span>
                          {cl.claimText} (<code className="font-mono">{cl.status}</code>)
                        </span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => void verifyClaim(rep.id, cl.id, "CONFIRMED")}
                            className="rounded border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px]"
                          >
                            Konfirmasi
                          </button>
                          <button
                            type="button"
                            onClick={() => void verifyClaim(rep.id, cl.id, "FALSE")}
                            className="rounded border border-red-300 bg-red-50 px-2 py-1 text-[11px]"
                          >
                            Palsu
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Private Evidence with Privacy-Blur Viewer */}
                  <div className="text-xs flex flex-wrap items-center gap-2">
                    <strong>Bukti Privat ({evs.length}):</strong>
                    {evs.length === 0 ? (
                      <span className="text-secondary-text">Tidak ada lampiran.</span>
                    ) : (
                      evs.map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            setSelectedEvidence(ev);
                            setEvidenceRevealed(false);
                          }}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-medium transition-colors cursor-pointer ${
                            ev.hasQrisMarker || ev.privacyRedactionRequired
                              ? "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
                              : "border-border bg-secondary-background/60 text-primary hover:bg-secondary-background"
                          }`}
                        >
                          <span>{ev.mimeType.startsWith("image/") ? "🖼" : "📄"}</span>
                          <span>{ev.originalFilename}</span>
                          {ev.privacyRedactionRequired && (
                            <span className="rounded bg-amber-200/80 px-1 font-mono text-[10px]">
                              UU PDP
                            </span>
                          )}
                          {ev.hasQrisMarker && (
                            <span className="rounded bg-red-200 px-1 font-mono text-[10px] text-red-950">
                              QRIS
                            </span>
                          )}
                        </button>
                      ))
                    )}
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2 text-xs">
                    <input
                      type="text"
                      value={reasonByReport[rep.id] ?? ""}
                      onChange={(e) =>
                        setReasonByReport((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder="Alasan wajib (tampil di linimasa publik)"
                      className="min-h-[40px] rounded border border-border px-2.5 py-1"
                    />
                    <input
                      type="text"
                      value={notesByReport[rep.id] ?? ""}
                      onChange={(e) =>
                        setNotesByReport((prev) => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      placeholder="Catatan internal moderator (privat)"
                      className="min-h-[40px] rounded border border-border px-2.5 py-1"
                    />
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1 text-xs">
                    <button
                      type="button"
                      onClick={() => void enforceUser(rep.submitterUserId, "WARNING", "PERSONAL_FUNDRAISING")}
                      className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-amber-900"
                    >
                      Beri Peringatan Akun
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void enforceUser(rep.submitterUserId, "TEMPORARY_SUSPENSION", "DELIBERATE_MISINFORMATION")
                      }
                      className="rounded border border-red-300 bg-red-50 px-2.5 py-1 text-red-900"
                    >
                      Tangguhkan Sementara (72j)
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {overview && activeTab === "APPEALS" && (
        <div className="space-y-3">
          {overview.appeals.length === 0 ? (
            <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
              Belum ada pengajuan banding.
            </div>
          ) : (
            overview.appeals.map((a) => (
              <div key={a.id} className="rounded-xl border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-primary">
                    Laporan {a.reportId} ({a.status})
                  </div>
                  <div className="text-secondary-text mt-0.5">{a.reason}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/community/moderation/appeals/${a.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          status: "ACCEPTED",
                          decisionNotes: "Banding diterima untuk peninjauan ulang moderator.",
                        }),
                      });
                      await refreshOverview();
                    }}
                    className="min-h-[44px] rounded-lg bg-emerald-700 px-3 py-1.5 text-white"
                  >
                    Terima Banding
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/community/moderation/appeals/${a.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          status: "REJECTED",
                          decisionNotes: "Keputusan sebelumnya dipertahankan berdasarkan bukti.",
                        }),
                      });
                      await refreshOverview();
                    }}
                    className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-red-900"
                  >
                    Tolak Banding
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {overview && activeTab === "ABUSE" && (
        <div className="space-y-3">
          {overview.abuseReports.length === 0 ? (
            <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
              Belum ada laporan pelanggaran.
            </div>
          ) : (
            overview.abuseReports.map((ab) => (
              <div key={ab.id} className="rounded-xl border border-border bg-white p-4 flex flex-wrap justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-primary">
                    {ab.category} — Laporan {ab.reportId} ({ab.status})
                  </div>
                  <div className="text-secondary-text mt-0.5">{ab.description}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/community/moderation/abuse/${ab.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          status: "RESOLVED_VALID",
                          resolutionNotes: "Pelanggaran terkonfirmasi; laporan ditandai.",
                          flagOrArchiveReport: true,
                        }),
                      });
                      await refreshOverview();
                    }}
                    className="min-h-[44px] rounded-lg bg-red-700 px-3 py-1.5 text-white"
                  >
                    Valid &amp; Tandai Konten
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/community/moderation/abuse/${ab.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          status: "DISMISSED",
                          resolutionNotes: "Tidak ditemukan pelanggaran.",
                        }),
                      });
                      await refreshOverview();
                    }}
                    className="min-h-[44px] rounded-lg border border-border px-3 py-1.5"
                  >
                    Tolak Laporan
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {overview && activeTab === "METRICS" && (
        <div className="rounded-xl border border-border bg-white p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-primary">
            Metrik Kualitas Trust &amp; Safety (Non-Popularitas)
          </h2>
          <dl className="grid gap-4 sm:grid-cols-3 text-xs">
            <div className="rounded-lg border border-border p-3">
              <dt className="text-secondary-text">Total / Disetujui</dt>
              <dd className="text-xl font-bold text-primary mt-1">
                {overview.metrics.approvedReports} / {overview.metrics.totalReports}
              </dd>
            </div>
            <div className="rounded-lg border border-border p-3">
              <dt className="text-secondary-text">Kelengkapan Bukti / Referensi</dt>
              <dd className="text-xl font-bold text-primary mt-1">
                {overview.metrics.evidenceCoveragePct}%
              </dd>
            </div>
            <div className="rounded-lg border border-border p-3">
              <dt className="text-secondary-text">Rata-rata Respons Moderasi</dt>
              <dd className="text-xl font-bold text-primary mt-1">
                {overview.metrics.avgModerationResponseMinutes !== null
                  ? `${overview.metrics.avgModerationResponseMinutes} mnt`
                  : "-"}
              </dd>
            </div>
            <div className="rounded-lg border border-border p-3">
              <dt className="text-secondary-text">Ditahan Pelanggaran Donasi</dt>
              <dd className="text-xl font-bold text-primary mt-1">
                {overview.metrics.fundraisingRejectionsOrFlags}
              </dd>
            </div>
            <div className="rounded-lg border border-border p-3">
              <dt className="text-secondary-text">Temuan Privasi (UU PDP)</dt>
              <dd className="text-xl font-bold text-primary mt-1">
                {overview.metrics.privacyViolationFlags}
              </dd>
            </div>
            <div className="rounded-lg border border-border p-3">
              <dt className="text-secondary-text">Koreksi Pasca-Publikasi / Duplikat</dt>
              <dd className="text-xl font-bold text-primary mt-1">
                {overview.metrics.postPublicationCorrections} / {overview.metrics.duplicateReportRatePct}%
              </dd>
            </div>
          </dl>
        </div>
      )}

      {overview && activeTab === "AUDIT" && (
        <div className="rounded-xl border border-border bg-white p-5 text-xs space-y-2 max-h-96 overflow-y-auto">
          {overview.auditTrail.map((ev) => (
            <div key={ev.id} className="border-b border-border/60 pb-2">
              <span className="font-mono text-secondary-text">{ev.createdAt}</span> —{" "}
              <strong>{ev.action}</strong> ({ev.moderatorRole}: {ev.moderatorId}) — {ev.reason}
            </div>
          ))}
        </div>
      )}
      </div>

      {/* Privacy-Blur Evidence Inspection Modal */}
      {selectedEvidence && (
        <div
          ref={evidenceBackdropRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="evidence-modal-title"
          className="fixed inset-0 z-50 bg-[#071a26]/75 backdrop-blur-xs touch-none overscroll-none flex items-center justify-center p-4"
        >
          <div
            ref={evidenceModalScrollRef}
            className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto overscroll-contain rounded-3xl border border-border bg-white p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-accent">
                  Penampil Bukti Privat Moderator | UU PDP 27/2022
                </p>
                <h3 id="evidence-modal-title" className="font-display text-lg font-semibold text-primary mt-0.5">
                  {selectedEvidence.originalFilename}
                </h3>
                <p className="text-xs text-secondary-text mt-0.5">
                  {selectedEvidence.mimeType} | {(selectedEvidence.sizeBytes / 1024).toFixed(1)} KB |
                  ID: <code className="font-mono">{selectedEvidence.id}</code>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedEvidence(null);
                  setEvidenceRevealed(false);
                }}
                aria-label="Tutup penampil bukti"
                className="min-h-[38px] min-w-[38px] rounded-full border border-border text-sm font-medium text-primary hover:bg-secondary-background cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap gap-2 text-[11px] font-mono">
              <span
                className={`rounded-full border px-2.5 py-0.5 ${
                  selectedEvidence.hasQrisMarker
                    ? "border-red-300 bg-red-50 text-red-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                QRIS: {selectedEvidence.hasQrisMarker ? "TERDETEKSI" : "Tidak terdeteksi"}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 ${
                  selectedEvidence.privacyRedactionRequired
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                Redaksi Privasi: {selectedEvidence.privacyRedactionRequired ? "WAJIB" : "Normal"}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 ${
                  selectedEvidence.isDuplicateImage
                    ? "border-orange-300 bg-orange-50 text-orange-900"
                    : "border-border bg-secondary-background text-primary"
                }`}
              >
                Duplikat Hash: {selectedEvidence.isDuplicateImage ? "YA" : "Tidak"}
              </span>
            </div>

            <div className="rounded-xl border border-border bg-[#faf9f5] p-3 text-xs text-primary-text">
              <strong>Ringkasan Keamanan:</strong> {selectedEvidence.safetySummary}
            </div>

            {selectedEvidence.mimeType.startsWith("image/") ? (
              <div className="relative h-72 sm:h-80 w-full rounded-2xl overflow-hidden border border-border bg-[#092230]">
                <Image
                  src={`/api/community/evidence/${encodeURIComponent(selectedEvidence.id)}`}
                  alt={`Bukti privat ${selectedEvidence.originalFilename}`}
                  fill
                  unoptimized
                  className={`object-contain transition-all duration-300 ${
                    evidenceRevealed ? "blur-0 scale-100" : "blur-xl scale-105 opacity-75"
                  }`}
                />
                {!evidenceRevealed && (
                  <div className="absolute inset-0 bg-[#092230]/55 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
                    <p className="text-xs sm:text-sm max-w-md leading-relaxed">
                      Gambar disamarkan secara default untuk melindungi privasi korban, wajah anak, atau penanda QRIS sesuai UU PDP.
                    </p>
                    <button
                      type="button"
                      onClick={() => setEvidenceRevealed(true)}
                      className="min-h-[42px] rounded-full bg-[#f5b731] px-5 py-2 text-xs font-semibold text-[#092230] hover:bg-[#facc15] cursor-pointer"
                    >
                      Tampilkan Bukti (Audit UU PDP)
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-secondary-background/60 p-6 text-center text-xs text-secondary-text space-y-2">
                <p>Pratinjau visual hanya aktif untuk gambar. Berkas ini bertipe {selectedEvidence.mimeType}.</p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
              {selectedEvidence.mimeType.startsWith("image/") && evidenceRevealed ? (
                <button
                  type="button"
                  onClick={() => setEvidenceRevealed(false)}
                  className="min-h-[40px] rounded-full border border-border px-4 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background cursor-pointer"
                >
                  Samarkan Kembali
                </button>
              ) : (
                <span className="text-[11px] text-secondary-text">
                  Akses bukti tercatat sebagai ruang privat non-publik.
                </span>
              )}
              <a
                href={`/api/community/evidence/${encodeURIComponent(selectedEvidence.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] inline-flex items-center rounded-full bg-[#0f3548] px-4 py-2 text-xs font-medium text-white hover:bg-[#16697a]"
              >
                Unduh / Buka di Tab Baru ↗
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
