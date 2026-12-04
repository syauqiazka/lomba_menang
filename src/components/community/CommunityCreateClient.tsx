"use client";

import { useEffect, useRef, useState, FormEvent, ChangeEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { useAuthSession } from "@/hooks/useAuthSession";
import { INDONESIAN_PROVINCES } from "@/lib/indonesian-admin-codes";
import type {
  CommunityReportCategory,
  CommunityReportRecord,
  CommunitySafetyCheckRecord,
} from "@/types/community";

const CATEGORY_LABELS: Record<CommunityReportCategory, string> = {
  DISASTER_CONDITION: "1. Kondisi Bencana di Lapangan",
  INFRASTRUCTURE_DAMAGE: "2. Kerusakan Infrastruktur",
  ROAD_ACCESS: "3. Kondisi Jalan & Akses Publik",
  EVACUATION_SHELTER: "4. Informasi Evakuasi & Posko",
  COMMUNITY_NEEDS: "5. Kebutuhan Warga Terdampak",
  PUBLIC_FACILITY: "6. Kondisi Fasilitas Umum",
  VERIFIED_FIELD_UPDATE: "7. Pembaruan Lapangan Terverifikasi",
};

interface RegencyGeoJson {
  features?: Array<{ properties?: { name?: string } }>;
}

export function CommunityCreateClient() {
  const { loading, authenticated, user, logout } = useAuthSession();
  const [myReports, setMyReports] = useState<CommunityReportRecord[]>([]);

  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [stepError, setStepError] = useState<string | null>(null);

  const [category, setCategory] = useState<CommunityReportCategory>("DISASTER_CONDITION");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [provinceCode, setProvinceCode] = useState("11");
  const [regencyName, setRegencyName] = useState("");
  const [regencyOptions, setRegencyOptions] = useState<string[]>([]);
  const [regencyLoading, setRegencyLoading] = useState(false);
  const [manualRegencyMode, setManualRegencyMode] = useState(false);
  const [districtName, setDistrictName] = useState("");
  const [villageName, setVillageName] = useState("");
  const [observedAt, setObservedAt] = useState("");
  const [optionalReferenceUrl, setOptionalReferenceUrl] = useState("");
  const [honestyConfirmed, setHonestyConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastCreatedId, setLastCreatedId] = useState<string | null>(null);
  const [safetyResults, setSafetyResults] = useState<CommunitySafetyCheckRecord[]>([]);

  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidencePreviewUrl, setEvidencePreviewUrl] = useState<string | null>(null);
  const [evidenceStatus, setEvidenceStatus] = useState<string | null>(null);

  const regencyCacheRef = useRef<Map<string, string[]>>(new Map());
  const previewUrlRef = useRef<string | null>(null);
  const stepPanelRef = useRef<HTMLDivElement | null>(null);
  const isFirstWizardRender = useRef(true);

  useEffect(() => {
    let active = true;
    const cached = regencyCacheRef.current.get(provinceCode);
    if (cached) {
      Promise.resolve(cached).then((names) => {
        if (!active) return;
        setRegencyOptions(names);
        setRegencyLoading(false);
      });
      return () => {
        active = false;
      };
    }

    fetch(`/geo/regencies/${encodeURIComponent(provinceCode)}.geojson`)
      .then((res) => (res.ok ? (res.json() as Promise<RegencyGeoJson>) : null))
      .then((geo) => {
        if (!active) return;
        const uniqueNames = Array.from(
          new Set(
            (geo?.features ?? [])
              .map((f) => f.properties?.name?.trim())
              .filter((n): n is string => Boolean(n))
          )
        ).sort((a, b) => a.localeCompare(b, "id-ID"));
        regencyCacheRef.current.set(provinceCode, uniqueNames);
        setRegencyOptions(uniqueNames);
      })
      .catch(() => {
        if (!active) return;
        setRegencyOptions([]);
      })
      .finally(() => {
        if (active) setRegencyLoading(false);
      });

    return () => {
      active = false;
    };
  }, [provinceCode]);

  useEffect(() => {
    if (isFirstWizardRender.current) {
      isFirstWizardRender.current = false;
      return;
    }
    const panel = stepPanelRef.current;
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
      { autoAlpha: 1, y: 0, duration: 0.28, ease: "power2.out", clearProps: "transform,opacity,visibility" }
    );
    return () => {
      tween.kill();
    };
  }, [wizardStep]);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  function handleProvinceChange(nextCode: string) {
    setProvinceCode(nextCode);
    setRegencyName("");
    setManualRegencyMode(false);
    setStepError(null);
    const cached = regencyCacheRef.current.get(nextCode);
    if (cached) {
      setRegencyOptions(cached);
      setRegencyLoading(false);
    } else {
      setRegencyLoading(true);
    }
  }

  function handleEvidenceFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setEvidenceFile(file);
    if (file && file.type.startsWith("image/")) {
      const nextUrl = URL.createObjectURL(file);
      previewUrlRef.current = nextUrl;
      setEvidencePreviewUrl(nextUrl);
    } else {
      setEvidencePreviewUrl(null);
    }
  }

  function handleNextStep() {
    setStepError(null);
    if (wizardStep === 1) {
      if (!provinceCode || regencyName.trim().length < 2) {
        setStepError("Pilih provinsi dan kabupaten/kota terdampak terlebih dahulu.");
        return;
      }
      setWizardStep(2);
      return;
    }

    if (wizardStep === 2) {
      if (title.trim().length < 5 || description.trim().length < 15) {
        setStepError("Judul minimal 5 karakter dan deskripsi pengamatan minimal 15 karakter.");
        return;
      }
      if (
        optionalReferenceUrl.trim() &&
        !/^https?:\/\//i.test(optionalReferenceUrl.trim())
      ) {
        setStepError("Tautan referensi opsional harus diawali https:// atau http://.");
        return;
      }
      setWizardStep(3);
    }
  }

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    fetch("/api/community/reports?scope=mine", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<{ reports?: CommunityReportRecord[] }>) : null))
      .then((rd) => {
        if (active && rd) setMyReports(rd.reports ?? []);
      });
    return () => {
      active = false;
    };
  }, [authenticated]);

  async function refreshMine() {
    const repRes = await fetch("/api/community/reports?scope=mine", { cache: "no-store" });
    if (repRes.ok) {
      const rd = (await repRes.json()) as { reports?: CommunityReportRecord[] };
      setMyReports(rd.reports ?? []);
    }
  }

  async function handleSubmitReport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    setSafetyResults([]);

    const provObj = INDONESIAN_PROVINCES.find((p) => p.code === provinceCode) ?? {
      code: provinceCode,
      name: "Provinsi Terpilih",
    };

    try {
      const res = await fetch("/api/community/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          title,
          description,
          provinceCode: provObj.code,
          provinceName: provObj.name,
          regencyName,
          districtName: districtName || undefined,
          villageName: villageName || undefined,
          observedAt: observedAt || undefined,
          optionalReferenceUrl: optionalReferenceUrl || undefined,
          honestyConfirmed,
        }),
      });
      const data = (await res.json()) as {
        report?: { id: string };
        safetyChecks?: CommunitySafetyCheckRecord[];
        error?: { message?: string };
      };
      if (!res.ok) {
        setSubmitError(data.error?.message ?? "Laporan ditolak.");
      } else if (data.report) {
        setLastCreatedId(data.report.id);
        setSafetyResults(data.safetyChecks ?? []);
        setTitle("");
        setDescription("");
        setHonestyConfirmed(false);
        setWizardStep(1);
        await refreshMine();
      }
    } catch {
      setSubmitError("Koneksi gagal saat mengirim laporan.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUploadEvidence(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!lastCreatedId || !evidenceFile) return;
    setEvidenceStatus("Memeriksa & menyimpan bukti secara privat...");

    const form = new FormData();
    form.set("reportId", lastCreatedId);
    form.set("file", evidenceFile);

    const res = await fetch("/api/community/evidence", { method: "POST", body: form });
    const data = (await res.json()) as {
      evidence?: { safetySummary: string };
      error?: { message?: string };
    };
    if (!res.ok) {
      setEvidenceStatus(`Ditolak: ${data.error?.message ?? "Berkas tidak valid."}`);
    } else {
      setEvidenceStatus(
        `Tersimpan di ruang privat (belum publik). Hasil pemeriksaan: ${data.evidence?.safetySummary ?? "OK"}`
      );
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setEvidencePreviewUrl(null);
      setEvidenceFile(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
        Memeriksa status login...
      </div>
    );
  }

  /* Strict Login Gate: Guests cannot see or fill the submission form until logged in */
  if (!authenticated || !user) {
    return (
      <section className="rounded-xl border border-primary/25 bg-white p-8 max-w-2xl mx-auto space-y-5">
        <div className="space-y-2">
          <span className="inline-block rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-xs font-medium text-amber-900">
            Wajib Masuk Terlebih Dahulu
          </span>
          <h2 className="font-display text-2xl font-bold text-primary">
            Masuk untuk Mengirim Laporan Lapangan
          </h2>
          <p className="text-sm text-secondary-text leading-relaxed">
            Untuk mencegah spam, laporan palsu, dan penggalangan dana ilegal, hanya pengguna yang sudah
            masuk yang dapat mengirimkan laporan kondisi bencana dan mengunggah bukti pendukung privat.
            Identitas Anda tetap dirahasiakan dari umpan publik.
          </p>
        </div>

        <ul className="list-disc pl-5 text-xs text-secondary-text space-y-1">
          <li>Pantau status peninjauan laporan Anda di dasbor pribadi.</li>
          <li>Lampirkan foto/dokumen secara aman di ruang penyimpanan privat.</li>
          <li>Ajukan banding apabila ada keputusan moderasi yang perlu ditinjau ulang.</li>
        </ul>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/login?next=/community/create"
            className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white"
          >
            Masuk untuk Buat Laporan →
          </Link>
          <Link
            href="/community/guidelines"
            className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-5 py-2.5 text-sm font-medium text-primary"
          >
            Baca Pedoman Komunitas
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      {/* Compact Authenticated Bar */}
      <section className="rounded-xl border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-mono text-emerald-900">
            {user.role === "APPLICANT" ? "PENGGUNA" : user.role}
          </span>
          <span>
            Masuk sebagai <strong>{user.displayName}</strong> (identitas tetap privat)
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <Link href="/akun" className="underline text-primary">
            Dasbor Saya
          </Link>
          <button
            type="button"
            onClick={() => void logout()}
            className="min-h-[38px] rounded-lg border border-red-300 bg-red-50 px-3 py-1 font-medium text-red-700 hover:bg-red-600 hover:border-red-600 hover:text-white transition-colors cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </section>

      {/* Guided Disclosures */}
      <section className="rounded-xl border border-amber-300 bg-amber-50/70 p-4 text-xs text-amber-950 space-y-1">
        <p className="font-semibold">Pemberitahuan Sebelum Mengirim Laporan:</p>
        <ul className="list-disc pl-5 space-y-0.5">
          <li>Laporan Anda <strong>tidak langsung tampil publik</strong> dan ditinjau moderator terlebih dahulu.</li>
          <li>Laporan yang belum terverifikasi bukan pernyataan resmi BNPB, BMKG, atau pemerintah.</li>
          <li>Informasi palsu, penggalangan dana pribadi (rekening/QRIS/e-wallet), dan penyebaran identitas korban dilarang keras.</li>
          <li>Tidak perlu memasukkan koordinat GPS rumah korban atau data pribadi pengirim ke kolom publik.</li>
        </ul>
      </section>

      {/* 2-Column Split Form + Sticky Privacy & Verification Sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        <section className="min-w-0 lg:col-span-8 rounded-3xl border border-border bg-white p-5 sm:p-8 shadow-[0_1px_4px_rgba(11,13,15,0.04)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-border/80">
            <div>
              <h2 className="font-display text-xl font-semibold text-primary">
                Formulir Laporan Lapangan Terstruktur
              </h2>
              <p className="text-xs text-secondary-text mt-0.5">
                Dipandu 3 tahap verifikasi lokasi &amp; kepatuhan privasi UU PDP (38 Provinsi · 514 Kab/Kota).
              </p>
            </div>
            <span className="font-mono text-xs text-primary bg-secondary-background border border-border px-3 py-1 rounded-full self-start">
              Tahap {wizardStep} / 3
            </span>
          </div>

          {/* Stepper Indicator */}
          <ol className="grid grid-cols-3 gap-2 mb-6" aria-label="Tahap pengisian laporan">
            {(
              [
                [1, "1. Kategori & Wilayah"],
                [2, "2. Kronologi & Sumber"],
                [3, "3. Konfirmasi & Kirim"],
              ] as Array<[1 | 2 | 3, string]>
            ).map(([stepNum, stepLabel]) => {
              const isActive = wizardStep === stepNum;
              const isCompleted = wizardStep > stepNum;
              return (
                <li key={stepNum}>
                  <button
                    type="button"
                    disabled={stepNum > wizardStep}
                    onClick={() => {
                      if (stepNum < wizardStep) {
                        setStepError(null);
                        setWizardStep(stepNum);
                      }
                    }}
                    className={`w-full min-h-[40px] rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      isActive
                        ? "border-[#0f3548] bg-[#0f3548] text-white"
                        : isCompleted
                          ? "border-emerald-200 bg-emerald-50 text-emerald-900 cursor-pointer hover:bg-emerald-100/70"
                          : "border-border bg-secondary-background/50 text-secondary-text cursor-not-allowed"
                    }`}
                  >
                    {isCompleted ? `✓ ${stepLabel}` : stepLabel}
                  </button>
                </li>
              );
            })}
          </ol>

          <form onSubmit={handleSubmitReport} className="space-y-4">
            <div ref={stepPanelRef} className="space-y-4">
              {wizardStep === 1 && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-secondary-text mb-1">
                      Kategori Laporan (Non-Donasi) *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as CommunityReportCategory)}
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-secondary-text mb-1">
                        Provinsi (38 Provinsi BPS) *
                      </label>
                      <select
                        value={provinceCode}
                        onChange={(e) => handleProvinceChange(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                      >
                        {INDONESIAN_PROVINCES.map((p) => (
                          <option key={p.code} value={p.code}>
                            {p.code} — {p.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-secondary-text mb-1">
                        Kabupaten/Kota * {regencyLoading && <span className="text-[11px] font-mono">(memuat daftar...)</span>}
                      </label>
                      {!manualRegencyMode && regencyOptions.length > 0 ? (
                        <select
                          required
                          value={regencyName}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === "__MANUAL__") {
                              setManualRegencyMode(true);
                              setRegencyName("");
                            } else {
                              setRegencyName(val);
                            }
                          }}
                          className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Pilih Kabupaten/Kota ({regencyOptions.length})...</option>
                          {regencyOptions.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                          <option value="__MANUAL__">Lainnya / Ketik Manual...</option>
                        </select>
                      ) : (
                        <div className="space-y-1.5">
                          <input
                            type="text"
                            required
                            value={regencyName}
                            onChange={(e) => setRegencyName(e.target.value)}
                            placeholder="Contoh: Kab. Aceh Tamiang"
                            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                          />
                          {manualRegencyMode && regencyOptions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setManualRegencyMode(false);
                                setRegencyName("");
                              }}
                              className="text-[11px] underline text-primary"
                            >
                              Kembali ke daftar BPS
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-secondary-text mb-1">
                        Kecamatan (Hanya untuk Verifikasi Internal)
                      </label>
                      <input
                        type="text"
                        value={districtName}
                        onChange={(e) => setDistrictName(e.target.value)}
                        placeholder="Opsional"
                        className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-secondary-text mb-1">
                        Desa/Kelurahan (Batas Presisi Publik Maksimal)
                      </label>
                      <input
                        type="text"
                        value={villageName}
                        onChange={(e) => setVillageName(e.target.value)}
                        placeholder="Opsional jika aman dipublikasikan"
                        className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </>
              )}

              {wizardStep === 2 && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-secondary-text mb-1">
                      Judul Laporan *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={5}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Contoh: Jembatan penghubung antar-desa terendam banjir setinggi 80 cm"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-secondary-text">
                        Deskripsi Pengamatan Lapangan *
                      </label>
                      <span className="font-mono text-[11px] text-secondary-text">
                        {description.trim().length} karakter (min. 15)
                      </span>
                    </div>
                    <textarea
                      required
                      minLength={15}
                      rows={5}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Jelaskan kondisi faktual tanpa mencantumkan nomor telepon pribadi, NIK, alamat rumah persis, rekening, QRIS, atau e-wallet."
                      className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-secondary-text mb-1">
                        Tanggal &amp; Waktu Pengamatan (Opsional)
                      </label>
                      <input
                        type="datetime-local"
                        value={observedAt}
                        onChange={(e) => setObservedAt(e.target.value)}
                        className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-secondary-text mb-1">
                        Tautan Referensi / Sumber Pendukung (Opsional)
                      </label>
                      <input
                        type="url"
                        value={optionalReferenceUrl}
                        onChange={(e) => setOptionalReferenceUrl(e.target.value)}
                        placeholder="https://..."
                        className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </>
              )}

              {wizardStep === 3 && (
                <>
                  <div className="rounded-2xl border border-border bg-[#faf9f5] p-4 space-y-2.5 text-xs">
                    <div className="font-semibold text-primary text-sm">
                      Ringkasan Sebelum Dikirim ke Pipeline Keamanan
                    </div>
                    <dl className="grid gap-2 sm:grid-cols-2">
                      <div>
                        <dt className="text-secondary-text">Kategori</dt>
                        <dd className="font-medium text-primary mt-0.5">{CATEGORY_LABELS[category]}</dd>
                      </div>
                      <div>
                        <dt className="text-secondary-text">Wilayah Administratif</dt>
                        <dd className="font-medium text-primary mt-0.5">
                          {regencyName || "-"},{" "}
                          {INDONESIAN_PROVINCES.find((p) => p.code === provinceCode)?.name ?? provinceCode}
                          {villageName ? ` (Kel/Desa ${villageName})` : ""}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-secondary-text">Judul Laporan</dt>
                        <dd className="font-medium text-primary mt-0.5">{title}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-secondary-text">Deskripsi</dt>
                        <dd className="text-primary-text mt-0.5 whitespace-pre-wrap">{description}</dd>
                      </div>
                    </dl>
                  </div>

                  <label className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary-background/50 p-3.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      required
                      checked={honestyConfirmed}
                      onChange={(e) => setHonestyConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4"
                    />
                    <span>
                      Saya menyatakan informasi ini disusun dengan jujur berdasarkan pengamatan atau sumber yang
                      jelas, tidak memuat penggalangan dana pribadi, dan bersedia ditinjau/ditahan demi privasi korban.
                    </span>
                  </label>
                </>
              )}
            </div>

            {stepError && (
              <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                {stepError}
              </div>
            )}

            {submitError && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                {submitError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              {wizardStep > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStepError(null);
                    setWizardStep((wizardStep - 1) as 1 | 2);
                  }}
                  className="min-h-[44px] rounded-full border border-border bg-white px-5 py-2 text-sm font-medium text-primary hover:bg-secondary-background cursor-pointer"
                >
                  ← Sebelumnya
                </button>
              ) : (
                <span className="text-[11px] text-secondary-text">
                  Langkah 1 dari 3 · Data wilayah mengikuti kode resmi BPS
                </span>
              )}

              {wizardStep < 3 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="min-h-[44px] rounded-full bg-[#0f3548] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#16697a] cursor-pointer"
                >
                  Lanjutkan →
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] rounded-full bg-[#0f3548] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#16697a] disabled:opacity-40 cursor-pointer"
                >
                  {submitting ? "Memeriksa & Mengirim..." : "Kirim ke Antrean Moderasi →"}
                </button>
              )}
            </div>
          </form>

          {lastCreatedId && safetyResults.length > 0 && (
            <div className="mt-6 rounded-2xl border border-primary/25 bg-[#faf9f5] p-4 space-y-3">
              <div className="text-sm font-semibold text-primary">
                Laporan dicatat (<code className="font-mono text-xs">{lastCreatedId}</code>) — Hasil Pipeline Keamanan Otomatis:
              </div>
              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                {safetyResults.map((chk) => (
                  <div key={chk.id} className="rounded-xl border border-border bg-white p-2.5">
                    <div className="font-mono font-semibold text-primary">
                      {chk.checkName}: {chk.result} ({chk.riskLevel})
                    </div>
                    <div className="text-secondary-text mt-0.5">{chk.reasonSummary}</div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleUploadEvidence} className="pt-3 border-t border-border space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-primary">
                    Unggah Bukti Pendukung Privat (Opsional)
                  </span>
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-mono text-[11px] text-emerald-900">
                    EXIF/GPS dihapus otomatis saat unggah (UU PDP)
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                    onChange={handleEvidenceFileChange}
                    className="text-xs"
                  />
                  {evidencePreviewUrl && (
                    <div className="relative h-16 w-16 rounded-lg overflow-hidden border border-border bg-white flex-shrink-0">
                      <Image
                        src={evidencePreviewUrl}
                        alt="Pratinjau bukti sebelum diunggah"
                        width={64}
                        height={64}
                        unoptimized
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={!evidenceFile}
                    className="min-h-[44px] rounded-full border border-border bg-white px-4 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background disabled:opacity-40 cursor-pointer"
                  >
                    Unggah Bukti Pendukung Privat
                  </button>
                </div>
                {evidenceStatus && <p className="text-xs text-primary">{evidenceStatus}</p>}
              </form>
            </div>
          )}
        </section>

        {/* Sticky Privacy & Safety Compliance Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-3xl bg-gradient-to-b from-[#0b2738] to-[#13455c] text-white p-6 space-y-5 shadow-lg border border-sky-200/20">
          <div className="space-y-1.5">
            <span className="inline-block rounded-full border border-white/20 bg-white/10 px-3 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#4ade80]">
              Perlindungan Privasi UU PDP
            </span>
            <h3 className="font-display text-xl font-semibold text-white">
              Standar Laporan: {category.replace(/_/g, " ")}
            </h3>
            <p className="text-xs text-white/70 leading-relaxed">
              Sistem otomatis mendeteksi PII, nomor rekening pribadi, dan tautan donasi tidak sah sebelum diteruskan ke moderator manusia.
            </p>
          </div>

          <ul className="space-y-2.5 text-xs text-white/85 border-t border-b border-white/15 py-4">
            <li className="flex items-start gap-2">
              <span className="text-[#4ade80] font-bold flex-shrink-0" aria-hidden="true">✓</span>
              <span>Lokasi publik dibatasi maksimal tingkat desa/kelurahan</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#4ade80] font-bold flex-shrink-0" aria-hidden="true">✓</span>
              <span>Dilarang mencantumkan nomor telepon pribadi, NIK, atau foto wajah anak</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#4ade80] font-bold flex-shrink-0" aria-hidden="true">✓</span>
              <span>Dilarang menyisipkan ajakan transfer, QRIS, atau e-wallet pribadi</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-[#4ade80] font-bold flex-shrink-0" aria-hidden="true">✓</span>
              <span>Bukti lampiran disimpan privat untuk ditinjau moderator</span>
            </li>
          </ul>

          <div className="rounded-2xl bg-white/8 border border-white/15 p-3.5 text-[11px] text-white/75 space-y-1">
            <p className="font-semibold text-white">Bukan Data Resmi Pemerintah</p>
            <p>
              Laporan warga tetap berlabel terpisah dan tidak pernah mengubah angka resmi BNPB, BMKG, maupun Kementerian PU.
            </p>
          </div>
        </aside>
      </div>

      {myReports.length > 0 && (
        <section className="rounded-xl border border-border bg-white p-5 space-y-3">
          <h2 className="font-display text-lg font-semibold text-primary">
            Riwayat Laporan Saya ({myReports.length})
          </h2>
          <div className="space-y-2 text-xs">
            {myReports.map((r) => (
              <div key={r.id} className="rounded-lg border border-border p-3 flex flex-wrap justify-between gap-2">
                <div>
                  <Link href={`/community/${r.id}`} className="font-semibold text-primary hover:underline text-sm">
                    {r.title}
                  </Link>
                  <div className="text-secondary-text">
                    {r.regencyName}, {r.provinceName} · Risiko: {r.overallRiskLevel}
                  </div>
                </div>
                <span className="font-mono rounded-full border border-border px-2.5 py-1">
                  {r.moderationStatus}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
