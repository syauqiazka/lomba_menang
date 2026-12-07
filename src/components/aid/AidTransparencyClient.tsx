"use client";

import { useEffect, useRef, useState, FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuthSession } from "@/hooks/useAuthSession";
import { INDONESIAN_PROVINCES } from "@/lib/indonesian-admin-codes";
import { NO_DATA_NOTICE_ID } from "@/lib/data-quality";
import { StepProgress } from "@/components/ui/StepProgress";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { MobileReconciliationCards } from "@/components/aid/MobileReconciliationCards";
import { ArrowLeftIcon, ArrowRightIcon } from "@/components/ui/DirectionIcon";
import {
  AID_CATEGORY_LABELS,
  AID_DELIVERY_STAGE_LABELS,
  AID_PRIORITY_LABELS,
  type AidCategory,
  type AidDeliveryStage,
  type AidPriority,
  type AidReconciliationSummaryDTO,
  type DisasterEventSummaryDTO,
} from "@/types/aid";

const CATEGORIES: AidCategory[] = [
  "FOOD",
  "CLEAN_WATER",
  "SHELTER",
  "MEDICAL",
  "SANITATION",
  "CLOTHING",
  "LOGISTICS",
  "ACCESS_EQUIPMENT",
  "OTHER",
];

export interface AidTransparencyClientProps {
  initialEvents?: DisasterEventSummaryDTO[];
  initialSummary?: AidReconciliationSummaryDTO | null;
}

