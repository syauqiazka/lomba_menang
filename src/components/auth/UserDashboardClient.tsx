"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthSession } from "@/hooks/useAuthSession";
import type { CommunityReportRecord } from "@/types/community";
import type { FundraisingCampaignApplicationRecord } from "@/types/donation";

export function UserDashboardClient() {
  const { loading, authenticated, user, logout } = useAuthSession();
  const [myReports, setMyReports] = useState<CommunityReportRecord[]>([]);
  const [myApps, setMyApps] = useState<FundraisingCampaignApplicationRecord[]>([]);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;

    Promise.all([
      fetch("/api/community/reports?scope=mine", { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ reports?: CommunityReportRecord[] }>) : null
      ),
      fetch("/api/donations/applications", { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ applications?: FundraisingCampaignApplicationRecord[] }>) : null
      ),
    ]).then(([repData, appData]) => {
      if (!active) return;
      if (repData) setMyReports(repData.reports ?? []);
      if (appData) setMyApps(appData.applications ?? []);
    });

    return () => {
      active = false;
    };
  }, [authenticated]);

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
        Memuat dasbor akun...
      </div>
    );
  }

  if (!authenticated || !user) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 max-w-xl mx-auto text-center space-y-4">
        <h2 className="font-display text-2xl font-bold text-primary">
          Anda Belum Masuk
        </h2>
        <p className="text-sm text-secondary-text leading-relaxed">
          Masuk untuk melihat status laporan komunitas Anda, mengunggah bukti pendukung privat,
          mengajukan kampanye donasi eksternal, atau memantau keputusan moderasi.
        </p>
        <div className="pt-2">
          <Link
            href="/login?next=/akun"
            className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white"
          >
            Masuk ke Akun →
          </Link>
        </div>
      </div>
    );
  }

  const isStaff = user.role === "MODERATOR" || user.role === "ADMIN";

  return (
    <div className="space-y-8">
      {/* User Role Identity Banner */}
      <section className="rounded-xl border border-primary/25 bg-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-0.5 text-xs font-mono font-semibold ${
                user.role === "ADMIN"
                  ? "bg-amber-100 text-amber-950 border border-amber-300"
                  : user.role === "MODERATOR"
                    ? "bg-indigo-100 text-indigo-950 border border-indigo-300"
                    : "bg-emerald-50 text-emerald-900 border border-emerald-200"
              }`}
            >
              {user.role === "APPLICANT" ? "PENGGUNA BIASA" : user.role}
            </span>
            <span className="font-mono text-xs text-secondary-text">ID: {user.userId}</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-primary">
            Halo, {user.displayName}
          </h2>
          <p className="text-xs text-secondary-text">
            {isStaff
              ? "Anda masuk dengan hak akses petugas moderasi. Gunakan panel moderasi untuk meninjau laporan warga dan pengajuan donasi."
              : "Tampilan pengguna biasa: Anda dapat membuat laporan lapangan, mengajukan kampanye donasi eksternal, dan memantau status pengajuan Anda."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 flex-shrink-0">
          <Link
            href="/community/create"
            className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
          >
            + Buat Laporan Komunitas
          </Link>
          <Link
            href="/bantuan/ajukan-kampanye"
            className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
          >
            + Ajukan Kampanye Donasi
          </Link>
          {isStaff && (
            <Link
              href="/community/moderation"
              className="min-h-[44px] inline-flex items-center rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-950"
            >
              Buka Panel Moderasi →
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[44px] rounded-lg border border-border px-4 py-2 text-sm font-medium text-secondary-text hover:text-primary"
          >
            Keluar
          </button>
        </div>
      </section>

      {/* My Community Reports */}
      <section className="rounded-xl border border-border bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xl font-semibold text-primary">
            Laporan Komunitas Saya ({myReports.length})
          </h3>
          <Link href="/community/create" className="text-xs underline text-primary">
            Buat Laporan Baru →
          </Link>
        </div>
        {myReports.length === 0 ? (
          <p className="text-sm text-secondary-text">
            Anda belum mengirimkan laporan komunitas apa pun.
          </p>
        ) : (
          <div className="space-y-2.5">
            {myReports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-lg border border-border bg-[#faf9f5] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <Link href={`/community/${rep.id}`} className="font-semibold text-primary text-sm hover:underline">
                    {rep.title}
                  </Link>
                  <div className="text-secondary-text mt-0.5">
                    {rep.regencyName}, {rep.provinceName} · {new Date(rep.submittedAt).toLocaleString("id-ID")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-border bg-white px-2.5 py-0.5 font-mono">
                    {rep.moderationStatus}
                  </span>
                  <Link href={`/community/${rep.id}`} className="underline text-primary">
                    Detail / Banding
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* My Donation Campaign Applications */}
      <section className="rounded-xl border border-border bg-white p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-xl font-semibold text-primary">
            Pengajuan Kampanye Donasi Saya ({myApps.length})
          </h3>
          <Link href="/bantuan/ajukan-kampanye" className="text-xs underline text-primary">
            Ajukan Kampanye →
          </Link>
        </div>
        {myApps.length === 0 ? (
          <p className="text-sm text-secondary-text">
            Anda belum memiliki pengajuan kampanye donasi eksternal.
          </p>
        ) : (
          <div className="space-y-2.5">
            {myApps.map((app) => (
              <div
                key={app.id}
                className="rounded-lg border border-border bg-[#faf9f5] p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-primary text-sm">{app.title}</div>
                  <div className="text-secondary-text mt-0.5">
                    {app.applicantType} · {new Date(app.createdAt).toLocaleString("id-ID")}
                  </div>
                </div>
                <span className="rounded-full border border-border bg-white px-2.5 py-0.5 font-mono">
                  {app.applicationStatus}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
