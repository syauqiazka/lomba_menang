'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { RegionDetailDTO } from '@/types/map';
import { NO_DATA_NOTICE_ID } from '@/lib/data-quality';
import { StatusBadge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ArrowRightIcon } from '@/components/ui/DirectionIcon';
import { CASE_STUDY_BY_PROVINCE, getStatusLabel, formatNumber, formatDate } from '@/lib/map-utils';
import { useOverlayScrollLock } from '@/hooks/useOverlayScrollLock';

interface RegionPanelProps {
  region: RegionDetailDTO | null;
  onClose: () => void;
  loading?: boolean;
}

function isSafeHttpUrl(url?: string): url is string {
  if (!url) return false;
  return /^https?:\/\//i.test(url);
}

export function RegionPanel({ region, onClose, loading }: RegionPanelProps) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useOverlayScrollLock({
    isOpen: Boolean(region),
    scrollContainerRef,
    backdropRef,
    onClose,
    maxWidthPx: 767,
  });

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  if (!region) return null;

  const statusLabel = region.status ? getStatusLabel(region.status) : 'Tidak ada laporan';
  const provinceCode = region.level === 'province' ? region.code : region.parentCode;
  const caseStudy = provinceCode ? CASE_STUDY_BY_PROVINCE[provinceCode] : undefined;

  return (
    <>
      <div
        ref={backdropRef}
        className="fixed inset-0 z-40 bg-[#0f3548]/40 backdrop-blur-[2px] touch-none overscroll-none md:hidden"
        aria-hidden="true"
      />
      <aside
        className="fixed inset-x-0 bottom-0 top-auto z-50 w-full max-h-[82dvh] rounded-t-3xl border-t border-border bg-background shadow-[0_-12px_40px_rgba(15,53,72,0.22)] flex flex-col pb-safe md:inset-y-0 md:left-auto md:right-0 md:top-0 md:max-w-md md:max-h-none md:rounded-none md:border-t-0 md:border-l md:shadow-none md:pb-0"
        role="complementary"
        aria-label={`Detail wilayah: ${region.name}`}
      >
        <div className="md:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
          <span className="h-1.5 w-11 rounded-full bg-border" />
        </div>
        <div className="flex items-center justify-between gap-3 p-4 border-b border-border">
        <div className="flex-1 min-w-0">
          <h2 className="font-display font-semibold text-lg text-primary truncate">{region.name}</h2>
          <p className="text-sm text-secondary-text">
            {region.level === 'province' ? 'Provinsi' : 'Kabupaten/Kota'} | Kode BPS{' '}
            <span className="font-mono text-xs">{region.code}</span>
          </p>
          {region.centroid && (
            <p className="text-xs text-secondary-text font-mono mt-0.5">
              Centroid: {region.centroid[1].toFixed(4)}°, {region.centroid[0].toFixed(4)}°
            </p>
          )}
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={onClose}
          aria-label="Tutup panel"
          className="min-w-[44px] min-h-[44px]"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </Button>
      </div>

      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 gap-3" role="status">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" aria-hidden="true" />
          <span className="text-sm text-secondary-text">Memuat detail dari database...</span>
        </div>
      ) : (
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain p-4 space-y-6"
        >
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={statusLabel} />
            {region.status === undefined && (
              <span className="text-xs text-secondary-text leading-snug">
                {NO_DATA_NOTICE_ID}
              </span>
            )}
          </div>

          {caseStudy && (
            <div className="p-3.5 rounded-xl border border-border bg-secondary-background space-y-2">
              <p className="text-xs text-secondary-text">Tersedia dokumentasi studi kasus:</p>
              <Link
                href={caseStudy.href}
                className="w-full min-h-[40px] inline-flex items-center justify-between gap-2 rounded-xl bg-[#0f3548] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#16697a] transition-colors"
              >
                <span className="truncate">{caseStudy.title}</span>
                <ArrowRightIcon className="h-3.5 w-3.5 shrink-0" />
              </Link>
            </div>
          )}

          {region.stats && region.stats.length > 0 && (
            <section aria-labelledby="stats-heading">
              <h3 id="stats-heading" className="font-display font-medium text-base text-primary mb-3">
                Statistik Terkini
              </h3>
              <dl className="space-y-3">
                {region.stats.map((stat) => (
                  <div key={stat.key} className="border border-border rounded-lg p-3">
                    <div className="flex items-start justify-between gap-2">
                      <dt className="font-body font-medium text-secondary-text flex-1">{stat.label}</dt>
                      <dd className="font-display font-semibold text-primary text-lg whitespace-nowrap">
                        {formatNumber(stat.value)}
                        {stat.unit && <span className="font-body font-normal text-secondary-text text-sm ml-1">{stat.unit}</span>}
                      </dd>
                    </div>
                    <div className="mt-2 text-xs text-secondary-text flex items-center gap-2 flex-wrap">
                      <span>Per: <time dateTime={stat.asOfDate}>{formatDate(stat.asOfDate)}</time></span>
                      <span>Sumber: {stat.source.title}</span>
                      <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-secondary-background">
                        {stat.source.category}
                      </span>
                    </div>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {region.eventImpacts && region.eventImpacts.length > 0 && (
            <section aria-labelledby="events-heading">
              <h3 id="events-heading" className="font-display font-medium text-base text-primary mb-3">
                Riwayat Bencana
              </h3>
              <div className="space-y-3">
                {region.eventImpacts.map((impact) => (
                  <article key={impact.eventId} className="border border-border rounded-lg p-3 min-w-0">
                    <div className="flex flex-col items-start gap-1.5 mb-2">
                      <Link
                        href={`/kejadian/${encodeURIComponent(impact.eventId)}`}
                        className="font-body font-medium text-primary hover:underline break-words"
                      >
                        {impact.eventName}
                      </Link>
                      {impact.status && <StatusBadge status={getStatusLabel(impact.status)} />}
                    </div>
                    <dl className="grid grid-cols-2 gap-1 text-sm">
                      <dt className="text-secondary-text">Jenis</dt>
                      <dd className="font-medium capitalize">{impact.eventType.toLowerCase().replace(/_/g, ' ')}</dd>
                      <dt className="text-secondary-text">Kategori</dt>
                      <dd className="font-medium capitalize">{impact.eventNature.toLowerCase()}</dd>
                      <dt className="text-secondary-text">Terjadi</dt>
                      <dd><time dateTime={impact.occurredAt}>{formatDate(impact.occurredAt)}</time></dd>
                      {impact.affectedCount !== undefined && (
                        <>
                          <dt className="text-secondary-text">Terdampak</dt>
                          <dd className="font-medium">{formatNumber(impact.affectedCount)} jiwa</dd>
                        </>
                      )}
                      {impact.displacedCount !== undefined && (
                        <>
                          <dt className="text-secondary-text">Mengungsi</dt>
                          <dd className="font-medium">{formatNumber(impact.displacedCount)} jiwa</dd>
                        </>
                      )}
                      {impact.fatalitiesCount !== undefined && (
                        <>
                          <dt className="text-secondary-text">Meninggal</dt>
                          <dd className="font-medium">{formatNumber(impact.fatalitiesCount)} jiwa</dd>
                        </>
                      )}
                      {impact.damagedHouses !== undefined && (
                        <>
                          <dt className="text-secondary-text">Rumah rusak</dt>
                          <dd className="font-medium">{formatNumber(impact.damagedHouses)} unit</dd>
                        </>
                      )}
                    </dl>
                    {impact.notes && (
                      <p className="mt-2 text-sm text-secondary-text italic">
                        {impact.notes.replace(/\s*[●•·]\s*/g, ' — ')}
                      </p>
                    )}
                    {impact.source && (
                      <div className="mt-2 pt-2 border-t border-border text-xs text-secondary-text flex items-center gap-2 flex-wrap">
                        <span>Sumber: {impact.source.title}</span>
                        <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-secondary-background">
                          {impact.source.category}
                        </span>
                        <time dateTime={impact.source.accessDate}>Diakses: {formatDate(impact.source.accessDate)}</time>
                        {isSafeHttpUrl(impact.source.url) && (
                          <a
                            href={impact.source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1 text-xs font-medium text-primary hover:bg-secondary-background transition-colors"
                          >
                            Lihat sumber
                          </a>
                        )}
                      </div>
                    )}
                    <div className="mt-2.5 pt-2.5 border-t border-border flex flex-wrap items-center gap-2 text-xs">
                      <Link
                        href={`/kejadian/${encodeURIComponent(impact.eventId)}`}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-[#0f3548] px-3 py-1.5 font-medium text-white hover:bg-[#16697a] transition-colors"
                      >
                        <span>Profil Kejadian &amp; Selisih Bantuan</span>
                        <ArrowRightIcon className="h-3.5 w-3.5 shrink-0" />
                      </Link>
                      <Link
                        href={`/kebutuhan?eventId=${encodeURIComponent(impact.eventId)}`}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1.5 font-medium text-primary hover:bg-secondary-background transition-colors"
                      >
                        <span>Catat Kebutuhan / Bantuan</span>
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {!region.stats?.length && !region.eventImpacts?.length && (
            <div className="text-center py-8 text-secondary-text border border-border rounded-lg p-4">
              <svg className="w-10 h-10 mx-auto opacity-50 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-sm">
                {NO_DATA_NOTICE_ID}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 mt-3 text-xs">
                <Link
                  href="/kejadian"
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-white px-3.5 py-1.5 font-semibold text-primary hover:bg-secondary-background transition-colors"
                >
                  Daftar Kejadian
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/kebutuhan"
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#0f3548] px-3.5 py-1.5 font-semibold text-white hover:bg-[#16697a] transition-colors"
                >
                  Kebutuhan &amp; Bantuan
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
                <Link
                  href="/sumber"
                  className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-border bg-white px-3.5 py-1.5 font-semibold text-primary hover:bg-secondary-background transition-colors"
                >
                  Registri Sumber
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
      </aside>
    </>
  );
}
