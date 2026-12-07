"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthSession } from "@/hooks/useAuthSession";
import { OtpInput } from "@/components/ui/OtpInput";
import { ArrowRightIcon } from "@/components/ui/DirectionIcon";
import type { CommunityReportRecord } from "@/types/community";

export function UserDashboardClient() {
  const { loading, authenticated, user, refresh, logout } = useAuthSession();
  const [myReports, setMyReports] = useState<CommunityReportRecord[]>([]);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [verifySubmitting, setVerifySubmitting] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  async function handleRequestVerificationOtp() {
    if (verifySubmitting) return;
    setVerifySubmitting(true);
    setVerifyError(null);
    setVerifyMessage(null);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "request" }),
      });
      const data = (await res.json()) as {
        message?: string;
        emailMasked?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        setVerifyError(data.error?.message ?? "Gagal mengirim kode verifikasi email.");
        return;
      }
      setOtpRequested(true);
      setVerifyMessage(
        data.message ??
          `Kode OTP 6 digit telah dikirim${data.emailMasked ? ` ke ${data.emailMasked}` : ""}.`,
      );
    } catch {
      setVerifyError("Koneksi gagal saat meminta kode verifikasi email.");
    } finally {
      setVerifySubmitting(false);
    }
  }

  async function handleConfirmVerificationOtp() {
    if (verifySubmitting) return;
    setVerifySubmitting(true);
    setVerifyError(null);
    setVerifyMessage(null);
    try {
      const res = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "confirm", code: otpCode.trim() }),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        setVerifyError(data.error?.message ?? "Kode verifikasi email tidak valid.");
        return;
      }
      setOtpCode("");
      setOtpRequested(false);
      setVerifyMessage(data.message ?? "Email akun Anda berhasil diverifikasi.");
      await refresh();
    } catch {
      setVerifyError("Koneksi gagal saat memverifikasi kode email.");
    } finally {
      setVerifySubmitting(false);
    }
  }

  useEffect(() => {
    if (!authenticated) return;
    let active = true;

    fetch("/api/community/reports?scope=mine", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ reports?: CommunityReportRecord[] }>) : null))
      .then((repData) => {
        if (!active) return;
        if (repData) setMyReports(repData.reports ?? []);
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
          mencatat kebutuhan warga atau bantuan diterima, serta memantau keputusan verifikasi.
        </p>
        <div className="pt-2">
          <Link
            href="/login?next=/akun"
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white"
          >
            Masuk ke Akun
            <ArrowRightIcon className="h-4 w-4" />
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
            {user.role === "APPLICANT" && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                  user.emailVerified
                    ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                    : "bg-amber-50 text-amber-900 border-amber-200"
                }`}
              >
                {user.emailVerified ? "✓ Email Terverifikasi" : "Email Belum Terverifikasi"}
              </span>
            )}
          </div>
          <h2 className="font-display text-2xl font-bold text-primary">
            Halo, {user.displayName}
          </h2>
          <p className="text-xs text-secondary-text">
            {isStaff
              ? "Anda masuk dengan hak akses petugas verifikasi. Gunakan panel verifikasi untuk meninjau kebutuhan, bantuan terkonfirmasi, dan laporan lapangan warga."
              : "Tampilan pelapor: Anda dapat melaporkan kondisi lapangan, mencatat kebutuhan atau penyaluran bantuan terkonfirmasi, dan memantau status verifikasi."}
          </p>
          {user.role === "APPLICANT" && !user.emailVerified && (
            <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-amber-950">
                  Verifikasi email akun Anda{user.emailMasked ? ` (${user.emailMasked})` : ""} untuk
                  meningkatkan kredibilitas laporan dan memudahkan pemulihan kata sandi.
                </p>
                <button
                  type="button"
                  disabled={verifySubmitting}
                  onClick={() => void handleRequestVerificationOtp()}
                  className="min-h-[36px] rounded-full bg-amber-900 px-3 py-1 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-40 cursor-pointer"
                >
                  {verifySubmitting ? "Memproses..." : otpRequested ? "Kirim Ulang OTP" : "Kirim Kode Verifikasi"}
                </button>
              </div>
              {otpRequested && (
                <div className="space-y-2.5 pt-1">
                  <div className="max-w-xs">
                    <OtpInput
                      value={otpCode}
                      onChange={setOtpCode}
                      disabled={verifySubmitting}
                      ariaLabel="Kode OTP verifikasi email 6 digit"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={verifySubmitting || otpCode.replace(/\D/g, "").length !== 6}
                    onClick={() => void handleConfirmVerificationOtp()}
                    className="min-h-[40px] rounded-lg bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-accent disabled:opacity-40 cursor-pointer"
                  >
                    Konfirmasi OTP
                  </button>
                </div>
              )}
              {verifyError && (
                <p role="alert" className="text-xs text-red-900">
                  {verifyError}
                </p>
              )}
            </div>
          )}
          {verifyMessage && (
            <p role="status" className="text-xs text-emerald-900 font-medium">
              {verifyMessage}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5 flex-shrink-0">
          <Link
            href="/community/create"
            className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
          >
            + Buat Laporan Komunitas
          </Link>
          <Link
            href="/kebutuhan"
            className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
          >
            + Catat Kebutuhan / Bantuan
          </Link>
          {isStaff && (
            <Link
              href="/verifikasi"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-950"
            >
              Buka Panel Verifikasi
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-600 hover:border-red-600 hover:text-white transition-colors cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </section>

      {/* My Community Reports */}
      <section className="rounded-xl border border-border bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xl font-semibold text-primary">
            Laporan Komunitas Saya ({myReports.length})
          </h3>
          <Link
            href="/community/create"
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0f3548] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors whitespace-nowrap"
          >
            Buat Laporan Baru
            <ArrowRightIcon className="h-3.5 w-3.5" />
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
                    {rep.regencyName}, {rep.provinceName} — {new Date(rep.submittedAt).toLocaleString("id-ID")}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-border bg-white px-2.5 py-0.5 font-mono">
                    {rep.moderationStatus}
                  </span>
                  <Link
                    href={`/community/${rep.id}`}
                    className="min-h-[34px] inline-flex items-center rounded-lg border border-border bg-white px-2.5 py-1 font-medium text-primary hover:bg-secondary-background transition-colors"
                  >
                    Detail / Banding
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Transparansi Kebutuhan & Bantuan */}
      <section className="rounded-xl border border-border bg-white p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-xl font-semibold text-primary">
            Pelacakan Kebutuhan &amp; Bantuan Terkonfirmasi
          </h3>
          <Link
            href="/kebutuhan"
            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-white px-3.5 py-2 text-xs font-semibold text-primary hover:bg-secondary-background transition-colors whitespace-nowrap"
          >
            Buka Panel Kebutuhan
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
        <p className="text-sm text-secondary-text">
          Seluruh kebutuhan warga terdampak dan bantuan yang terkonfirmasi diterima wajib melalui
          verifikasi bukti pendukung oleh petugas ResQMap sebelum masuk ke perhitungan selisih kebutuhan.
        </p>
      </section>
    </div>
  );
}
