"use client";

import { useEffect, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import gsap from "gsap";
import { notifyAuthChanged, useAuthSession } from "@/hooks/useAuthSession";
import { sanitizeNextPath } from "@/lib/auth-redirect";

type LoginTab = "USER" | "STAFF";

export function LoginPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawNext = searchParams.get("next");
  const initialTab: LoginTab = searchParams.get("tab") === "staff" ? "STAFF" : "USER";

  const { loading, authenticated, user, logout } = useAuthSession();
  const [activeTab, setActiveTab] = useState<LoginTab>(initialTab);

  // Regular User (APPLICANT) form state
  const [userAuthMode, setUserAuthMode] = useState<"login" | "register" | "reset">("login");
  const [userName, setUserName] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userConfirmPassword, setUserConfirmPassword] = useState("");
  const [userError, setUserError] = useState<string | null>(null);
  const [userSubmitting, setUserSubmitting] = useState(false);

  // Password reset state (2-step OTP)
  const [resetStep, setResetStep] = useState<"request" | "confirm">("request");
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // Staff (MODERATOR / ADMIN) form state
  const [staffName, setStaffName] = useState("");
  const [staffRole, setStaffRole] = useState<"MODERATOR" | "ADMIN">("MODERATOR");
  const [accessKey, setAccessKey] = useState("");
  const [staffError, setStaffError] = useState<string | null>(null);
  const [staffSubmitting, setStaffSubmitting] = useState(false);
  const tabPanelRef = useRef<HTMLElement | null>(null);
  const isInitialTabRender = useRef(true);

  useEffect(() => {
    if (loading || authenticated) return;
    if (isInitialTabRender.current) {
      isInitialTabRender.current = false;
      return;
    }
    const panel = tabPanelRef.current;
    if (!panel) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    const tween = gsap.fromTo(
      panel,
      { autoAlpha: 0, y: 10 },
      { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out", clearProps: "transform,opacity,visibility" },
    );

    return () => {
      tween.kill();
    };
  }, [activeTab, authenticated, loading]);

  async function handleUserLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (userSubmitting) return;
    setUserError(null);

    if (userAuthMode === "register" && userPassword !== userConfirmPassword) {
      setUserError("Konfirmasi kata sandi tidak cocok.");
      return;
    }

    setUserSubmitting(true);

    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          userAuthMode === "register"
            ? {
                mode: "register",
                displayName: userName.trim(),
                email: userEmail.trim(),
                password: userPassword,
                role: "APPLICANT",
              }
            : {
                mode: "login",
                email: userEmail.trim(),
                password: userPassword,
                role: "APPLICANT",
              },
        ),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setUserError(
          data.error?.message ??
            (userAuthMode === "register"
              ? "Gagal mendaftarkan akun pengguna."
              : "Gagal masuk ke akun pengguna."),
        );
        return;
      }
      setUserPassword("");
      setUserConfirmPassword("");
      notifyAuthChanged();
      router.push(sanitizeNextPath(rawNext, "/akun"));
      router.refresh();
    } catch {
      setUserError("Koneksi jaringan gagal saat menghubungi server autentikasi.");
    } finally {
      setUserSubmitting(false);
    }
  }

  async function handlePasswordResetSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (userSubmitting) return;
    setUserError(null);
    setResetNotice(null);
    setUserSubmitting(true);

    try {
      const payload =
        resetStep === "request"
          ? { action: "request", email: userEmail.trim() }
          : {
              action: "confirm",
              email: userEmail.trim(),
              code: resetCode.trim(),
              newPassword: resetNewPassword,
            };

      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        message?: string;
        error?: { message?: string };
      };
      if (!res.ok) {
        setUserError(data.error?.message ?? "Gagal memproses reset kata sandi.");
        return;
      }

      if (resetStep === "request") {
        setResetNotice(
          data.message ?? "Jika email terdaftar, kode reset kata sandi 6 digit telah dikirim.",
        );
        setResetStep("confirm");
      } else {
        setResetCode("");
        setResetNewPassword("");
        setUserAuthMode("login");
        setResetStep("request");
        setResetNotice(
          data.message ?? "Kata sandi berhasil diperbarui. Silakan masuk dengan kata sandi baru.",
        );
      }
    } catch {
      setUserError("Koneksi jaringan gagal saat menghubungi server reset kata sandi.");
    } finally {
      setUserSubmitting(false);
    }
  }

  async function handleStaffLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (staffSubmitting) return;
    setStaffSubmitting(true);
    setStaffError(null);

    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: staffName.trim(),
          role: staffRole,
          accessKey,
        }),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setStaffError(data.error?.message ?? "Kunci akses moderator/admin ditolak oleh server.");
        return;
      }
      setAccessKey("");
      notifyAuthChanged();
      router.push(sanitizeNextPath(rawNext, "/community/moderation"));
      router.refresh();
    } catch {
      setStaffError("Koneksi jaringan gagal saat menghubungi server autentikasi.");
    } finally {
      setStaffSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
        Memeriksa status sesi aktif...
      </div>
    );
  }

  if (authenticated && user) {
    const isStaff = user.role === "MODERATOR" || user.role === "ADMIN";
    return (
      <div className="rounded-xl border border-primary/25 bg-white p-6 space-y-5 max-w-xl mx-auto">
        <div className="space-y-1">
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
            <span className="text-xs text-secondary-text">Sesi Aktif</span>
          </div>
          <h2 className="font-display text-2xl font-bold text-primary">
            Anda Sudah Masuk sebagai {user.displayName}
          </h2>
        </div>

        {rawNext && (
          <div className="rounded-lg border border-border bg-secondary-background/50 p-3 text-xs text-primary">
            Lanjutkan ke halaman tujuan:{" "}
            <Link href={sanitizeNextPath(rawNext, "/akun")} className="underline font-semibold">
              {sanitizeNextPath(rawNext, "/akun")} →
            </Link>
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          {!isStaff ? (
            <>
              <Link
                href="/akun"
                className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
              >
                Buka Dasbor Pengguna →
              </Link>
              <Link
                href="/community/create"
                className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
              >
                Buat Laporan Komunitas
              </Link>
              <Link
                href="/kebutuhan"
                className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
              >
                Catat Kebutuhan / Bantuan
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/verifikasi"
                className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
              >
                Panel Verifikasi Kebutuhan &amp; Bantuan →
              </Link>
              <Link
                href="/community/moderation"
                className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-sm font-medium text-primary"
              >
                Panel Moderasi Komunitas
              </Link>
            </>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-medium text-red-900"
          >
            Keluar / Ganti Akun
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Role Selector Tabs */}
      <div className="grid grid-cols-2 gap-2 rounded-xl border border-border bg-white p-1.5" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "USER"}
          onClick={() => setActiveTab("USER")}
          className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "USER"
              ? "bg-primary text-white"
              : "text-secondary-text hover:text-primary hover:bg-secondary-background"
          }`}
        >
          Masuk Pengguna / Pelapor
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "STAFF"}
          onClick={() => setActiveTab("STAFF")}
          className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            activeTab === "STAFF"
              ? "bg-primary text-white"
              : "text-secondary-text hover:text-primary hover:bg-secondary-background"
          }`}
        >
          Portal Moderator &amp; Admin
        </button>
      </div>

      {activeTab === "USER" ? (
        <section ref={tabPanelRef} className="rounded-xl border border-border bg-white p-6 space-y-4" role="tabpanel">
          <div className="space-y-3">
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-primary">
                Akun Pengguna Biasa / Pelapor Lapangan
              </h2>
              <p className="text-xs text-secondary-text leading-relaxed">
                Akun dilindungi kata sandi terenkripsi (<code className="font-mono">scrypt</code>) di
                basis data agar riwayat laporan, kebutuhan warga, dan catatan bantuan hanya dapat diakses oleh pemiliknya.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-secondary-background/60 p-1" role="tablist" aria-label="Pilih mode autentikasi pengguna">
              <button
                type="button"
                role="tab"
                aria-selected={userAuthMode === "login"}
                onClick={() => {
                  setUserAuthMode("login");
                  setUserError(null);
                  setResetNotice(null);
                }}
                className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  userAuthMode === "login"
                    ? "bg-primary text-white shadow-xs"
                    : "text-secondary-text hover:text-primary"
                }`}
              >
                Masuk Akun
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={userAuthMode === "register"}
                onClick={() => {
                  setUserAuthMode("register");
                  setUserError(null);
                  setResetNotice(null);
                }}
                className={`min-h-[40px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  userAuthMode === "register"
                    ? "bg-primary text-white shadow-xs"
                    : "text-secondary-text hover:text-primary"
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>
          </div>

          {resetNotice && (
            <p
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900"
            >
              {resetNotice}
            </p>
          )}

          {userAuthMode === "reset" ? (
            <form onSubmit={handlePasswordResetSubmit} className="space-y-3">
              <div>
                <label htmlFor="reset-user-email" className="block text-xs font-medium text-secondary-text mb-1">
                  Email Akun Terdaftar *
                </label>
                <input
                  id="reset-user-email"
                  type="email"
                  required
                  maxLength={120}
                  autoComplete="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="nama@contoh.id"
                  className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-base sm:text-sm"
                />
              </div>

              {resetStep === "confirm" && (
                <>
                  <div>
                    <label htmlFor="reset-otp-code" className="block text-xs font-medium text-secondary-text mb-1">
                      Kode OTP Reset (6 Digit) *
                    </label>
                    <input
                      id="reset-otp-code"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      required
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="123456"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 font-mono text-base sm:text-sm tracking-widest"
                    />
                  </div>
                  <div>
                    <label htmlFor="reset-new-password" className="block text-xs font-medium text-secondary-text mb-1">
                      Kata Sandi Baru (min. 8 karakter) *
                    </label>
                    <input
                      id="reset-new-password"
                      type="password"
                      required
                      minLength={8}
                      maxLength={128}
                      autoComplete="new-password"
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-base sm:text-sm"
                    />
                  </div>
                </>
              )}

              {userError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {userError}
                </p>
              )}

              <button
                type="submit"
                disabled={userSubmitting}
                className="min-h-[44px] w-full rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-accent transition-colors disabled:opacity-40 cursor-pointer"
              >
                {userSubmitting
                  ? "Memproses..."
                  : resetStep === "request"
                    ? "Kirim Kode Reset (OTP)"
                    : "Perbarui Kata Sandi"}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setResetStep(resetStep === "request" ? "confirm" : "request");
                    setUserError(null);
                  }}
                  className="text-primary hover:underline cursor-pointer"
                >
                  {resetStep === "request" ? "Sudah punya kode OTP?" : "Kirim ulang kode OTP"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserAuthMode("login");
                    setUserError(null);
                    setResetNotice(null);
                  }}
                  className="text-secondary-text hover:text-primary cursor-pointer"
                >
                  ← Kembali ke Masuk Akun
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleUserLogin} className="space-y-3">
              {userAuthMode === "register" && (
                <div>
                  <label htmlFor="login-user-name" className="block text-xs font-medium text-secondary-text mb-1">
                    Nama Lengkap / Organisasi *
                  </label>
                  <input
                    id="login-user-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    autoComplete="name"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="Contoh: Siti Aminah"
                    className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>
              )}
              <div>
                <label htmlFor="login-user-email" className="block text-xs font-medium text-secondary-text mb-1">
                  Email Terdaftar *
                </label>
                <input
                  id="login-user-email"
                  type="email"
                  required
                  maxLength={120}
                  autoComplete="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="nama@contoh.id"
                  className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-base sm:text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label htmlFor="login-user-password" className="block text-xs font-medium text-secondary-text">
                    Kata Sandi (min. 8 karakter) *
                  </label>
                  {userAuthMode === "login" && (
                    <button
                      type="button"
                      onClick={() => {
                        setUserAuthMode("reset");
                        setResetStep("request");
                        setUserError(null);
                        setResetNotice(null);
                      }}
                      className="text-xs text-primary hover:underline cursor-pointer"
                    >
                      Lupa Kata Sandi?
                    </button>
                  )}
                </div>
                <input
                  id="login-user-password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={128}
                  autoComplete={userAuthMode === "register" ? "new-password" : "current-password"}
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-base sm:text-sm"
                />
              </div>
              {userAuthMode === "register" && (
                <div>
                  <label htmlFor="login-user-password-confirm" className="block text-xs font-medium text-secondary-text mb-1">
                    Konfirmasi Kata Sandi *
                  </label>
                  <input
                    id="login-user-password-confirm"
                    type="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    value={userConfirmPassword}
                    onChange={(e) => setUserConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-base sm:text-sm"
                  />
                </div>
              )}
              {userError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {userError}
                </p>
              )}
              <button
                type="submit"
                disabled={userSubmitting}
                className="min-h-[44px] w-full rounded-full bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-accent transition-colors disabled:opacity-40 cursor-pointer"
              >
                {userSubmitting
                  ? userAuthMode === "register"
                    ? "Mendaftarkan Akun..."
                    : "Memverifikasi Akun..."
                  : userAuthMode === "register"
                    ? "Daftar & Masuk"
                    : "Masuk dengan Email & Kata Sandi"}
              </button>
            </form>
          )}
        </section>
      ) : (
        <section ref={tabPanelRef} className="rounded-xl border border-border bg-white p-6 space-y-4" role="tabpanel">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-primary">
              Portal Autentikasi Moderator &amp; Administrator
            </h2>
            <p className="text-xs text-secondary-text leading-relaxed">
              Khusus petugas Trust &amp; Safety yang memiliki kunci akses server (
              <code className="font-mono">MODERATION_REVIEWER_KEY</code> untuk Moderator atau{" "}
              <code className="font-mono">MODERATION_ADMIN_KEY</code> untuk Admin).
            </p>
          </div>

          <form onSubmit={handleStaffLogin} className="space-y-3">
            <div>
              <label htmlFor="login-staff-name" className="block text-xs font-medium text-secondary-text mb-1">
                Nama Petugas *
              </label>
              <input
                id="login-staff-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                placeholder="Nama Reviewer / Administrator"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="login-staff-role" className="block text-xs font-medium text-secondary-text mb-1">
                Peran Akses *
              </label>
              <select
                id="login-staff-role"
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value as "MODERATOR" | "ADMIN")}
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-sm"
              >
                <option value="MODERATOR">MODERATOR (Verifikasi Laporan, Kebutuhan &amp; Bantuan)</option>
                <option value="ADMIN">ADMIN (Verifikasi Penuh, Audit &amp; Penegakan Akun)</option>
              </select>
            </div>
            <div>
              <label htmlFor="login-staff-key" className="block text-xs font-medium text-secondary-text mb-1">
                Kunci Akses Server *
              </label>
              <input
                id="login-staff-key"
                type="password"
                required
                value={accessKey}
                onChange={(e) => setAccessKey(e.target.value)}
                placeholder="Masukkan kunci akses server"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3.5 py-2 text-sm"
              />
            </div>
            {staffError && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                {staffError}
              </p>
            )}
            <button
              type="submit"
              disabled={staffSubmitting}
              className="min-h-[44px] w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white disabled:opacity-40"
            >
              {staffSubmitting ? "Memverifikasi Kunci..." : "Masuk Portal Moderator / Admin"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
