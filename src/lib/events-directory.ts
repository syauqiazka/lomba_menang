import { getProvinceByCode } from "@/lib/indonesian-admin-codes";
import type { DisasterEventSummaryDTO } from "@/types/aid";

export type EventNatureFilter = "ALL" | "GEOLOGICAL" | "ENVIRONMENTAL";

export interface EventTypeOption {
  type: string;
  label: string;
  count: number;
}

export interface EventDirectoryFilters {
  type: string;
  nature: EventNatureFilter;
  query: string;
}

const WEEKLY_NAME_REGEX = /\bmingguan\b/i;
const WEEKLY_DESC_REGEX = /\bmingguan resmi bnpb\b/i;

/** Returns true for periodic national BNPB weekly recap aggregations. */
export function isWeeklyNationalRecap(
  ev: Pick<DisasterEventSummaryDTO, "name" | "description">
): boolean {
  return WEEKLY_NAME_REGEX.test(ev.name) || WEEKLY_DESC_REGEX.test(ev.description ?? "");
}

/** Human-readable Indonesian label for event nature. */
export function getDisasterNatureLabel(nature: DisasterEventSummaryDTO["nature"]): string {
  return nature === "GEOLOGICAL" ? "Geologis" : "Hidrometeorologis";
}

/** Contrast-verified Tailwind badge color classes per disaster type. */
export function getDisasterTypeBadgeClasses(type: string): string {
  switch (type.toUpperCase()) {
    case "EARTHQUAKE":
    case "TSUNAMI":
      return "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]";
    case "FLOOD":
    case "TIDAL_FLOOD":
      return "bg-[#eff6ff] text-[#1e40af] border-[#bfdbfe]";
    case "LANDSLIDE":
    case "LAND_SUBSIDENCE":
      return "bg-[#fffbeb] text-[#92400e] border-[#fde68a]";
    case "EXTREME_WEATHER":
      return "bg-[#f5f3ff] text-[#5b21b6] border-[#ddd6fe]";
    case "VOLCANIC_ERUPTION":
      return "bg-[#fff1f2] text-[#9f1239] border-[#fecdd3]";
    case "COASTAL_EROSION":
      return "bg-[#ecfeff] text-[#155e75] border-[#a5f3fc]";
    default:
      return "bg-[#fff7ed] text-[#9a3412] border-[#fed7aa]";
  }
}

/** Builds disaster-type filter pills ordered by count desc then label asc. */
export function getEventTypeOptions(events: DisasterEventSummaryDTO[]): EventTypeOption[] {
  const byType = new Map<string, EventTypeOption>();
  for (const ev of events) {
    const existing = byType.get(ev.type);
    if (existing) {
      existing.count += 1;
    } else {
      byType.set(ev.type, {
        type: ev.type,
        label: ev.typeLabel,
        count: 1,
      });
    }
  }
  return Array.from(byType.values()).sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.label.localeCompare(b.label, "id");
  });
}

/** Filters events by type, nature, and text query, then splits specific vs weekly recaps. */
export function filterAndGroupEvents(
  events: DisasterEventSummaryDTO[],
  filters: EventDirectoryFilters
): {
  specificEvents: DisasterEventSummaryDTO[];
  weeklyRecaps: DisasterEventSummaryDTO[];
  totalMatched: number;
} {
  const q = filters.query.trim().toLowerCase();

  const matched = events.filter((ev) => {
    if (filters.type !== "ALL" && ev.type !== filters.type) return false;
    if (filters.nature !== "ALL" && ev.nature !== filters.nature) return false;
    if (q) {
      const provinceNames = ev.provinceCodes
        .map((code) => getProvinceByCode(code)?.name ?? "")
        .join(" ");
      const haystack = `${ev.name} ${ev.typeLabel} ${ev.description ?? ""} ${provinceNames}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });

  const specificEvents: DisasterEventSummaryDTO[] = [];
  const weeklyRecaps: DisasterEventSummaryDTO[] = [];

  for (const ev of matched) {
    if (isWeeklyNationalRecap(ev)) {
      weeklyRecaps.push(ev);
    } else {
      specificEvents.push(ev);
    }
  }

  return {
    specificEvents,
    weeklyRecaps,
    totalMatched: matched.length,
  };
}

