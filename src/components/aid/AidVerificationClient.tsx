"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useAuthSession } from "@/hooks/useAuthSession";
import {
  AID_CATEGORY_LABELS,
  AID_DELIVERY_STAGE_LABELS,
  AID_VERIFICATION_LABELS,
  type AidDeliveryDTO,
  type AidEvidenceDTO,
  type AidNeedDTO,
  type AidVerificationRecordDTO,
  type AidVerificationStatus,
} from "@/types/aid";

interface VerificationQueueResponse {
  needs: Array<AidNeedDTO & { evidences: AidEvidenceDTO[] }>;
  deliveries: Array<AidDeliveryDTO & { evidences: AidEvidenceDTO[] }>;
  auditTrail: AidVerificationRecordDTO[];
}

export function AidVerificationClient() {
  const { loading, authenticated, user } = useAuthSession();
  const [queue, setQueue] = useState<VerificationQueueResponse | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewEvidenceId, setPreviewEvidenceId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  function renderEvidenceList(evidences: AidEvidenceDTO[]) {
    if (evidences.length === 0) return null;
    const activePreview = evidences.find(
      (ev) => ev.id === previewEvidenceId && ev.mimeType.startsWith("image/")
    );

    return (
      <div className="space-y-2.5">
        <div className="flex flex-wrap gap-2">
          {evidences.map((ev) => {
            const isImage = ev.mimeType.startsWith("image/");
            const isPreviewOpen = previewEvidenceId === ev.id;
            return (
              <div key={ev.id} className="flex flex-wrap items-center gap-1.5">
                {isImage && (
                  <button
                    type="button"
                    aria-expanded={isPreviewOpen}
                    onClick={() => setPreviewEvidenceId(isPreviewOpen ? null : ev.id)}
                    className="min-h-[44px] inline-flex items-center rounded-lg border border-primary/25 bg-[#0f3548]/8 px-3 py-2 text-xs font-medium text-primary hover:bg-[#0f3548]/14 cursor-pointer"
                  >
                    {isPreviewOpen ? "Tutup Pratinjau" : "Pratinjau Foto"}
                  </button>
                )}
                <a
                  href={`/api/aid/evidence/${encodeURIComponent(ev.id)}`}
                  className="min-h-[44px] inline-flex items-center rounded-lg border border-border bg-[#faf8f2] px-3 py-2 text-xs font-medium text-primary underline hover:bg-secondary-background"
                >
                  Unduh Bukti: {ev.fileName}
                </a>
              </div>
            );
          })}
        </div>

        {activePreview && (
          <figure className="rounded-xl border border-border bg-[#faf8f2] p-3 space-y-2">
            <Image
              src={`/api/aid/evidence/${encodeURIComponent(activePreview.id)}?preview=1`}
              alt={`Pratinjau bukti lapangan: ${activePreview.fileName}`}
              width={720}
              height={480}
              unoptimized
              className="w-full max-h-72 object-contain rounded-lg bg-secondary-background/40"
            />
            <figcaption className="font-mono text-xs text-secondary-text">
              {activePreview.fileName} · {Math.max(1, Math.round(activePreview.sizeBytes / 1024))} KB
            </figcaption>
          </figure>
        )}
      </div>
    );
  }

  const isStaff = Boolean(
    authenticated && user && (user.role === "MODERATOR" || user.role === "ADMIN")
  );

  async function refreshQueue() {
    try {
      const res = await fetch("/api/aid/verify", { cache: "no-store" });
      if (!res.ok) {
        const err = (await res.json()) as { error?: { message?: string } };
        setQueueError(err.error?.message ?? "Gagal memuat antrean verifikasi.");
        return;
      }
      const data = (await res.json()) as VerificationQueueResponse;
      setQueue(data);
      setQueueError(null);
    } catch {
      setQueueError("Gagal terhubung ke server verifikasi.");
    }
  }

  useEffect(() => {
    if (!isStaff) return;
    let active = true;
    fetch("/api/aid/verify", { cache: "no-store" })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          const err = (await res.json()) as { error?: { message?: string } };
          setQueueError(err.error?.message ?? "Gagal memuat antrean verifikasi.");
          return;
        }
        const data = (await res.json()) as VerificationQueueResponse;
        if (!active) return;
        setQueue(data);
        setQueueError(null);
      })
      .catch(() => {
        if (!active) return;
        setQueueError("Gagal terhubung ke server verifikasi.");
      });
    return () => {
      active = false;
    };
  }, [isStaff]);

  async function submitDecision(
    targetType: "AID_NEED" | "AID_DELIVERY",
    targetId: string,
    nextStatus: AidVerificationStatus
  ) {
    const notes = (notesById[targetId] ?? "").trim();
    if (notes.length < 5) {
      setFeedback({ type: "err", msg: "Isi catatan verifikasi minimal 5 karakter sebelum memutuskan." });
      return;
    }

    setBusyId(targetId);
    setFeedback(null);
    try {
      const res = await fetch("/api/aid/verify", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId, nextStatus, notes }),
      });
      const data = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setFeedback({ type: "err", msg: data.error?.message ?? "Gagal memproses keputusan." });
        return;
      }
      setNotesById((prev) => ({ ...prev, [targetId]: "" }));
      setFeedback({ type: "ok", msg: `Keputusan ${nextStatus} berhasil dicatat ke audit log.` });
      await refreshQueue();
    } catch {
      setFeedback({ type: "err", msg: "Koneksi gagal saat menyimpan keputusan verifikasi." });
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <div className="h-48 rounded-2xl border border-border bg-white animate-pulse" />;
  }

  if (!isStaff) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-6 max-w-xl mx-auto space-y-3">
        <h2 className="font-display text-lg font-semibold text-amber-950">
          Akses Khusus Verifikator &amp; Administrator ResQMap
        </h2>
        <p className="text-sm text-amber-900">
          Panel ini dilindungi verifikasi peran server-side untuk menjaga integritas status
          terverifikasi kebutuhan warga dan bantuan diterima.
        </p>
        <Link
          href="/login?tab=staff&next=/verifikasi"
          className="min-h-[42px] inline-flex items-center rounded-full bg-primary px-5 py-2 text-xs font-medium text-white"
        >
          Masuk ke Portal Verifikator →
        </Link>
      </div>
    );
  }

  if (queueError) {
    return (
      <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        {queueError}
      </p>
    );
  }

  if (!queue) {
    return <div className="h-64 rounded-2xl border border-border bg-white animate-pulse" />;
  }

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`rounded-xl border p-4 text-xs sm:text-sm ${
            feedback.type === "err"
              ? "border-red-300 bg-red-50 text-red-900"
              : "border-emerald-300 bg-emerald-50 text-emerald-900"
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Needs Queue */}
      <section className="rounded-2xl border border-border bg-white p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-primary">
          Antrean Verifikasi Kebutuhan ({queue.needs.length})
        </h2>
        {queue.needs.length === 0 ? (
          <p className="text-sm text-secondary-text">Belum ada catatan kebutuhan yang masuk antrean.</p>
        ) : (
          <div className="space-y-4">
            {queue.needs.map((n) => (
              <div key={n.id} className="rounded-xl border border-border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-primary text-sm sm:text-base">
                      {n.itemName} ({n.quantity.toLocaleString("id-ID")} {n.unit})
                    </h3>
                    <p className="text-xs text-secondary-text">
                      {n.regionName} ({n.regionCode}) · {AID_CATEGORY_LABELS[n.category]} · Sumber:{" "}
                      {n.sourceName}
                    </p>
                  </div>
                  <span className="rounded-full border border-border bg-secondary-background px-3 py-0.5 font-mono text-xs">
                    {AID_VERIFICATION_LABELS[n.verificationStatus]}
                  </span>
                </div>
                <p className="text-xs text-primary-text">{n.description}</p>
                {renderEvidenceList(n.evidences)}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Catatan verifikasi wajib (min. 5 karakter)..."
                    value={notesById[n.id] ?? ""}
                    onChange={(e) => setNotesById((p) => ({ ...p, [n.id]: e.target.value }))}
                    className="flex-1 min-h-[44px] rounded-lg border border-border px-3 text-sm sm:text-xs"
                  />
                  <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => void submitDecision("AID_NEED", n.id, "VERIFIED")}
                      className="min-h-[44px] rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white cursor-pointer"
                    >
                      Verifikasi
                    </button>
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => void submitDecision("AID_NEED", n.id, "NEEDS_REVISION")}
                      className="min-h-[44px] rounded-lg border border-amber-400 bg-amber-50 px-3 text-xs font-medium text-amber-950 cursor-pointer"
                    >
                      Revisi
                    </button>
                    <button
                      type="button"
                      disabled={busyId === n.id}
                      onClick={() => void submitDecision("AID_NEED", n.id, "REJECTED")}
                      className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-medium text-red-900 cursor-pointer"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Deliveries Queue */}
      <section className="rounded-2xl border border-border bg-white p-6 space-y-4">
        <h2 className="font-display text-xl font-semibold text-primary">
          Antrean Verifikasi Penyaluran Bantuan ({queue.deliveries.length})
        </h2>
        {queue.deliveries.length === 0 ? (
          <p className="text-sm text-secondary-text">Belum ada catatan penyaluran yang masuk antrean.</p>
        ) : (
          <div className="space-y-4">
            {queue.deliveries.map((d) => (
              <div key={d.id} className="rounded-xl border border-border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-primary text-sm sm:text-base">
                      {d.itemName} ({d.quantity.toLocaleString("id-ID")} {d.unit})
                    </h3>
                    <p className="text-xs text-secondary-text">
                      {d.regionName} · {AID_DELIVERY_STAGE_LABELS[d.deliveryStage]} · Penyalur:{" "}
                      {d.providerName}
                    </p>
                  </div>
                  <span className="rounded-full border border-border bg-secondary-background px-3 py-0.5 font-mono text-xs">
                    {AID_VERIFICATION_LABELS[d.verificationStatus]}
                  </span>
                </div>
                <p className="text-xs text-primary-text">{d.recipientDescription}</p>
                {renderEvidenceList(d.evidences)}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    placeholder="Catatan verifikasi wajib (min. 5 karakter)..."
                    value={notesById[d.id] ?? ""}
                    onChange={(e) => setNotesById((p) => ({ ...p, [d.id]: e.target.value }))}
                    className="flex-1 min-h-[44px] rounded-lg border border-border px-3 text-sm sm:text-xs"
                  />
                  <div className="grid grid-cols-3 sm:flex sm:flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void submitDecision("AID_DELIVERY", d.id, "VERIFIED")}
                      className="min-h-[44px] rounded-lg bg-emerald-700 px-3 text-xs font-medium text-white cursor-pointer"
                    >
                      Verifikasi
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void submitDecision("AID_DELIVERY", d.id, "NEEDS_REVISION")}
                      className="min-h-[44px] rounded-lg border border-amber-400 bg-amber-50 px-3 text-xs font-medium text-amber-950 cursor-pointer"
                    >
                      Revisi
                    </button>
                    <button
                      type="button"
                      disabled={busyId === d.id}
                      onClick={() => void submitDecision("AID_DELIVERY", d.id, "REJECTED")}
                      className="min-h-[44px] rounded-lg border border-red-300 bg-red-50 px-3 text-xs font-medium text-red-900 cursor-pointer"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Immutable Audit Log */}
      <section className="rounded-2xl border border-border bg-white p-6 space-y-3">
        <h2 className="font-display text-lg font-semibold text-primary">
          Riwayat Audit Verifikasi ({queue.auditTrail.length})
        </h2>
        {queue.auditTrail.length === 0 ? (
          <p className="text-xs text-secondary-text">Belum ada keputusan verifikasi tercatat.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {queue.auditTrail.slice(0, 3).map((a) => (
              <div key={a.id} className="rounded-lg border border-border bg-[#faf8f2] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                  <span>
                    {a.targetType} · {a.previousStatus} → <strong>{a.newStatus}</strong>
                  </span>
                  <span className="text-secondary-text">
                    {a.verifierRole} · {new Date(a.verifiedAt).toLocaleString("id-ID")}
                  </span>
                </div>
                <p className="mt-1 text-primary-text">{a.notes}</p>
              </div>
            ))}
            {queue.auditTrail.length > 3 && (
              <details className="pt-1">
                <summary className="min-h-[44px] inline-flex items-center cursor-pointer font-medium text-primary underline underline-offset-4">
                  Lihat {Math.min(queue.auditTrail.length, 25) - 3} riwayat audit lainnya
                </summary>
                <div className="mt-2 space-y-2">
                  {queue.auditTrail.slice(3, 25).map((a) => (
                    <div key={a.id} className="rounded-lg border border-border bg-[#faf8f2] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono">
                        <span>
                          {a.targetType} · {a.previousStatus} → <strong>{a.newStatus}</strong>
                        </span>
                        <span className="text-secondary-text">
                          {a.verifierRole} · {new Date(a.verifiedAt).toLocaleString("id-ID")}
                        </span>
                      </div>
                      <p className="mt-1 text-primary-text">{a.notes}</p>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
