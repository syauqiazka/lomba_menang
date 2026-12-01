"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { useAuthSession } from "@/hooks/useAuthSession";
import type {
  ApplicantType,
  FundraisingCampaignApplicationRecord,
  PrivateEvidenceRecord,
  PublicPlatformDTO,
} from "@/types/donation";

export function CampaignApplicationClient() {
  const { loading, authenticated, user, logout } = useAuthSession();
  const [platforms, setPlatforms] = useState<PublicPlatformDTO[]>([]);
  const [myApps, setMyApps] = useState<FundraisingCampaignApplicationRecord[]>([]);

  // Application form state
  const [applicantType, setApplicantType] = useState<ApplicantType>("OFFICIAL_ORGANIZATION");
  const [organizationLegalName, setOrganizationLegalName] = useState("");
  const [organizationRegNumber, setOrganizationRegNumber] = useState("");
  const [groupName, setGroupName] = useState("");
  const [authorizedRepresentative, setAuthorizedRepresentative] = useState("");
  const [title, setTitle] = useState("");
  const [purpose, setPurpose] = useState("");
  const [description, setDescription] = useState("");
  const [disasterContext, setDisasterContext] = useState("");
  const [provinceCode, setProvinceCode] = useState("");
  const [regencyCode, setRegencyCode] = useState("");
  const [beneficiaryDescription, setBeneficiaryDescription] = useState("");
  const [relationshipToBeneficiaries, setRelationshipToBeneficiaries] = useState("");
  const [externalPlatformId, setExternalPlatformId] = useState("plat_pmi");
  const [externalCampaignUrl, setExternalCampaignUrl] = useState("");
  const [campaignExpiresAt, setCampaignExpiresAt] = useState("");
  const [accountabilityPlan, setAccountabilityPlan] = useState("");
  const [legalBasisNotes, setLegalBasisNotes] = useState("");
  const [acceptedDisclosures, setAcceptedDisclosures] = useState(false);

  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Private evidence upload state
  const [selectedAppId, setSelectedAppId] = useState("");
  const [docType, setDocType] = useState<PrivateEvidenceRecord["documentType"]>("IDENTITY_DOC");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/donations/platforms", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ platforms?: PublicPlatformDTO[] }>) : null))
      .then((pd) => {
        if (active && pd) setPlatforms(pd.platforms ?? []);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    fetch("/api/donations/applications", { cache: "no-store" })
      .then((r) =>
        r.ok ? (r.json() as Promise<{ applications?: FundraisingCampaignApplicationRecord[] }>) : null
      )
      .then((ad) => {
        if (!active || !ad) return;
        const list = ad.applications ?? [];
        setMyApps(list);
        if (list.length > 0) setSelectedAppId((prev) => prev || list[0].id);
      });
    return () => {
      active = false;
    };
  }, [authenticated]);

  async function refreshApps() {
    const appRes = await fetch("/api/donations/applications", { cache: "no-store" });
    if (appRes.ok) {
      const ad = (await appRes.json()) as {
        applications?: FundraisingCampaignApplicationRecord[];
      };
      const list = ad.applications ?? [];
      setMyApps(list);
      if (list.length > 0 && !selectedAppId) {
        setSelectedAppId(list[0].id);
      }
    }
  }

  async function handleSubmitApplication(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setSubmitMessage(null);
    setSubmitError(null);

    try {
      const res = await fetch("/api/donations/applications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          applicantType,
          organizationLegalName: organizationLegalName || undefined,
          organizationRegNumber: organizationRegNumber || undefined,
          groupName: groupName || undefined,
          authorizedRepresentative,
          title,
          purpose,
          description,
          disasterContext,
          provinceCode: provinceCode || undefined,
          regencyCode: regencyCode || undefined,
          beneficiaryDescription,
          relationshipToBeneficiaries,
          externalPlatformId,
          externalCampaignUrl,
          campaignExpiresAt,
          accountabilityPlan,
          legalBasisNotes: legalBasisNotes || undefined,
          acceptedDisclosures,
        }),
      });
      const data = (await res.json()) as {
        application?: FundraisingCampaignApplicationRecord;
        error?: { message?: string };
      };
      if (!res.ok) {
        setSubmitError(data.error?.message ?? "Pengajuan ditolak.");
      } else if (data.application) {
        setSubmitMessage(
          `Pengajuan "${data.application.title}" berhasil dicatat dengan status ${data.application.applicationStatus}. Silakan unggah dokumen verifikasi privat di bawah.`
        );
        setSelectedAppId(data.application.id);
        setTitle("");
        setPurpose("");
        setDescription("");
        await refreshApps();
      }
    } catch {
      setSubmitError("Koneksi jaringan gagal saat mengirim pengajuan.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEvidenceUpload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedAppId || !selectedFile) return;
    setUploadStatus("Mengunggah dokumen privat...");

    const formData = new FormData();
    formData.set("applicationId", selectedAppId);
    formData.set("documentType", docType);
    formData.set("file", selectedFile);

    const res = await fetch("/api/donations/evidence", {
      method: "POST",
      body: formData,
    });
    const data = (await res.json()) as {
      evidence?: { id: string; originalFilename: string };
      error?: { message?: string };
    };
    if (!res.ok) {
      setUploadStatus(`Gagal: ${data.error?.message ?? "Berkas ditolak."}`);
    } else {
      setUploadStatus(
        `Berhasil disimpan secara privat (${data.evidence?.originalFilename ?? "dokumen"}). Tidak akan dipublikasikan ke URL umum.`
      );
      setSelectedFile(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-white p-6 text-sm text-secondary-text">
        Memeriksa status login...
      </div>
    );
  }

  /* Strict Login Gate: Guests must authenticate before accessing the campaign submission form */
  if (!authenticated || !user) {
    return (
      <section className="rounded-xl border border-primary/25 bg-white p-8 max-w-2xl mx-auto space-y-5">
        <div className="space-y-2">
          <span className="inline-block rounded-full border border-amber-300 bg-amber-50 px-3 py-0.5 text-xs font-medium text-amber-900">
            Wajib Masuk Terlebih Dahulu
          </span>
          <h2 className="font-display text-2xl font-bold text-primary">
            Masuk untuk Mengajukan Verifikasi Kampanye Donasi Eksternal
          </h2>
          <p className="text-sm text-secondary-text leading-relaxed">
            Pengajuan kampanye kemanusiaan eksternal memerlukan pengisian dokumen identitas,
            legalitas, dan persetujuan penerima manfaat secara privat. Anda wajib masuk terlebih
            dahulu agar berkas verifikasi terlindungi dan terikat ke akun Anda.
          </p>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/login?next=/bantuan/ajukan-kampanye"
            className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-white"
          >
            Masuk untuk Ajukan Kampanye →
          </Link>
          <Link
            href="/bantuan/donasi"
            className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-5 py-2.5 text-sm font-medium text-primary"
          >
            Lihat Direktori Donasi Eksternal
          </Link>
        </div>
      </section>
    );
  }

  const approvedPlatforms = platforms.filter((p) => p.verificationStatus === "APPROVED");

  return (
    <div className="space-y-8">
      {/* Compact Authenticated Bar */}
      <section className="rounded-xl border border-border bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-mono text-emerald-900">
            {user.role === "APPLICANT" ? "PENGGUNA" : user.role}
          </span>
          <span>
            Masuk sebagai pemohon: <strong>{user.displayName}</strong>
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

      {/* 2-Column Split Form + Sticky Verification Checklist (Al-Ihsan Inspired) */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <section className="lg:col-span-8 rounded-3xl border border-border bg-white p-6 sm:p-8 shadow-[0_1px_4px_rgba(11,13,15,0.04)]">
          <h2 className="font-display text-xl font-semibold text-primary mb-1">
            Formulir Pengajuan Kampanye Eksternal
          </h2>
          <p className="text-xs text-secondary-text mb-5">
            Pilih kategori pemohon sesuai status hukum/organisasi Anda. Pemohon komunitas dan individu wajib
            mengunggah dokumen identitas serta otorisasi penerima manfaat secara privat.
          </p>

          <form onSubmit={handleSubmitApplication} className="space-y-4">
          <div>
            <label htmlFor="applicant-type" className="block text-xs font-medium text-secondary-text mb-1">
              Tipe Pemohon
            </label>
            <select
              id="applicant-type"
              value={applicantType}
              onChange={(e) => setApplicantType(e.target.value as ApplicantType)}
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-primary"
            >
              <option value="OFFICIAL_ORGANIZATION">Organisasi Resmi / Lembaga Kemanusiaan</option>
              <option value="COMMUNITY_GROUP">Kelompok Komunitas / Relawan Lokal</option>
              <option value="INDIVIDUAL">Individu (Memerlukan Verifikasi Diperketat)</option>
            </select>
          </div>

          {applicantType === "OFFICIAL_ORGANIZATION" && (
            <div className="grid gap-3 sm:grid-cols-2 rounded-lg border border-sky-200 bg-sky-50/50 p-4">
              <div>
                <label className="block text-xs font-medium text-sky-950 mb-1">
                  Nama Legal Organisasi *
                </label>
                <input
                  type="text"
                  required
                  value={organizationLegalName}
                  onChange={(e) => setOrganizationLegalName(e.target.value)}
                  placeholder="Contoh: Yayasan Kemanusiaan Nusantara"
                  className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-sky-950 mb-1">
                  Nomor Registrasi / SK AHU / Izin PUB
                </label>
                <input
                  type="text"
                  value={organizationRegNumber}
                  onChange={(e) => setOrganizationRegNumber(e.target.value)}
                  placeholder="Contoh: SK AHU-00123 / Izin Kemensos"
                  className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          {applicantType === "COMMUNITY_GROUP" && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-4">
              <label className="block text-xs font-medium text-teal-950 mb-1">
                Nama Kelompok Komunitas / Relawan Daerah *
              </label>
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="Contoh: Forum Relawan Siaga Bencana Desa Mekar"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
          )}

          {applicantType === "INDIVIDUAL" && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950 leading-relaxed">
              <strong>Ketentuan Khusus Pemohon Individu:</strong> Dilarang mencantumkan nomor KTP,
              alamat rumah pribadi, nomor rekening bank pribadi, QRIS pribadi, atau e-wallet pribadi pada
              deskripsi publik. Bukti identitas dan surat persetujuan penerima manfaat wajib diunggah
              di bagian dokumen privat setelah mengirim formulir ini.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Penanggung Jawab / Perwakilan Resmi *
              </label>
              <input
                type="text"
                required
                value={authorizedRepresentative}
                onChange={(e) => setAuthorizedRepresentative(e.target.value)}
                placeholder="Nama lengkap penanggung jawab"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Konteks Bencana / Kemanusiaan *
              </label>
              <input
                type="text"
                required
                value={disasterContext}
                onChange={(e) => setDisasterContext(e.target.value)}
                placeholder="Contoh: Banjir & Longsor Aceh 2026"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary-text mb-1">
              Judul Kampanye *
            </label>
            <input
              type="text"
              required
              minLength={5}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul kampanye yang jelas dan faktual"
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary-text mb-1">
              Tujuan Kampanye *
            </label>
            <input
              type="text"
              required
              minLength={10}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Misal: Pengadaan air bersih, tenda darurat, dan paket logistik posko warga"
              className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-secondary-text mb-1">
              Deskripsi Kebutuhan Lapangan &amp; Rencana Penyaluran (Publik) *
            </label>
            <textarea
              required
              minLength={20}
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Uraikan kebutuhan berbasis fakta lapangan. Jangan cantumkan rekening pribadi, QRIS pribadi, NIK, atau nomor telepon pribadi."
              className="w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Deskripsi Penerima Manfaat (Umum/Non-PII) *
              </label>
              <input
                type="text"
                required
                minLength={10}
                value={beneficiaryDescription}
                onChange={(e) => setBeneficiaryDescription(e.target.value)}
                placeholder="Misal: 120 KK pengungsi banjir di Kec. Karang Baru"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Hubungan Pemohon dengan Penerima Manfaat *
              </label>
              <input
                type="text"
                required
                minLength={5}
                value={relationshipToBeneficiaries}
                onChange={(e) => setRelationshipToBeneficiaries(e.target.value)}
                placeholder="Misal: Koordinator posko desa / tim cabang resmi"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Kode Provinsi (2 Digit, Opsional)
              </label>
              <input
                type="text"
                value={provinceCode}
                onChange={(e) => setProvinceCode(e.target.value)}
                placeholder="Contoh: 11, 53"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Kode Kab/Kota (4 Digit, Opsional)
              </label>
              <input
                type="text"
                value={regencyCode}
                onChange={(e) => setRegencyCode(e.target.value)}
                placeholder="Contoh: 5307"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Platform Eksternal (Berstatus APPROVED) *
              </label>
              <select
                value={externalPlatformId}
                onChange={(e) => setExternalPlatformId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              >
                {approvedPlatforms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.officialDomain})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                URL Kampanye Asli (HTTPS) *
              </label>
              <input
                type="url"
                required
                value={externalCampaignUrl}
                onChange={(e) => setExternalCampaignUrl(e.target.value)}
                placeholder="https://pmi.or.id/donasi-bencana"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Tanggal Berakhir Kampanye *
              </label>
              <input
                type="date"
                required
                value={campaignExpiresAt}
                onChange={(e) => setCampaignExpiresAt(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Rencana Pelaporan &amp; Akuntabilitas *
              </label>
              <input
                type="text"
                required
                minLength={10}
                value={accountabilityPlan}
                onChange={(e) => setAccountabilityPlan(e.target.value)}
                placeholder="Misal: Laporan penyaluran mingguan & berita acara serah terima"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Catatan Dasar Hukum / Izin PUB (UU 9/1961 · Permensos 8/2021)
              </label>
              <input
                type="text"
                value={legalBasisNotes}
                onChange={(e) => setLegalBasisNotes(e.target.value)}
                placeholder="Misal: Di bawah izin PUB lembaga induk / Dinsos"
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-border bg-secondary-background/50 p-3.5 text-xs text-primary-text cursor-pointer">
            <input
              type="checkbox"
              required
              checked={acceptedDisclosures}
              onChange={(e) => setAcceptedDisclosures(e.target.checked)}
              className="mt-0.5 h-4 w-4"
            />
            <span>
              Saya memahami bahwa pengajuan tidak menjamin persetujuan, data dan identitas akan
              diverifikasi, tambahan bukti dapat diminta, kampanye wajib mematuhi hukum PUB Indonesia,
              dan Bismillah Menang <strong>tidak mengumpulkan donasi</strong> (seluruh transaksi terjadi
              pada platform eksternal yang disetujui).
            </span>
          </label>

          {submitError && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              {submitError}
            </div>
          )}
          {submitMessage && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              {submitMessage}
            </div>
          )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] rounded-full bg-[#0f3548] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#16697a] disabled:opacity-40 cursor-pointer"
            >
              {submitting ? "Mengirim Pengajuan..." : "Kirim Pengajuan untuk Tinjauan →"}
            </button>
          </form>
        </section>

        {/* Sticky Live Verification & PUB Legal Checklist Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-3xl bg-gradient-to-b from-[#0b2738] to-[#13455c] text-white p-6 space-y-5 shadow-lg border border-sky-200/20">
          <div className="space-y-1.5">
            <span className="inline-block rounded-full border border-white/20 bg-white/10 px-3 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#fde047]">
              Checklist Verifikasi Live
            </span>
            <h3 className="font-display text-xl font-semibold text-white">
              {applicantType === "OFFICIAL_ORGANIZATION"
                ? "Syarat Organisasi Resmi"
                : applicantType === "COMMUNITY_GROUP"
                  ? "Syarat Kelompok Komunitas"
                  : "Syarat Individu (Diperketat)"}
            </h3>
            <p className="text-xs text-white/70 leading-relaxed">
              Setiap pengajuan wajib memenuhi poin pemeriksaan di bawah sebelum dapat ditayangkan di Direktori Donasi Eksternal.
            </p>
          </div>

          <ul className="space-y-2.5 text-xs text-white/85 border-t border-b border-white/15 py-4">
            {(applicantType === "OFFICIAL_ORGANIZATION"
              ? [
                  "Nama hukum & nomor registrasi lembaga resmi",
                  "Penanggung jawab terotorisasi & kanal kontak aktif",
                  "Hubungan jelas dengan wilayah/korban terdampak",
                  "Izin Pengumpulan Uang/Barang (UU 9/1961 · Permensos 8/2021)",
                  "Tautan mengarah ke platform eksternal APPROVED",
                ]
              : applicantType === "COMMUNITY_GROUP"
                ? [
                    "Identitas kelompok & penanggung jawab resmi",
                    "Surat/bukti otorisasi dari komunitas setempat",
                    "Konfirmasi hubungan langsung dengan warga terdampak",
                    "Kepatuhan PUB & bukti kebutuhan lapangan (unggah privat)",
                    "Penyaluran wajib lewat platform eksternal disetujui",
                  ]
                : [
                    "Verifikasi identitas penanggung jawab (disimpan privat)",
                    "Bukti hubungan & persetujuan tertulis penerima manfaat",
                    "Bukti kebutuhan mendesak di lapangan",
                    "Penyelenggara eksternal terverifikasi & kepatuhan izin PUB",
                    "Rencana pelaporan berkala & akuntabilitas publik",
                  ]
            ).map((req) => (
              <li key={req} className="flex items-start gap-2">
                <span className="text-[#4ade80] font-bold flex-shrink-0" aria-hidden="true">
                  ✓
                </span>
                <span>{req}</span>
              </li>
            ))}
          </ul>

          <div className="rounded-2xl bg-white/8 border border-white/15 p-3.5 text-[11px] text-white/75 space-y-1">
            <p className="font-semibold text-white">0% Pemrosesan Dana Internal</p>
            <p>
              Platform tidak pernah meminta nomor rekening penerima pribadi atau pembayaran QRIS langsung di halaman ini.
            </p>
          </div>
        </aside>
      </div>

      {/* Private Evidence Uploader */}
      {myApps.length > 0 && (
        <section className="rounded-xl border border-border bg-white p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-primary">
              Unggah Bukti Verifikasi Privat (Non-Publik)
            </h2>
            <p className="text-xs text-secondary-text">
              Dokumen disimpan di ruang privat terpisah (bukan folder publik), hanya dapat diakses oleh
              pemilik pengajuan dan tim moderator terotorisasi, maks. 5 MB (PDF/JPG/PNG/WEBP).
            </p>
          </div>
          <form onSubmit={handleEvidenceUpload} className="grid gap-3 sm:grid-cols-4 items-end">
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Pilih Pengajuan
              </label>
              <select
                value={selectedAppId}
                onChange={(e) => setSelectedAppId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              >
                {myApps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.applicationStatus})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Jenis Dokumen
              </label>
              <select
                value={docType}
                onChange={(e) =>
                  setDocType(e.target.value as PrivateEvidenceRecord["documentType"])
                }
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 py-2 text-sm"
              >
                <option value="IDENTITY_DOC">Identitas Penanggung Jawab (Privat)</option>
                <option value="BENEFICIARY_AUTHORIZATION">Persetujuan Penerima Manfaat</option>
                <option value="LEGAL_REGISTRATION">Legalitas Organisasi / Izin PUB</option>
                <option value="NEED_PROOF">Bukti Kebutuhan Lapangan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-secondary-text mb-1">
                Berkas (PDF/JPG/PNG/WEBP)
              </label>
              <input
                type="file"
                required
                accept=".pdf,.jpg,.jpeg,.png,.webp"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                className="min-h-[44px] w-full rounded-lg border border-border bg-white px-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white"
            >
              Unggah Privat
            </button>
          </form>
          {uploadStatus && <p className="text-xs text-primary">{uploadStatus}</p>}
        </section>
      )}

      {/* Applicant Status List */}
      {myApps.length > 0 && (
        <section className="rounded-xl border border-border bg-white p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold text-primary mb-3">
            Status Pengajuan Saya ({myApps.length})
          </h2>
          <div className="space-y-2.5">
            {myApps.map((app) => (
              <div
                key={app.id}
                className="rounded-lg border border-border bg-secondary-background/40 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-semibold text-primary text-sm">{app.title}</div>
                  <div className="text-secondary-text">
                    {app.applicantType} · {new Date(app.createdAt).toLocaleString("id-ID")}
                  </div>
                </div>
                <span className="rounded-full border border-border bg-white px-3 py-1 font-mono font-medium text-primary">
                  {app.applicationStatus}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-secondary-text mt-4">
            Kampanye yang disetujui akan tampil di{" "}
            <Link href="/bantuan/donasi" className="underline text-primary">
              Direktori Donasi Eksternal
            </Link>
            .
          </p>
        </section>
      )}
    </div>
  );
}
