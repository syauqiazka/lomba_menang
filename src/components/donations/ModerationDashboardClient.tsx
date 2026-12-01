"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { notifyAuthChanged, useAuthSession } from "@/hooks/useAuthSession";
import type {
  ModerationQueueOverviewDTO,
  PlatformApprovalStatus,
  VerificationCategory,
  VerificationDecision,
} from "@/types/donation";

type QueueTab =
  | "OFFICIAL_ORGS"
  | "COMMUNITY_GROUPS"
  | "INDIVIDUALS"
  | "PLATFORMS"
  | "VERIFICATION"
  | "COMPLAINTS"
  | "SUSPENDED_EXPIRED"
  | "SYNC_FAILURES"
  | "AUDIT";

export function ModerationDashboardClient() {
  const { loading: sessionLoading, authenticated, user, logout, refresh } = useAuthSession();
  const role = authenticated && user ? user.role : null;
  const [displayNameInput, setDisplayNameInput] = useState("");
  const [roleInput, setRoleInput] = useState<"MODERATOR" | "ADMIN">("MODERATOR");
  const [accessKeyInput, setAccessKeyInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  const [overview, setOverview] = useState<ModerationQueueOverviewDTO | null>(null);
  const [activeTab, setActiveTab] = useState<QueueTab>("VERIFICATION");
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  async function loadDashboard() {
    await refresh();
    const ovRes = await fetch("/api/moderation/overview", { cache: "no-store" });
    if (ovRes.ok) {
      setOverview((await ovRes.json()) as ModerationQueueOverviewDTO);
    }
  }

  useEffect(() => {
    if (role !== "MODERATOR" && role !== "ADMIN") return;
    let active = true;
    fetch("/api/moderation/overview", { cache: "no-store" })
      .then((ovRes) => (ovRes.ok ? (ovRes.json() as Promise<ModerationQueueOverviewDTO>) : null))
      .then((data) => {
        if (active && data) setOverview(data);
      });
    return () => {
      active = false;
    };
  }, [role]);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: displayNameInput,
        role: roleInput,
        accessKey: accessKeyInput,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    if (!res.ok) {
      setAuthError(data.error?.message ?? "Autentikasi gagal.");
      return;
    }
    setAccessKeyInput("");
    notifyAuthChanged();
    await loadDashboard();
  }

  async function handleLogout() {
    await logout();
    setOverview(null);
  }

  async function markVerificationCheck(
    applicationId: string,
    verificationCategory: VerificationCategory,
    decision: VerificationDecision
  ) {
    setActionNotice(null);
    const res = await fetch(`/api/moderation/applications/${applicationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "VERIFY_CHECK",
        verificationCategory,
        decision,
        internalNotes: `Ditinjau melalui dashboard moderasi (${decision}).`,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setActionNotice(
      res.ok
        ? `Pemeriksaan ${verificationCategory} dicatat: ${decision}.`
        : data.error?.message ?? "Gagal menyimpan pemeriksaan."
    );
    await loadDashboard();
  }

  async function transitionApp(
    applicationId: string,
    nextStatus: "APPROVED" | "NEEDS_MORE_INFORMATION" | "REJECTED"
  ) {
    setActionNotice(null);
    const reason =
      nextStatus === "APPROVED"
        ? "Seluruh pemeriksaan wajib dan kelayakan hukum terpenuhi."
        : nextStatus === "NEEDS_MORE_INFORMATION"
          ? "Pemohon diminta melengkapi bukti tambahan."
          : "Pengajuan ditolak karena tidak memenuhi syarat verifikasi.";
    const res = await fetch(`/api/moderation/applications/${applicationId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TRANSITION_STATUS",
        nextStatus,
        reason,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setActionNotice(
      res.ok
        ? `Status pengajuan diperbarui menjadi ${nextStatus}.`
        : data.error?.message ?? "Gagal memperbarui status pengajuan."
    );
    await loadDashboard();
  }

  async function updatePlatformStatus(
    platformId: string,
    verificationStatus: PlatformApprovalStatus
  ) {
    setActionNotice(null);
    const res = await fetch(`/api/moderation/platforms/${platformId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        verificationStatus,
        reason: `Keputusan admin dashboard: ${verificationStatus}`,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setActionNotice(
      res.ok
        ? `Status platform diperbarui menjadi ${verificationStatus}.`
        : data.error?.message ?? "Hanya ADMIN yang berwenang."
    );
    await loadDashboard();
  }

  async function resolveComplaint(complaintId: string, suspendCampaign: boolean) {
    setActionNotice(null);
    const res = await fetch(`/api/moderation/complaints/${complaintId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        status: suspendCampaign ? "RESOLVED_VALID" : "DISMISSED",
        resolutionNotes: suspendCampaign
          ? "Laporan terkonfirmasi valid; kampanye ditangguhkan."
          : "Laporan ditinjau dan dinyatakan tidak terbukti.",
        suspendCampaign,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setActionNotice(
      res.ok
        ? "Laporan keluhan berhasil diproses."
        : data.error?.message ?? "Gagal memproses laporan."
    );
    await loadDashboard();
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
          Akun <strong>{user.displayName}</strong> berperan sebagai <strong>Pengguna Biasa</strong>{" "}
          sehingga tidak memiliki akses ke antrean verifikasi kampanye donasi, dokumen bukti privat
          pihak lain, atau persetujuan platform.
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
            onClick={() => void handleLogout()}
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
          Autentikasi Tim Trust &amp; Safety
        </h2>
        <p className="text-xs text-secondary-text leading-relaxed">
          Akses dashboard moderasi dan bukti verifikasi privat dibatasi untuk peran{" "}
          <strong>MODERATOR</strong> dan <strong>ADMIN</strong> dengan kunci akses server
          (<code className="font-mono">MODERATION_REVIEWER_KEY</code> /{" "}
          <code className="font-mono">MODERATION_ADMIN_KEY</code>).
        </p>
        <form onSubmit={handleLogin} className="space-y-3">
          <input
            type="text"
            required
            value={displayNameInput}
            onChange={(e) => setDisplayNameInput(e.target.value)}
            placeholder="Nama Reviewer / Admin"
            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
          />
          <select
            value={roleInput}
            onChange={(e) => setRoleInput(e.target.value as "MODERATOR" | "ADMIN")}
            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
          >
            <option value="MODERATOR">MODERATOR (Verifikasi &amp; Keluhan)</option>
            <option value="ADMIN">ADMIN (Persetujuan Platform &amp; Sinkronisasi API)</option>
          </select>
          <input
            type="password"
            required
            value={accessKeyInput}
            onChange={(e) => setAccessKeyInput(e.target.value)}
            placeholder="Kunci akses server"
            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
          />
          {authError && <p className="text-xs text-red-700">{authError}</p>}
          <button
            type="submit"
            className="min-h-[44px] w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
          >
            Masuk Dashboard Moderasi
          </button>
        </form>
      </div>
    );
  }

  const tabs: Array<{ id: QueueTab; label: string; count: number }> = overview
    ? [
        { id: "OFFICIAL_ORGS", label: "Organisasi Resmi", count: overview.officialOrganizationApplications.length },
        { id: "COMMUNITY_GROUPS", label: "Kelompok Komunitas", count: overview.communityGroupApplications.length },
        { id: "INDIVIDUALS", label: "Pemohon Individu", count: overview.individualApplications.length },
        { id: "PLATFORMS", label: "Persetujuan Platform", count: overview.externalPlatforms.length },
        { id: "VERIFICATION", label: "Verifikasi Kampanye", count: overview.campaignVerifications.length },
        { id: "COMPLAINTS", label: "Keluhan & Laporan", count: overview.complaints.length },
        { id: "SUSPENDED_EXPIRED", label: "Tangguh/Kedaluwarsa", count: overview.suspendedAndExpiredCampaigns.length },
        { id: "SYNC_FAILURES", label: "Kegagalan Sinkronisasi", count: overview.apiSyncFailures.length },
        { id: "AUDIT", label: "Jejak Audit", count: overview.auditTrail.length },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          Peran aktif: <strong className="font-mono text-primary">{role}</strong>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="min-h-[44px] rounded-lg border border-border bg-white px-4 py-2 text-xs font-medium text-primary"
        >
          Keluar
        </button>
      </div>

      {actionNotice && (
        <div className="rounded-lg border border-primary/30 bg-white p-3 text-xs text-primary">
          {actionNotice}
        </div>
      )}

      {/* 8 Queues + Audit Tabs */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`min-h-[44px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              activeTab === t.id
                ? "border-primary bg-primary text-white"
                : "border-border bg-white text-primary hover:bg-secondary-background"
            }`}
          >
            {t.label} ({t.count})
          </button>
        ))}
      </div>

      {overview && activeTab === "VERIFICATION" && (
        <div className="space-y-4">
          {overview.campaignVerifications.length === 0 ? (
            <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
              Belum ada pengajuan kampanye dalam antrean verifikasi.
            </div>
          ) : (
            overview.campaignVerifications.map(({ application, checks, requiredCategories, evidence }) => (
              <div key={application.id} className="rounded-xl border border-border bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-semibold text-primary">
                      {application.title}
                    </h3>
                    <p className="text-xs text-secondary-text">
                      {application.applicantType} · Perwakilan: {application.authorizedRepresentative} ·
                      Status: <strong>{application.applicationStatus}</strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void transitionApp(application.id, "APPROVED")}
                      className="min-h-[44px] rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white"
                    >
                      Setujui &amp; Terbitkan
                    </button>
                    <button
                      type="button"
                      onClick={() => void transitionApp(application.id, "NEEDS_MORE_INFORMATION")}
                      className="min-h-[44px] rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900"
                    >
                      Minta Info Tambahan
                    </button>
                    <button
                      type="button"
                      onClick={() => void transitionApp(application.id, "REJECTED")}
                      className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-900"
                    >
                      Tolak
                    </button>
                  </div>
                </div>

                {/* Private Evidence Links */}
                <div className="text-xs">
                  <strong>Bukti Privat ({evidence.length}): </strong>
                  {evidence.length === 0 ? (
                    <span className="text-secondary-text">Belum ada berkas bukti privat.</span>
                  ) : (
                    evidence.map((ev) => (
                      <a
                        key={ev.id}
                        href={`/api/donations/evidence/${ev.id}`}
                        className="ml-2 underline text-primary"
                      >
                        [{ev.documentType}: {ev.originalFilename}]
                      </a>
                    ))
                  )}
                </div>

                {/* 12–14 Verification Checks */}
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  {requiredCategories.map((cat) => {
                    const latest = checks.filter((c) => c.verificationCategory === cat).pop();
                    return (
                      <div
                        key={cat}
                        className="rounded-lg border border-border bg-secondary-background/40 p-2.5 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-mono text-[11px] font-medium text-primary">{cat}</div>
                          <div className="text-[11px] text-secondary-text">
                            {latest?.decision ?? "PENDING"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void markVerificationCheck(application.id, cat, "PASSED")}
                          className="min-h-[36px] rounded border border-border bg-white px-2 py-1 text-[11px] font-medium text-primary hover:bg-emerald-50"
                        >
                          Lulus
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {overview &&
        (activeTab === "OFFICIAL_ORGS" || activeTab === "COMMUNITY_GROUPS" || activeTab === "INDIVIDUALS") && (
          <div className="rounded-xl border border-border bg-white p-5 space-y-3">
            {(activeTab === "OFFICIAL_ORGS"
              ? overview.officialOrganizationApplications
              : activeTab === "COMMUNITY_GROUPS"
                ? overview.communityGroupApplications
                : overview.individualApplications
            ).map((app) => (
              <div key={app.id} className="rounded-lg border border-border p-3 text-xs flex justify-between">
                <div>
                  <div className="font-semibold text-primary text-sm">{app.title}</div>
                  <div className="text-secondary-text">{app.externalCampaignUrl}</div>
                </div>
                <span className="font-mono">{app.applicationStatus}</span>
              </div>
            ))}
          </div>
        )}

      {overview && activeTab === "PLATFORMS" && (
        <div className="space-y-3">
          {overview.externalPlatforms.map((p) => (
            <div key={p.id} className="rounded-xl border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs">
                <div className="font-semibold text-primary text-sm">
                  {p.name} ({p.officialDomain})
                </div>
                <div className="text-secondary-text">
                  Status: <strong>{p.verificationStatus}</strong> · Legal: {p.legalReviewStatus} · API:{" "}
                  {p.apiAuthorizationStatus}
                </div>
              </div>
              {role === "ADMIN" && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void updatePlatformStatus(p.id, "APPROVED")}
                    className="min-h-[44px] rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Setujui Platform
                  </button>
                  <button
                    type="button"
                    onClick={() => void updatePlatformStatus(p.id, "SUSPENDED")}
                    className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-900"
                  >
                    Tangguhkan
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {overview && activeTab === "COMPLAINTS" && (
        <div className="space-y-3">
          {overview.complaints.length === 0 ? (
            <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
              Belum ada laporan keluhan masyarakat.
            </div>
          ) : (
            overview.complaints.map((c) => (
              <div key={c.id} className="rounded-xl border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-primary">
                    {c.category} · Kampanye {c.campaignId} ({c.status})
                  </div>
                  <div className="text-secondary-text mt-1">{c.description}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void resolveComplaint(c.id, true)}
                    className="min-h-[44px] rounded-lg bg-red-700 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    Valid &amp; Tangguhkan
                  </button>
                  <button
                    type="button"
                    onClick={() => void resolveComplaint(c.id, false)}
                    className="min-h-[44px] rounded-lg border border-border bg-white px-3 py-1.5 text-xs font-medium text-primary"
                  >
                    Tolak Laporan
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {overview && activeTab === "SUSPENDED_EXPIRED" && (
        <div className="rounded-xl border border-border bg-white p-5 text-xs space-y-2">
          {overview.suspendedAndExpiredCampaigns.length === 0
            ? "Tidak ada kampanye ditangguhkan atau kedaluwarsa."
            : overview.suspendedAndExpiredCampaigns.map((c) => (
                <div key={c.id} className="border-b border-border/60 pb-2">
                  <strong>{c.title}</strong> — Status: {c.publicStatus}
                </div>
              ))}
        </div>
      )}

      {overview && activeTab === "SYNC_FAILURES" && (
        <div className="rounded-xl border border-border bg-white p-5 text-xs space-y-2">
          {overview.apiSyncFailures.length === 0
            ? "Tidak ada kegagalan sinkronisasi API tercatat."
            : overview.apiSyncFailures.map((s) => (
                <div key={s.id} className="border-b border-border/60 pb-2 font-mono">
                  {s.syncTimestamp} · {s.platformId} · {s.syncStatus} ({s.errorCode ?? "-"}): {s.errorSummary}
                </div>
              ))}
        </div>
      )}

      {overview && activeTab === "AUDIT" && (
        <div className="rounded-xl border border-border bg-white p-5 text-xs space-y-2 max-h-96 overflow-y-auto">
          {overview.auditTrail.map((a) => (
            <div key={a.id} className="border-b border-border/60 pb-2">
              <span className="font-mono text-secondary-text">{a.createdAt}</span> ·{" "}
              <strong>{a.action}</strong> ({a.actorRole}: {a.actorId}) — {a.reason}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
