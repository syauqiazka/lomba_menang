'use client';

import type { PublicStatus } from '@/types/map';
import { CustomSelect } from '@/components/ui/CustomSelect';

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
      className="rounded-2xl bg-secondary-background/55 p-4"
      role="search"
      aria-label="Filter peta"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
        <div className="lg:col-span-3 min-w-0">
          <label htmlFor="province-filter" className="block text-xs font-medium text-secondary-text mb-1.5">
            Provinsi
          </label>
          <CustomSelect
            id="province-filter"
            ariaLabel="Filter provinsi"
            value={provinceCode}
            onChange={onProvinceChange}
            disabled={loading}
            options={[
              { value: '', label: `Semua Provinsi (${provinces.length})` },
              ...provinces.map((p) => ({ value: p.code, label: `${p.code} — ${p.name}` })),
            ]}
          />
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label htmlFor="status-filter" className="block text-xs font-medium text-secondary-text mb-1.5">
            Status Wilayah
          </label>
          <CustomSelect
            id="status-filter"
            ariaLabel="Filter status bantuan"
            value={status}
            onChange={(val) => onStatusChange(val as PublicStatus | '')}
            disabled={loading}
            options={[
              { value: '', label: 'Semua Status' },
              { value: 'DILAPORKAN_BELUM_MENERIMA_BANTUAN', label: 'Dilaporkan belum menerima bantuan' },
              { value: 'AKSES_TERISOLIR', label: 'Akses terisolir' },
              { value: 'BELUM_TERVERIFIKASI', label: 'Belum terverifikasi' },
            ]}
          />
        </div>

        <div className="lg:col-span-3 min-w-0">
          <label htmlFor="date-filter" className="block text-xs font-medium text-secondary-text mb-1.5">
            Rentang Waktu
          </label>
          <CustomSelect
            id="date-filter"
            ariaLabel="Filter rentang waktu kejadian bencana"
            value={dateFilter}
            onChange={onDateChange}
            disabled={loading}
            options={[
              { value: '24H', label: '24 jam terakhir' },
              { value: '7D', label: '7 hari terakhir' },
              { value: '30D', label: '30 hari terakhir' },
              { value: 'ALL', label: 'Semua tanggal' },
              ...datesAvailable.map((d) => ({ value: d, label: formatShortDateLabel(d) })),
            ]}
          />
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
