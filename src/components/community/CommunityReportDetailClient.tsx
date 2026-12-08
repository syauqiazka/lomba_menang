"use client";

import { useEffect, useState, FormEvent } from "react";
import Link from "next/link";
import { ShareSummaryButton } from "@/components/ui/ShareSummaryButton";
import { useAuthSession } from "@/hooks/useAuthSession";
import { CustomSelect } from "@/components/ui/CustomSelect";
import type {
  CommunityAbuseCategory,
  CommunityClaimStatus,
  CommunityModerationStatus,
  PublicCommunityReportDetailDTO,
} from "@/types/community";

const CLAIM_BADGE: Record<CommunityClaimStatus, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-900 border-emerald-200",
  UNVERIFIED: "bg-amber-50 text-amber-900 border-amber-200",
  DISPUTED: "bg-orange-50 text-orange-900 border-orange-200",
  FALSE: "bg-red-50 text-red-900 border-red-200",
};

const ABUSE_CATEGORIES: Array<{ value: CommunityAbuseCategory; label: string }> = [
  { value: "PERSONAL_FUNDRAISING", label: "Penggalangan Dana Pribadi / Rekening / QRIS" },
  { value: "FRAUDULENT_CLAIM", label: "Klaim Bencana Palsu / Penipuan" },
  { value: "DELIBERATE_MISINFORMATION", label: "Disinformasi Disengaja" },
  { value: "VICTIM_IDENTITY_EXPOSURE", label: "Kebocoran Identitas Korban / Anak" },
  { value: "HARASSMENT", label: "Pelecehan / Intimidasi" },
  { value: "REPEATED_SPAM", label: "Spam Berulang" },
  { value: "MALICIOUS_LINK", label: "Tautan Berbahaya" },
];

