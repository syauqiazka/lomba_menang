'use client';

import type { PublicStatus } from '@/types/map';
import { CustomSelect } from '@/components/ui/CustomSelect';
import { ChevronDownIcon } from '@/components/ui/DirectionIcon';

interface MapFiltersProps {
  status: PublicStatus | '';
  dateFilter: string;
  datesAvailable: string[];
  activeProvinceName?: string | null;
  hasAnyFilter?: boolean;
  showAdvancedLayers: boolean;
  activeAdvancedOptionsCount: number;
  onStatusChange: (status: PublicStatus | '') => void;
  onDateChange: (dateFilter: string) => void;
  onClearProvince?: () => void;
  onToggleAdvancedLayers: () => void;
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
  status,
  dateFilter,
  datesAvailable,
  activeProvinceName,
  hasAnyFilter,
  showAdvancedLayers,
  activeAdvancedOptionsCount,
  onStatusChange,
  onDateChange,
  onClearProvince,
  onToggleAdvancedLayers,
  onReset,
  loading = false,
}: MapFiltersProps) {
  const showReset =
    hasAnyFilter ?? Boolean(status || activeProvinceName || dateFilter !== '24H');

  return (
    <div
      className="rounded-2xl bg-secondary-background/55 px-3.5 py-3"
      role="search"
      aria-label="Filter peta"
    >
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-5 lg:col-span-4 min-w-0">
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

        <div className="sm:col-span-5 lg:col-span-4 min-w-0">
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

        <div className="sm:col-span-2 lg:col-span-4 flex flex-wrap items-center justify-end gap-2 min-w-0">
          {activeProvinceName && onClearProvince && (
            <button
              type="button"
              onClick={onClearProvince}
              aria-label={`Hapus filter wilayah ${activeProvinceName}`}
              className="min-h-[40px] px-3 py-1.5 rounded-full border border-[#16697a]/35 bg-white text-xs font-medium text-primary hover:bg-secondary-background transition-colors inline-flex items-center gap-1.5 max-w-full cursor-pointer"
            >
              <span className="truncate">Wilayah: {activeProvinceName}</span>
              <span aria-hidden="true" className="text-secondary-text font-bold">×</span>
            </button>
          )}

          {showReset && (
            <button
              type="button"
              onClick={onReset}
              className="min-h-[40px] px-3.5 py-1.5 rounded-full border border-[#cfdde6] bg-white text-xs font-medium text-primary hover:bg-secondary-background transition-colors whitespace-nowrap flex-shrink-0 cursor-pointer"
            >
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={onToggleAdvancedLayers}
            aria-expanded={showAdvancedLayers}
            className={`min-h-[40px] px-3.5 py-1.5 rounded-full border text-xs font-medium transition-colors inline-flex items-center gap-1.5 whitespace-nowrap flex-shrink-0 cursor-pointer ${
              showAdvancedLayers || activeAdvancedOptionsCount > 0
                ? 'bg-secondary-background border-[#16697a]/40 text-primary'
                : 'bg-white border-border text-secondary-text hover:text-primary hover:bg-secondary-background'
            }`}
          >
            <span>Opsi Peta</span>
            {activeAdvancedOptionsCount > 0 && (
              <span className="rounded-full bg-[#0f3548] px-1.5 py-0.5 text-xs font-mono text-white leading-none">
                {activeAdvancedOptionsCount}
              </span>
            )}
            <ChevronDownIcon
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                showAdvancedLayers ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
