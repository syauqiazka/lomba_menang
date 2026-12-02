'use client';

import type { PublicStatus } from '@/types/map';

interface MapFiltersProps {
  provinces: Array<{ code: string; name: string }>;
  status: PublicStatus | '';
  provinceCode: string;
  dateFilter: string;
  datesAvailable: string[];
  visibleIncidentCount: number;
  hasAnyFilter?: boolean;
  onStatusChange: (status: PublicStatus | '') => void;
  onProvinceChange: (provinceCode: string) => void;
  onDateChange: (dateFilter: string) => void;
  onDownloadCsv: () => void;
  onReset: () => void;
  loading?: boolean;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatShortDateLabel(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const monthIdx = Number.parseInt(parts[1], 10) - 1;
  const day = Number.parseInt(parts[2], 10);
  if (!Number.isFinite(day) || monthIdx < 0 || monthIdx > 11) return isoDate;
  return `${day} ${SHORT_MONTHS[monthIdx]}`;
}

export function MapFilters({
  provinces,
  status,
  provinceCode,
  dateFilter,
  datesAvailable,
  visibleIncidentCount,
  hasAnyFilter,
  onStatusChange,
  onProvinceChange,
  onDateChange,
  onDownloadCsv,
  onReset,
  loading = false,
}: MapFiltersProps) {
  const showReset =
    hasAnyFilter ?? Boolean(status || provinceCode || dateFilter !== '24H');

  return (
    <div
      className="rounded-2xl bg-white border border-border p-4 shadow-[0_1px_3px_rgba(15,53,72,0.05)]"
      role="search"
      aria-label="Filter peta"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-3 min-w-0">
          <label htmlFor="province-filter" className="block text-xs font-medium text-secondary-text mb-1.5">
            Provinsi
          </label>
          <select
            id="province-filter"
            value={provinceCode}
            onChange={(e) => onProvinceChange(e.target.value)}
            disabled={loading}
            className="w-full min-h-[42px] pl-3.5 pr-10 py-2 border border-border rounded-xl bg-background text-primary text-sm focus:ring-2 focus:ring-accent focus:border-transparent transition"
            aria-label="Filter provinsi"
          >
            <option value="">Semua Provinsi ({provinces.length})</option>
            {provinces.map((p) => (
              <option key={p.code} value={p.code}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label htmlFor="status-filter" className="block text-xs font-medium text-secondary-text mb-1.5">
            Status Wilayah
          </label>
          <select
            id="status-filter"
            value={status}
            onChange={(e) => onStatusChange(e.target.value as PublicStatus | '')}
            disabled={loading}
            className="w-full min-h-[42px] pl-3.5 pr-10 py-2 border border-border rounded-xl bg-background text-primary text-sm focus:ring-2 focus:ring-accent focus:border-transparent transition"
            aria-label="Filter status bantuan"
          >
            <option value="">Semua Status</option>
            <option value="DILAPORKAN_BELUM_MENERIMA_BANTUAN">Dilaporkan belum menerima bantuan</option>
            <option value="AKSES_TERISOLIR">Akses terisolir</option>
            <option value="BELUM_TERVERIFIKASI">Belum terverifikasi</option>
          </select>
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label htmlFor="date-filter" className="block text-xs font-medium text-secondary-text mb-1.5">
            Rentang Waktu
          </label>
          <select
            id="date-filter"
            value={dateFilter}
            onChange={(e) => onDateChange(e.target.value)}
            disabled={loading}
            className="w-full min-h-[42px] pl-3.5 pr-10 py-2 border border-border rounded-xl bg-background text-primary text-sm focus:ring-2 focus:ring-accent focus:border-transparent transition"
            aria-label="Filter rentang waktu kejadian bencana"
          >
            <option value="24H">24 jam terakhir</option>
            <option value="7D">7 hari terakhir</option>
            <option value="30D">30 hari terakhir</option>
            <option value="ALL">Semua tanggal</option>
            {datesAvailable.map((d) => (
              <option key={d} value={d}>
                {formatShortDateLabel(d)}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-end gap-2 min-w-0">
          <button
            type="button"
            onClick={onDownloadCsv}
            disabled={loading || visibleIncidentCount === 0}
            className="flex-1 min-h-[42px] px-4 py-2 border border-border rounded-full bg-background text-xs font-medium text-primary hover:bg-secondary-background transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            Unduh CSV ({visibleIncidentCount.toLocaleString('id-ID')})
          </button>
          {showReset && (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[42px] px-4 py-2 rounded-full border border-[#cfdde6] bg-white text-xs font-medium text-primary hover:bg-secondary-background transition-colors whitespace-nowrap flex-shrink-0 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