export function CommunityReportDetailClient({ reportId }: { reportId: string }) {
  const { authenticated } = useAuthSession();
  const [report, setReport] = useState<PublicCommunityReportDetailDTO | null>(null);
  const [moderationStatus, setModerationStatus] = useState<CommunityModerationStatus | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [abuseCat, setAbuseCat] = useState<CommunityAbuseCategory>("DELIBERATE_MISINFORMATION");
  const [abuseDesc, setAbuseDesc] = useState("");
  const [abuseNotice, setAbuseNotice] = useState<string | null>(null);

  const [appealReason, setAppealReason] = useState("");
  const [appealNotice, setAppealNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`/api/community/reports/${encodeURIComponent(reportId)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as {
          report?: PublicCommunityReportDetailDTO;
          moderationStatus?: CommunityModerationStatus;
          isOwnerOrStaffPreview?: boolean;
          error?: { message?: string };
        };
        if (!active) return;
        if (!res.ok || !data.report) {
          setErrorMsg(data.error?.message ?? "Laporan tidak ditemukan atau belum dipublikasikan.");
        } else {
          setReport(data.report);
          setModerationStatus(data.moderationStatus ?? null);
          setIsPreview(Boolean(data.isOwnerOrStaffPreview));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId]);

  async function handleAbuseSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAbuseNotice(null);
    const res = await fetch("/api/community/abuse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportId,
        category: abuseCat,
        description: abuseDesc,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setAbuseNotice(
      res.ok
        ? "Laporan penyalahgunaan berhasil dicatat ke antrean moderator."
        : data.error?.message ?? "Gagal mengirim laporan (pastikan Anda sudah masuk sesi)."
    );
    if (res.ok) setAbuseDesc("");
  }

  async function handleAppealSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAppealNotice(null);
    const res = await fetch("/api/community/appeals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        reportId,
        reason: appealReason,
      }),
    });
    const data = (await res.json()) as { error?: { message?: string } };
    setAppealNotice(
      res.ok
        ? "Pengajuan banding diterima dan masuk antrean peninjauan manusia."
        : data.error?.message ?? "Gagal mengajukan banding."
    );
    if (res.ok) setAppealReason("");
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 text-sm text-secondary-text">
        Memuat detail laporan komunitas...
      </div>
    );
  }

  if (errorMsg || !report) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 space-y-3">
        <p className="font-semibold text-primary">{errorMsg ?? "Laporan tidak tersedia."}</p>
        <Link
          href="/community"
          className="min-h-[38px] inline-flex items-center rounded-xl border border-border bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-primary hover:bg-secondary-background transition-colors"
        >
          ← Kembali ke Umpan Komunitas
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isPreview && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <strong>Pratinjau Privat ({moderationStatus}):</strong> Laporan ini belum disetujui untuk
          publik dan hanya terlihat oleh pelapor atau tim moderator.
        </div>
      )}

      <article className="rounded-xl border border-border bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 font-medium text-indigo-900">
            {report.sourceBadgeLabel}
          </span>
          <span className="rounded-full border border-border bg-secondary-background px-3 py-1 font-mono text-primary">
            Status Verifikasi: {report.verificationLabel}
          </span>
          <span className="rounded-full border border-border bg-white px-3 py-1 text-secondary-text">
            {report.category}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-primary">
            {report.title}
          </h2>
          <div className="flex-shrink-0">
            <ShareSummaryButton
              title={report.title}
              summary={`${report.generalLocation} — ${report.description}`}
              attribution="Laporan Komunitas Terverifikasi (Bukan pernyataan resmi pemerintah) — ResQMap"
              path={`/community/${report.id}`}
            />
          </div>
        </div>

        {report.correctionNotice && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
            <strong>Koreksi Pasca-Publikasi:</strong> {report.correctionNotice}
          </div>
        )}

        <p className="text-sm sm:text-base text-primary-text leading-relaxed whitespace-pre-wrap">
          {report.description}
        </p>

        <dl className="grid gap-3 sm:grid-cols-3 border-t border-b border-border/70 py-4 text-xs">
          <div>
            <dt className="text-secondary-text">Lokasi Umum</dt>
            <dd className="font-medium text-primary mt-0.5">{report.generalLocation}</dd>
          </div>
          <div>
            <dt className="text-secondary-text">Waktu Observasi</dt>
            <dd className="font-mono text-primary mt-0.5">
              {report.observedAt ? new Date(report.observedAt).toLocaleString("id-ID") : "-"}
            </dd>
          </div>
          <div>
            <dt className="text-secondary-text">Pembaruan Terakhir</dt>
            <dd className="font-mono text-primary mt-0.5">
              {new Date(report.updatedAt).toLocaleString("id-ID")}
            </dd>
          </div>
        </dl>

        {/* Claim-by-claim verification */}
        <section className="space-y-2.5">
          <h2 className="font-display text-lg font-semibold text-primary">
            Rincian Verifikasi per Klaim
          </h2>
          <div className="space-y-2">
            {report.claims.map((cl) => (
              <div
                key={cl.id}
                className="rounded-lg border border-border bg-secondary-background/40 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-medium text-primary">{cl.claimText}</div>
                  {cl.evidenceReference && (
                    <div className="text-secondary-text mt-0.5">Rujukan: {cl.evidenceReference}</div>
                  )}
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 font-mono ${CLAIM_BADGE[cl.status]}`}>
                  {cl.status}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Approved Evidence */}
        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-primary">
            Bukti &amp; Referensi Publik
          </h2>
          {report.approvedEvidence.length === 0 ? (
            <p className="text-xs text-secondary-text">
              Belum ada berkas bukti yang disetujui untuk ditampilkan secara publik.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {report.approvedEvidence.map((ev) => (
                <li key={ev.id}>
                  <a
                    href={`/api/community/evidence/${ev.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] inline-flex items-center rounded-lg border border-border bg-secondary-background/50 px-3 py-1.5 font-medium text-primary hover:bg-secondary-background transition-colors"
                  >
                    {ev.originalFilename} ({ev.mimeType})
                  </a>
                </li>
              ))}
            </ul>
          )}
          {report.optionalReferenceUrl && (
            <p className="text-xs text-secondary-text">
              Referensi pelapor:{" "}
              <a
                href={report.optionalReferenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline break-all text-primary"
              >
                {report.optionalReferenceUrl}
              </a>
            </p>
          )}
        </section>

        {/* Verification Timeline (no internal moderator notes exposed) */}
        <section className="space-y-2">
          <h2 className="font-display text-lg font-semibold text-primary">
            Linimasa Verifikasi &amp; Koreksi
          </h2>
          <div className="space-y-2 text-xs">
            {report.timeline.map((ev, idx) => (
              <div key={idx} className="rounded-lg border border-border/80 bg-[#faf9f5] p-3">
                <div className="font-mono text-[11px] text-secondary-text">
                  {new Date(ev.createdAt).toLocaleString("id-ID")} | {ev.action}
                </div>
                <div className="text-primary mt-0.5">{ev.publicReason}</div>
                {ev.externalSourceReferences && (
                  <div className="text-secondary-text mt-0.5">
                    Sumber eksternal: {ev.externalSourceReferences}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </article>

      {/* Report Abuse & Appeal Forms (Login-gated) */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-white p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-primary">
            Laporkan Pelanggaran Konten
          </h2>
          {!authenticated ? (
            <div className="space-y-3 text-xs text-secondary-text">
              <p>Anda harus masuk terlebih dahulu untuk melaporkan dugaan pelanggaran pada laporan ini.</p>
              <Link
                href={`/login?next=/community/${encodeURIComponent(reportId)}`}
                className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-white px-4 py-2 text-xs font-medium text-primary"
              >
                Masuk untuk Melaporkan →
              </Link>
            </div>
          ) : (
            <form onSubmit={handleAbuseSubmit} className="space-y-2.5">
              <CustomSelect
                ariaLabel="Kategori laporan pelanggaran"
                value={abuseCat}
                onChange={(val) => setAbuseCat(val as CommunityAbuseCategory)}
                options={ABUSE_CATEGORIES}
              />
              <textarea
                required
                minLength={10}
                rows={3}
                value={abuseDesc}
                onChange={(e) => setAbuseDesc(e.target.value)}
                placeholder="Jelaskan dugaan pelanggaran atau tautan berbahaya..."
                className="w-full rounded-lg border border-border bg-white px-3 py-2 text-xs"
              />
              {abuseNotice && <p className="text-xs text-primary">{abuseNotice}</p>}
              <button
                type="submit"
                className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-medium text-red-900"
              >
                Kirim Laporan Pelanggaran
              </button>
            </form>
          )}
        </section>

        <section className="rounded-xl border border-border bg-white p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-primary">
            Ajukan Banding (Khusus Pemilik Laporan)
          </h2>
          {!authenticated ? (
            <div className="space-y-3 text-xs text-secondary-text">
              <p>Masuk sebagai pemilik laporan untuk mengajukan peninjauan ulang (banding).</p>
              <Link
                href={`/login?next=/community/${encodeURIComponent(reportId)}`}
                className="min-h-[44px] inline-flex items-center rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white"
              >
                Masuk untuk Ajukan Banding →
              </Link>
            </div>
          ) : (
            <form onSubmit={handleAppealSubmit} className="space-y-2.5">
              <textarea
                required
                minLength={10}
                rows={4}
                value={appealReason}
                onChange={(e) => setAppealReason(e.target.value)}
                placeholder="Sertakan alasan banding dan penjelasan bukti tambahan apabila laporan ditolak atau ditandai..."
                className="w-full rounded-lg border border-border bg-white px-3 py-2 text-xs"
              />
              {appealNotice && <p className="text-xs text-primary">{appealNotice}</p>}
              <button
                type="submit"
                className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-xs font-medium text-white"
              >
                Ajukan Peninjauan Ulang (Banding)
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