export function AidTransparencyClient({
  initialEvents,
  initialSummary,
}: AidTransparencyClientProps = {}) {
  const searchParams = useSearchParams();
  const initialEventId = searchParams.get("eventId") ?? "";
  const initialTabParam = searchParams.get("tab");
  const { loading: authLoading, authenticated } = useAuthSession();

  const hasPreloadedDefault = Boolean(initialEvents && initialSummary && !initialEventId);
  const skipInitialFetchRef = useRef(hasPreloadedDefault);
  const formSectionRef = useRef<HTMLElement | null>(null);
  const regionManuallyEditedRef = useRef(false);

  const [events, setEvents] = useState<DisasterEventSummaryDTO[]>(initialEvents ?? []);
  const [summary, setSummary] = useState<AidReconciliationSummaryDTO | null>(
    initialSummary ?? null
  );
  const [loadingData, setLoadingData] = useState(!hasPreloadedDefault);
  const [dataError, setDataError] = useState<string | null>(null);

  const [filterEventId, setFilterEventId] = useState(initialEventId);
  const [filterCategory, setFilterCategory] = useState<"" | AidCategory>("");
  const [includeSim, setIncludeSim] = useState(false);

  const [formTab, setFormTab] = useState<"need" | "delivery">(
    initialTabParam === "delivery" ? "delivery" : "need"
  );
  const [formStep, setFormStep] = useState<1 | 2 | 3>(1);

  const defaultTargetEventId = initialEventId || initialEvents?.[0]?.id || "";
  const initialMatchedEvent = initialEvents?.find((ev) => ev.id === defaultTargetEventId);

  // Need / Delivery shared form state
  const [eventId, setEventId] = useState(defaultTargetEventId);
  const [regionCode, setRegionCode] = useState(initialMatchedEvent?.provinceCodes?.[0] ?? "53");
  const [category, setCategory] = useState<AidCategory>("CLEAN_WATER");
  const [itemName, setItemName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("liter");
  const [priority, setPriority] = useState<AidPriority>("CRITICAL");
  const [description, setDescription] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");

  // Delivery extra fields
  const [deliveryStage, setDeliveryStage] = useState<AidDeliveryStage>("CONFIRMED_RECEIVED");
  const [deliveryDate, setDeliveryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receivedDate, setReceivedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  function jumpToForm(tab: "need" | "delivery") {
    setFormTab(tab);
    setFormStep(1);
    setSubmitError(null);
    setSubmitSuccess(null);
    formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleFormEventChange(nextEventId: string) {
    setEventId(nextEventId);
    const matched = events.find((ev) => ev.id === nextEventId);
    if (matched?.provinceCodes?.[0]) {
      setRegionCode(matched.provinceCodes[0]);
      regionManuallyEditedRef.current = false;
    }
  }

  useEffect(() => {
    if (
      initialTabParam === "need" ||
      initialTabParam === "delivery" ||
      (typeof window !== "undefined" && window.location.hash === "#form-catat")
    ) {
      formSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [initialTabParam]);

  async function refreshDashboardData(
    nextFilterEventId = filterEventId,
    nextFilterCategory = filterCategory,
    nextIncludeSim = includeSim
  ) {
    try {
      const qs = new URLSearchParams();
      if (nextFilterEventId) qs.set("eventId", nextFilterEventId);
      if (nextFilterCategory) qs.set("category", nextFilterCategory);
      if (nextIncludeSim) qs.set("includeSimulation", "1");

      const [evRes, recRes] = await Promise.all([
        fetch("/api/events?limit=30", { cache: "no-store" }),
        fetch(`/api/aid/reconciliation?${qs.toString()}`, { cache: "no-store" }),
      ]);

      if (!evRes.ok || !recRes.ok) {
        setDataError("Gagal memuat data perbandingan kebutuhan dan bantuan.");
        return;
      }

      const evData = (await evRes.json()) as { events?: DisasterEventSummaryDTO[] };
      const recData = (await recRes.json()) as {
        reconciliation?: AidReconciliationSummaryDTO;
      };

      const loadedEvents = evData.events ?? [];
      setEvents(loadedEvents);
      setEventId((prev) => {
        const resolvedId = prev || loadedEvents[0]?.id || "";
        if (!regionManuallyEditedRef.current) {
          const matched = loadedEvents.find((ev) => ev.id === resolvedId);
          if (matched?.provinceCodes?.[0]) {
            setRegionCode(matched.provinceCodes[0]);
          }
        }
        return resolvedId;
      });
      setSummary(recData.reconciliation ?? null);
      setDataError(null);
    } catch {
      setDataError("Terjadi gangguan jaringan saat mengambil data kebutuhan.");
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    if (
      skipInitialFetchRef.current &&
      !filterEventId &&
      !filterCategory &&
      !includeSim
    ) {
      skipInitialFetchRef.current = false;
      return;
    }
    skipInitialFetchRef.current = false;

    let active = true;
    const qs = new URLSearchParams();
    if (filterEventId) qs.set("eventId", filterEventId);
    if (filterCategory) qs.set("category", filterCategory);
    if (includeSim) qs.set("includeSimulation", "1");

    Promise.all([
      fetch("/api/events?limit=30"),
      fetch(`/api/aid/reconciliation?${qs.toString()}`),
    ])
      .then(async ([evRes, recRes]) => {
        if (!active) return;
        if (!evRes.ok || !recRes.ok) {
          setDataError("Gagal memuat data perbandingan kebutuhan dan bantuan.");
          setLoadingData(false);
          return;
        }
        const evData = (await evRes.json()) as { events?: DisasterEventSummaryDTO[] };
        const recData = (await recRes.json()) as {
          reconciliation?: AidReconciliationSummaryDTO;
        };
        if (!active) return;
        const loadedEvents = evData.events ?? [];
        setEvents(loadedEvents);
        setEventId((prev) => {
          const resolvedId = prev || loadedEvents[0]?.id || "";
          if (!regionManuallyEditedRef.current) {
            const matched = loadedEvents.find((ev) => ev.id === resolvedId);
            if (matched?.provinceCodes?.[0]) {
              setRegionCode(matched.provinceCodes[0]);
            }
          }
          return resolvedId;
        });
        setSummary(recData.reconciliation ?? null);
        setDataError(null);
        setLoadingData(false);
      })
      .catch(() => {
        if (!active) return;
        setDataError("Terjadi gangguan jaringan saat mengambil data kebutuhan.");
        setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [filterEventId, filterCategory, includeSim]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);
    setSubmitSuccess(null);

    const parsedQty = Number.parseFloat(quantity);
    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setSubmitError("Jumlah wajib diisi dengan angka positif.");
      return;
    }

    const prov = INDONESIAN_PROVINCES.find((p) => p.code === regionCode);
    const regionName = prov?.name ?? `Wilayah ${regionCode}`;

    setSubmitting(true);
    try {
      let targetId: string | undefined;
      let targetType: "AID_NEED" | "AID_DELIVERY" = formTab === "need" ? "AID_NEED" : "AID_DELIVERY";

      if (formTab === "need") {
        const res = await fetch("/api/aid/needs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            disasterEventId: eventId,
            regionCode,
            regionName,
            category,
            itemName: itemName.trim(),
            quantity: parsedQty,
            unit: unit.trim(),
            priority,
            description: description.trim(),
            sourceName: sourceName.trim(),
            ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
          }),
        });
        const data = (await res.json()) as {
          need?: { id: string };
          error?: { message?: string };
        };
        if (!res.ok || !data.need) {
          setSubmitError(data.error?.message ?? "Gagal mencatat kebutuhan bantuan.");
          return;
        }
        targetId = data.need.id;
      } else {
        targetType = "AID_DELIVERY";
        const res = await fetch("/api/aid/deliveries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            disasterEventId: eventId,
            regionCode,
            regionName,
            category,
            itemName: itemName.trim(),
            quantity: parsedQty,
            unit: unit.trim(),
            deliveryStage,
            deliveryDate,
            ...(deliveryStage === "CONFIRMED_RECEIVED" ? { receivedDate } : {}),
            recipientDescription: description.trim(),
            providerName: sourceName.trim(),
            ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
          }),
        });
        const data = (await res.json()) as {
          delivery?: { id: string };
          error?: { message?: string };
        };
        if (!res.ok || !data.delivery) {
          setSubmitError(data.error?.message ?? "Gagal mencatat penyaluran bantuan.");
          return;
        }
        targetId = data.delivery.id;
      }

      if (evidenceFile && targetId) {
        const fd = new FormData();
        fd.set("targetType", targetType);
        fd.set("targetId", targetId);
        fd.set("evidenceType", formTab === "need" ? "DOKUMEN_KEBUTUHAN" : "BERITA_ACARA_TERIMA");
        fd.set("privacyLevel", "PUBLIC_REDACTED");
        fd.set("file", evidenceFile);

        const evRes = await fetch("/api/aid/evidence", { method: "POST", body: fd });
        if (!evRes.ok) {
          const evErr = (await evRes.json()) as { error?: { message?: string } };
          setSubmitSuccess(
            `Catatan berhasil tersimpan di antrean verifikasi (ID ${targetId}), namun unggahan bukti gagal: ${evErr.error?.message ?? "format tidak didukung"}.`
          );
          return;
        }
      }

      setItemName("");
      setQuantity("");
      setDescription("");
      setSourceName("");
      setSourceUrl("");
      setEvidenceFile(null);
      setFormStep(1);
      setSubmitSuccess(
        "Catatan berhasil dikirim dan berstatus Belum Diverifikasi. Petugas verifikator akan memeriksa sebelum masuk ke tabel publik."
      );
      await refreshDashboardData();
    } catch {
      setSubmitError("Koneksi gagal saat mengirimkan catatan.");
    } finally {
      setSubmitting(false);
    }
  }

  const loginNextQuery = new URLSearchParams();
  if (eventId || filterEventId) loginNextQuery.set("eventId", eventId || filterEventId);
  loginNextQuery.set("tab", formTab);
  const loginHref = `/login?next=${encodeURIComponent(`/kebutuhan?${loginNextQuery.toString()}#form-catat`)}`;

  return (
    <div className="space-y-8">
      {/* Workflow Guide + Non-Donation Policy */}
      <section className="space-y-4">
        <div className="rounded-2xl border border-[#0f3548]/20 bg-[#f0f7fa] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-display font-semibold text-sm sm:text-base text-[#0f3548]">
              Bukan Platform Penggalangan Dana — Fokus Transparansi Barang
            </p>
            <p className="text-xs sm:text-sm text-secondary-text">
              ResQMap tidak menerima donasi uang. Halaman ini hanya mencatat{" "}
              <strong>barang yang dibutuhkan warga</strong> dan{" "}
              <strong>bantuan yang sudah terkonfirmasi diterima</strong> di lapangan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => jumpToForm("need")}
              className="min-h-[40px] inline-flex items-center rounded-full bg-primary px-4 py-2 text-xs font-medium text-white hover:bg-accent transition-colors cursor-pointer"
            >
              Laporkan Kebutuhan
            </button>
            <button
              type="button"
              onClick={() => jumpToForm("delivery")}
              className="min-h-[40px] inline-flex items-center rounded-full border border-border bg-white px-4 py-2 text-xs font-medium text-primary hover:bg-secondary-background transition-colors cursor-pointer"
            >
              Laporkan Bantuan Masuk
            </button>
            <Link
              href="/bantu"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-4 py-2 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
            >
              <span>Saluran Bantuan Resmi</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-xl border border-border bg-white p-3.5 space-y-1">
            <p className="text-xs font-mono font-semibold text-primary">1. Cek Kekurangan</p>
            <p className="text-xs text-secondary-text leading-relaxed">
              Lihat daftar barang yang masih kurang (total dibutuhkan dikurangi bantuan yang sudah
              diterima warga).
            </p>
          </div>
          <div className="rounded-xl border border-border bg-white p-3.5 space-y-1">
            <p className="text-xs font-mono font-semibold text-primary">2. Kirim Laporan</p>
            <p className="text-xs text-secondary-text leading-relaxed">
              Pilih formulir kebutuhan posko atau laporan bantuan yang masuk/dikirim (perlu masuk
              akun &amp; bukti).
            </p>
          </div>
          <div className="rounded-xl border border-border bg-white p-3.5 space-y-1">
            <p className="text-xs font-mono font-semibold text-primary">3. Verifikasi Petugas</p>
            <p className="text-xs text-secondary-text leading-relaxed">
              Setiap laporan diperiksa petugas terlebih dahulu sebelum mengurangi angka kekurangan
              di tabel publik.
            </p>
          </div>
        </div>
      </section>

      {/* Section 1: Needs vs Confirmed Aid Table */}
      <section className="rounded-2xl border border-border bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-1">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-primary">
              Daftar Kekurangan &amp; Bantuan Terkonfirmasi
            </h2>
            <p className="text-xs text-secondary-text">
              Hanya catatan yang telah diverifikasi petugas yang dihitung. Bantuan yang baru
              dijanjikan atau sedang dikirim ditampilkan terpisah.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-secondary-text cursor-pointer select-none flex-shrink-0">
            <input
              type="checkbox"
              checked={includeSim}
              onChange={(e) => setIncludeSim(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            <span>Sertakan data contoh (Simulasi)</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="filter-event" className="block text-xs font-medium text-secondary-text mb-1">
              Filter Kejadian Bencana
            </label>
            <CustomSelect
              id="filter-event"
              ariaLabel="Kejadian Bencana"
              value={filterEventId}
              onChange={setFilterEventId}
              options={[
                { value: "", label: "Semua Kejadian Tercatat" },
                ...events.map((ev) => ({ value: ev.id, label: ev.name })),
              ]}
            />
          </div>

          <div>
            <label htmlFor="filter-cat" className="block text-xs font-medium text-secondary-text mb-1">
              Filter Kategori Barang
            </label>
            <CustomSelect
              id="filter-cat"
              ariaLabel="Kategori Kebutuhan"
              value={filterCategory}
              onChange={(val) => setFilterCategory(val as "" | AidCategory)}
              options={[
                { value: "", label: "Semua Kategori" },
                ...CATEGORIES.map((c) => ({ value: c, label: AID_CATEGORY_LABELS[c] })),
              ]}
            />
          </div>
        </div>

        {loadingData ? (
          <div className="h-36 rounded-xl bg-secondary-background/50 animate-pulse" />
        ) : dataError ? (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            {dataError}
          </p>
        ) : !summary || summary.rows.length === 0 ? (
          <div className="rounded-xl bg-[#faf8f2] p-6 text-center space-y-3">
            <p className="font-display font-semibold text-base text-primary">
              Belum ada data kebutuhan terverifikasi untuk filter ini
            </p>
            <p className="text-xs text-secondary-text max-w-xl mx-auto">{NO_DATA_NOTICE_ID}</p>
            {summary && (
              <p className="font-mono text-xs text-secondary-text">
                Antrean menunggu verifikasi: {summary.unverifiedNeedCount} kebutuhan,{" "}
                {summary.unverifiedDeliveryCount} bantuan | Ditolak: {summary.rejectedCount}
              </p>
            )}
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => jumpToForm("need")}
                className="min-h-[38px] inline-flex items-center rounded-full bg-primary px-4 py-1.5 text-xs font-medium text-white hover:bg-accent transition-colors cursor-pointer"
              >
                Kirim Laporan Pertama
              </button>
              <Link
                href="/kejadian"
                className="min-h-[38px] inline-flex items-center gap-1 rounded-full border border-border bg-white px-4 py-1.5 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
              >
                <span>Lihat Daftar Kejadian</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <>
            <MobileReconciliationCards rows={summary.rows} linkToEvent />

            {/* Desktop Full Reconciliation Table (>= md) */}
            <div className="hidden md:block overflow-x-auto rounded-xl bg-secondary-background/25">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-border bg-secondary-background/50 text-secondary-text">
                    <th className="py-3 px-4 font-semibold">Barang &amp; Wilayah</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Dibutuhkan</th>
                    <th className="py-3 px-4 font-semibold text-right">Sudah Diterima</th>
                    <th className="py-3 px-4 font-semibold text-right">Janji / Dalam Pengiriman</th>
                    <th className="py-3 px-4 font-semibold text-right">Masih Kurang</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {summary.rows.map((row) => (
                    <tr key={row.key}>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-primary">{row.itemName}</span>
                          {row.containsSimulation && (
                            <span className="rounded bg-amber-100 border border-amber-300 px-1.5 py-0.5 font-mono text-[10px] text-amber-950">
                              SIMULASI
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-secondary-text mt-1 flex flex-wrap items-center gap-2">
                          <span>
                            {row.regionName} | {AID_CATEGORY_LABELS[row.category]}
                          </span>
                          <Link
                            href={`/kejadian/${encodeURIComponent(row.disasterEventId)}`}
                            className="inline-flex items-center rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                          >
                            Detail kejadian →
                          </Link>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono">
                        {row.totalVerifiedNeed.toLocaleString("id-ID")} {row.normalizedUnit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-emerald-800">
                        {row.totalConfirmedReceived.toLocaleString("id-ID")} {row.normalizedUnit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-secondary-text">
                        {row.pledgedOrInTransitQuantity.toLocaleString("id-ID")} {row.normalizedUnit}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-[#b91c1c]">
                        {row.totalVerifiedNeed > 0 ? (
                          <div className="space-y-0.5">
                            <span>
                              {row.remainingQuantity.toLocaleString("id-ID")} {row.normalizedUnit}
                            </span>
                            {row.surplusQuantity > 0 && (
                              <span className="block text-[11px] font-medium text-emerald-800">
                                Surplus: +{row.surplusQuantity.toLocaleString("id-ID")}{" "}
                                {row.normalizedUnit}
                              </span>
                            )}
                          </div>
                        ) : (
                          "Belum cukup data"
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono">
                        {row.fulfillmentPct !== null
                          ? `${row.statusLabel} (${row.fulfillmentPct}%)`
                          : "Belum cukup data"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Section 2: Submission Form */}
      <section
        id="form-catat"
        ref={formSectionRef}
        className="rounded-2xl border border-border bg-white p-6 space-y-5 scroll-mt-24"
      >
        <div className="space-y-1">
          <h2 className="font-display text-xl font-semibold text-primary">
            Formulir Laporan Kebutuhan &amp; Penyaluran
          </h2>
          <p className="text-xs text-secondary-text">
            Pilih jenis laporan yang ingin dikirim. Setiap kiriman berstatus{" "}
            <strong>Belum Diverifikasi</strong> hingga diperiksa oleh petugas verifikator ResQMap.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setFormTab("need");
              setFormStep(1);
              setSubmitError(null);
              setSubmitSuccess(null);
            }}
            aria-pressed={formTab === "need"}
            className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
              formTab === "need"
                ? "border-[#0f3548] bg-[#0f3548] text-white"
                : "border-border bg-secondary-background/35 text-primary hover:bg-secondary-background/60"
            }`}
          >
            <p className="font-display font-semibold text-sm">Laporkan Kebutuhan Warga</p>
            <p
              className={`text-xs mt-1 leading-relaxed ${
                formTab === "need" ? "text-white/85" : "text-secondary-text"
              }`}
            >
              Catat barang mendesak yang dibutuhkan di posko atau wilayah terdampak.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormTab("delivery");
              setFormStep(1);
              setSubmitError(null);
              setSubmitSuccess(null);
            }}
            aria-pressed={formTab === "delivery"}
            className={`text-left rounded-xl border p-4 transition-colors cursor-pointer ${
              formTab === "delivery"
                ? "border-[#0f3548] bg-[#0f3548] text-white"
                : "border-border bg-secondary-background/35 text-primary hover:bg-secondary-background/60"
            }`}
          >
            <p className="font-display font-semibold text-sm">Laporkan Bantuan Masuk / Dikirim</p>
            <p
              className={`text-xs mt-1 leading-relaxed ${
                formTab === "delivery" ? "text-white/85" : "text-secondary-text"
              }`}
            >
              Catat bantuan yang dijanjikan, sedang dikirim, atau sudah diterima warga.
            </p>
          </button>
        </div>

        {authLoading ? (
          <div className="h-24 rounded-xl bg-secondary-background/50 animate-pulse" />
        ) : !authenticated ? (
          <div className="rounded-xl bg-amber-50/75 p-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm text-amber-950">
              Masuk terlebih dahulu untuk mengirim{" "}
              <strong>
                {formTab === "need"
                  ? "laporan kebutuhan warga"
                  : "laporan bantuan masuk / diterima"}
              </strong>{" "}
              beserta lampiran bukti pendukung.
            </p>
            <Link
              href={loginHref}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-xs font-medium text-white hover:bg-accent transition-colors"
            >
              <span>Masuk / Daftar Akun</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <StepProgress
              steps={["Lokasi & Jenis", "Detail & Jumlah", "Sumber & Bukti"]}
              currentStep={formStep}
            />

            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {formStep === 1 && (
                <>
                  <div>
                    <label htmlFor="form-event" className="block text-xs font-medium text-secondary-text mb-1">
                      Kejadian Bencana *
                    </label>
                    <CustomSelect
                      id="form-event"
                      ariaLabel="Kejadian Bencana"
                      value={eventId}
                      onChange={handleFormEventChange}
                      placeholder="Pilih kejadian bencana…"
                      options={events.map((ev) => ({ value: ev.id, label: ev.name }))}
                    />
                  </div>

                  <div>
                    <label htmlFor="form-region" className="block text-xs font-medium text-secondary-text mb-1">
                      Wilayah Provinsi *
                    </label>
                    <CustomSelect
                      id="form-region"
                      ariaLabel="Wilayah Provinsi"
                      value={regionCode}
                      onChange={(val) => {
                        regionManuallyEditedRef.current = true;
                        setRegionCode(val);
                      }}
                      options={INDONESIAN_PROVINCES.map((p) => ({
                        value: p.code,
                        label: `${p.code} — ${p.name}`,
                      }))}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="form-cat" className="block text-xs font-medium text-secondary-text mb-1">
                      Kategori *
                    </label>
                    <CustomSelect
                      id="form-cat"
                      ariaLabel="Kategori"
                      value={category}
                      onChange={(val) => setCategory(val as AidCategory)}
                      options={CATEGORIES.map((c) => ({
                        value: c,
                        label: AID_CATEGORY_LABELS[c],
                      }))}
                    />
                  </div>
                </>
              )}

              {formStep === 2 && (
                <>
                  <div>
                    <label htmlFor="form-item" className="block text-xs font-medium text-secondary-text mb-1">
                      Nama Barang / Kebutuhan *
                    </label>
                    <input
                      id="form-item"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="Contoh: Air Mineral Kemasan"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="form-qty" className="block text-xs font-medium text-secondary-text mb-1">
                      Jumlah *
                    </label>
                    <input
                      id="form-qty"
                      type="number"
                      required
                      min={0.01}
                      step="any"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      placeholder="Contoh: 500"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="form-unit" className="block text-xs font-medium text-secondary-text mb-1">
                      Satuan *
                    </label>
                    <input
                      id="form-unit"
                      type="text"
                      required
                      minLength={1}
                      maxLength={32}
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="Contoh: liter, paket, kg, dus, tenda"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-sm"
                    />
                  </div>

                  {formTab === "need" ? (
                    <div>
                      <label htmlFor="form-prio" className="block text-xs font-medium text-secondary-text mb-1">
                        Tingkat Prioritas *
                      </label>
                      <CustomSelect
                        id="form-prio"
                        ariaLabel="Tingkat Prioritas"
                        value={priority}
                        onChange={(val) => setPriority(val as AidPriority)}
                        options={(Object.keys(AID_PRIORITY_LABELS) as AidPriority[]).map((p) => ({
                          value: p,
                          label: AID_PRIORITY_LABELS[p],
                        }))}
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label htmlFor="form-stage" className="block text-xs font-medium text-secondary-text mb-1">
                          Tahap Penyaluran *
                        </label>
                        <CustomSelect
                          id="form-stage"
                          ariaLabel="Tahap Penyaluran"
                          value={deliveryStage}
                          onChange={(val) => setDeliveryStage(val as AidDeliveryStage)}
                          options={(Object.keys(AID_DELIVERY_STAGE_LABELS) as AidDeliveryStage[]).map((st) => ({
                            value: st,
                            label: AID_DELIVERY_STAGE_LABELS[st],
                          }))}
                        />
                      </div>
                      <div>
                        <label htmlFor="form-ddate" className="block text-xs font-medium text-secondary-text mb-1">
                          Tanggal Penyaluran *
                        </label>
                        <input
                          id="form-ddate"
                          type="date"
                          required
                          value={deliveryDate}
                          onChange={(e) => setDeliveryDate(e.target.value)}
                          className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-sm"
                        />
                      </div>
                      {deliveryStage === "CONFIRMED_RECEIVED" && (
                        <div>
                          <label htmlFor="form-rdate" className="block text-xs font-medium text-secondary-text mb-1">
                            Tanggal Diterima di Lokasi *
                          </label>
                          <input
                            id="form-rdate"
                            type="date"
                            required
                            value={receivedDate}
                            onChange={(e) => setReceivedDate(e.target.value)}
                            className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-sm"
                          />
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {formStep === 3 && (
                <>
                  <div>
                    <label htmlFor="form-source" className="block text-xs font-medium text-secondary-text mb-1">
                      {formTab === "need" ? "Sumber Informasi Kebutuhan *" : "Pihak Penyalur / Instansi *"}
                    </label>
                    <input
                      id="form-source"
                      type="text"
                      required
                      minLength={2}
                      maxLength={160}
                      value={sourceName}
                      onChange={(e) => setSourceName(e.target.value)}
                      placeholder="Contoh: Posko BPBD Kecamatan / PMI Cabang"
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="form-url" className="block text-xs font-medium text-secondary-text mb-1">
                      Tautan Dokumen / Berita Resmi (Opsional)
                    </label>
                    <input
                      id="form-url"
                      type="url"
                      value={sourceUrl}
                      onChange={(e) => setSourceUrl(e.target.value)}
                      placeholder="https://..."
                      className="min-h-[44px] w-full rounded-lg border border-border bg-white px-3 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="form-desc" className="block text-xs font-medium text-secondary-text mb-1">
                      {formTab === "need"
                        ? "Keterangan Kondisi & Kebutuhan Lapangan *"
                        : "Keterangan Penerima & Berita Acara *"}
                    </label>
                    <textarea
                      id="form-desc"
                      required
                      minLength={10}
                      maxLength={800}
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Jelaskan kondisi di titik pengungsian / penerima bantuan (tanpa data pribadi sensitif)."
                      className="w-full rounded-lg border border-border bg-white p-3 text-sm"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label htmlFor="form-file" className="block text-xs font-medium text-secondary-text mb-1">
                      Lampiran Bukti (JPEG/PNG/PDF, maks. 5 MB — metadata EXIF dihapus otomatis)
                    </label>
                    <input
                      id="form-file"
                      type="file"
                      accept="image/jpeg,image/png,application/pdf"
                      onChange={(e) => setEvidenceFile(e.target.files?.[0] ?? null)}
                      className="block w-full text-xs text-secondary-text"
                    />
                  </div>
                </>
              )}

              {submitError && (
                <p role="alert" className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                  {submitError}
                </p>
              )}
              {submitSuccess && (
                <p role="status" className="sm:col-span-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  {submitSuccess}
                </p>
              )}

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2.5 pt-1">
                {formStep > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitError(null);
                      setFormStep((prev) => (prev === 3 ? 2 : 1));
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full border border-border bg-white px-5 py-2 text-sm font-medium text-primary hover:bg-secondary-background cursor-pointer"
                  >
                    <ArrowLeftIcon className="h-4 w-4" />
                    Sebelumnya
                  </button>
                ) : (
                  <span />
                )}

                {formStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitError(null);
                      if (formStep === 1) {
                        if (!eventId) {
                          setSubmitError("Pilih kejadian bencana terlebih dahulu.");
                          return;
                        }
                        setFormStep(2);
                        return;
                      }
                      const parsedQty = Number(quantity);
                      if (itemName.trim().length < 2) {
                        setSubmitError("Nama barang/kebutuhan minimal 2 karakter.");
                        return;
                      }
                      if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
                        setSubmitError("Jumlah wajib lebih besar dari 0.");
                        return;
                      }
                      if (!unit.trim()) {
                        setSubmitError("Satuan wajib diisi.");
                        return;
                      }
                      setFormStep(3);
                    }}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-accent cursor-pointer ml-auto"
                  >
                    Lanjut
                    <ArrowRightIcon className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[44px] rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-white hover:bg-accent disabled:opacity-40 cursor-pointer ml-auto"
                  >
                    {submitting
                      ? "Menyimpan Catatan..."
                      : formTab === "need"
                        ? "Kirim Catatan Kebutuhan"
                        : "Kirim Catatan Penyaluran"}
                  </button>
                )}
              </div>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}
