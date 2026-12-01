"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { useAuthSession } from "@/hooks/useAuthSession";
import type {
  CommunityReportCategory,
  CommunityReportRecord,
  CommunitySafetyCheckRecord,
} from "@/types/community";

const PROVINCE_CHOICES = [
  { code: "11", name: "Aceh" },
  { code: "12", name: "Sumatera Utara" },
  { code: "13", name: "Sumatera Barat" },
  { code: "14", name: "Riau" },
  { code: "16", name: "Sumatera Selatan" },
  { code: "31", name: "DKI Jakarta" },
  { code: "32", name: "Jawa Barat" },
  { code: "33", name: "Jawa Tengah" },
  { code: "34", name: "DI Yogyakarta" },
  { code: "35", name: "Jawa Timur" },
  { code: "36", name: "Banten" },
  { code: "51", name: "Bali" },
  { code: "52", name: "Nusa Tenggara Barat" },
  { code: "53", name: "Nusa Tenggara Timur" },
  { code: "61", name: "Kalimantan Barat" },
  { code: "63", name: "Kalimantan Selatan" },
  { code: "64", name: "Kalimantan Timur" },
  { code: "71", name: "Sulawesi Utara" },
  { code: "72", name: "Sulawesi Tengah" },
  { code: "73", name: "Sulawesi Selatan" },
  { code: "74", name: "Sulawesi Tenggara" },
  { code: "81", name: "Maluku" },
  { code: "82", name: "Maluku Utara" },
  { code: "93", name: "Papua Selatan" },
];

export function CommunityCreateClient() {
  const { loading, authenticated, user, logout } = useAuthSession();
  const [myReports, setMyReports] = useState<CommunityReportRecord[]>([]);

  const [category, setCategory] = useState<CommunityReportCategory>("DISASTER_CONDITION");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [provinceCode, setProvinceCode] = useState("11");
  const [regencyName, setRegencyName] = useState("");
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
  const [evidenceStatus, setEvidenceStatus] = useState<string | null>(null);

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

    const provObj = PROVINCE_CHOICES.find((p) => p.code === provinceCode) ?? {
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
            className="min-h-[38px] rounded-lg border border-border px-3 py-1"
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
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <section className="lg:col-span-8 rounded-3xl border border-border bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(11,13,15,0.04)]">
          <h2 className="font-display text-xl font-semibold text-primary mb-4">
            Formulir Laporan Lapangan Terstruktur
          </h2>
          <form onSubmit={handleSubmitReport} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-secondary-text mb-1">
              Kategori Laporan (Non-Donasi) *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CommunityReportCategory)}
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
            >
              <option value="DISASTER_CONDITION">1. Kondisi Bencana di Lapangan</option>
              <option value="INFRASTRUCTURE_DAMAGE">2. Kerusakan Infrastruktur</option>
              <option value="ROAD_ACCESS">3. Kondisi Jalan &amp; Akses Publik</option>
              <option value="EVACUATION_SHELTER">4. Informasi Evakuasi &amp; Posko</option>
              <option value="COMMUNITY_NEEDS">5. Kebutuhan Warga Terdampak</option>
              <option value="PUBLIC_FACILITY">6. Kondisi Fasilitas Umum</option>
              <option value="VERIFIED_FIELD_UPDATE">7. Pembaruan Lapangan Terverifikasi</option>
            </select>
          </div>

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
            <label className="block text-xs font-medium text-secondary-text mb-1">
              Deskripsi Pengamatan Lapangan *
            </label>
            <textarea
              required
              minLength={15}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan kondisi faktual tanpa mencantumkan nomor telepon pribadi, NIK, alamat rumah persis, rekening, QRIS, atau e-wallet."
              className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">Provinsi *</label>
              <select
                value={provinceCode}
                onChange={(e) => setProvinceCode(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              >
                {PROVINCE_CHOICES.map((p) => (
                  <option key={p.code} value={p.code}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">Kabupaten/Kota *</label>
              <input
                type="text"
                required
                value={regencyName}
                onChange={(e) => setRegencyName(e.target.value)}
                placeholder="Contoh: Kab. Aceh Tamiang"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Kecamatan (Internal Verif)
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
                Desa/Kelurahan (Maks. Presisi Publik)
              </label>
              <input
                type="text"
                value={villageName}
                onChange={(e) => setVillageName(e.target.value)}
                placeholder="Opsional jika aman"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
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

          {submitError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              {submitError}
            </div>
          )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-full bg-[#0f3548] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#16697a] disabled:opacity-40 cursor-pointer"
            >
              {submitting ? "Memeriksa & Mengirim..." : "Kirim ke Antrean Moderasi →"}
            </button>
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

              <form onSubmit={handleUploadEvidence} className="pt-2 border-t border-border flex flex-wrap items-center gap-2.5">
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                  className="text-xs"
                />
                <button
                  type="submit"
                  disabled={!evidenceFile}
                  className="min-h-[44px] rounded-full border border-border bg-white px-4 py-1.5 text-xs font-medium text-primary disabled:opacity-40"
                >
                  Unggah Bukti Pendukung Privat
                </button>
                {evidenceStatus && <span className="text-xs text-primary">{evidenceStatus}</span>}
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
