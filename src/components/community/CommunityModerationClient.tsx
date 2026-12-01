"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { notifyAuthChanged, useAuthSession } from "@/hooks/useAuthSession";
import type {
  AccountEnforcementAction,
  CommunityAbuseCategory,
  CommunityClaimStatus,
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
            className="min-h-[44px] rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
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
          <select
            value={roleInput}
            onChange={(e) => setRoleInput(e.target.value as "MODERATOR" | "ADMIN")}
            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
          >
            <option value="MODERATOR">MODERATOR</option>
            <option value="ADMIN">ADMIN</option>
          </select>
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
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value as CommunityReportCategory | "")}
            className="min-h-[38px] rounded border border-border bg-white px-2.5 py-1"
          >
            <option value="">Semua Kategori</option>
            <option value="DISASTER_CONDITION">Kondisi Bencana</option>
            <option value="INFRASTRUCTURE_DAMAGE">Kerusakan Infrastruktur</option>
            <option value="ROAD_ACCESS">Akses Jalan</option>
            <option value="EVACUATION_SHELTER">Evakuasi &amp; Posko</option>
            <option value="COMMUNITY_NEEDS">Kebutuhan Warga</option>
          </select>
          <select
            value={riskFilter}
            onChange={(e) => setRiskFilter(e.target.value as SafetyRiskLevel | "")}
            className="min-h-[38px] rounded border border-border bg-white px-2.5 py-1"
          >
            <option value="">Semua Risiko</option>
            <option value="LOW">LOW</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="HIGH">HIGH</option>
            <option value="CRITICAL">CRITICAL</option>
          </select>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            setOverview(null);
          }}
          className="min-h-[44px] rounded-lg border border-border px-3 py-1.5 text-xs"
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
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["PENDING", `Tertunda (${overview.pendingQueue.length})`],
              ["RESTRICTED", `Antrean Terbatas Donasi (${overview.restrictedFundraisingQueue.length})`],
              ["UNDER_REVIEW", `Dalam Tinjauan/Ditandai (${overview.underReviewQueue.length})`],
              ["NEEDS_INFO", `Perlu Info (${overview.needsMoreInfoQueue.length})`],
              ["PUBLISHED", `Terbit/Dikoreksi (${overview.publishedAndCorrectedQueue.length})`],
              ["APPEALS", `Banding (${overview.appeals.length})`],
              ["ABUSE", `Laporan Pelanggaran (${overview.abuseReports.length})`],
              ["METRICS", "Metrik Kualitas"],
              ["AUDIT", `Log Audit (${overview.auditTrail.length})`],
            ] as Array<[ModTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[44px] rounded-lg border px-3 py-1.5 text-xs font-medium ${
                activeTab === id
                  ? "border-primary bg-primary text-white"
                  : "border-border bg-white text-primary hover:bg-secondary-background"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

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
                        {rep.id} · {rep.category} · Risiko: <strong>{rep.overallRiskLevel}</strong> · Status:{" "}
                        <strong>{rep.moderationStatus}</strong>
                      </div>
                      <h3 className="font-display text-lg font-semibold text-primary mt-0.5">
                        {rep.title}
                      </h3>
                      <p className="text-xs text-secondary-text">
                        {rep.regencyName}, {rep.provinceName} · Pengirim ID: {rep.submitterUserId}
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

                  {/* Private Evidence */}
                  <div className="text-xs">
                    <strong>Bukti ({evs.length}): </strong>
                    {evs.map((ev) => (
                      <a
                        key={ev.id}
                        href={`/api/community/evidence/${ev.id}`}
                        className="ml-2 underline text-primary"
                      >
                        [{ev.originalFilename}]
                      </a>
                    ))}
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
                    {ab.category} · Laporan {ab.reportId} ({ab.status})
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
              <span className="font-mono text-secondary-text">{ev.createdAt}</span> ·{" "}
              <strong>{ev.action}</strong> ({ev.moderatorRole}: {ev.moderatorId}) — {ev.reason}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
