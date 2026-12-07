import { describe, expect, it } from "vitest";
import {
  filterAndGroupEvents,
  getDisasterNatureLabel,
  getDisasterTypeBadgeClasses,
  getEventTypeOptions,
  isWeeklyNationalRecap,
} from "@/lib/events-directory";
import type { DisasterEventSummaryDTO } from "@/types/aid";

const SAMPLE_EVENTS: DisasterEventSummaryDTO[] = [
  {
    id: "evt-karhutla-weekly",
    name: "Karhutla Mingguan Nasional (Nov 2026)",
    type: "OTHER",
    typeLabel: "Lainnya / Karhutla",
    nature: "ENVIRONMENTAL",
    occurredAt: "2026-11-17T00:00:00.000Z",
    description: "Kejadian mingguan resmi BNPB kategori Karhutla.",
    impactedRegionsCount: 3,
    statsCount: 3,
    verifiedNeedsCount: 0,
    confirmedDeliveriesCount: 0,
    provinceCodes: ["14", "62"],
    hasSimulationData: false,
  },
  {
    id: "evt-banjir-weekly",
    name: "Banjir Mingguan Nasional (Nov 2026)",
    type: "FLOOD",
    typeLabel: "Banjir",
    nature: "ENVIRONMENTAL",
    occurredAt: "2026-11-16T00:00:00.000Z",
    description: "Kejadian mingguan resmi BNPB kategori Banjir.",
    impactedRegionsCount: 20,
    statsCount: 10,
    verifiedNeedsCount: 0,
    confirmedDeliveriesCount: 0,
    provinceCodes: ["11", "32"],
    hasSimulationData: false,
  },
  {
    id: "evt-flores-2026",
    name: "Gempabumi Flores NTT Agustus 2026",
    type: "EARTHQUAKE",
    typeLabel: "Gempabumi",
    nature: "GEOLOGICAL",
    occurredAt: "2026-08-15T00:00:00.000Z",
    description: "Gempabumi tektonik sesar naik busur belakang Flores (NTT, NTB, Sulsel selatan).",
    impactedRegionsCount: 10,
    statsCount: 8,
    verifiedNeedsCount: 2,
    confirmedDeliveriesCount: 1,
    provinceCodes: ["53"],
    hasSimulationData: false,
  },
  {
    id: "evt-sumatera-banjir",
    name: "Banjir dan Longsor Sumatera (BNPB)",
    type: "FLOOD",
    typeLabel: "Banjir",
    nature: "ENVIRONMENTAL",
    occurredAt: "2025-11-21T00:00:00.000Z",
    description: "Bencana hidrometeorologi wilayah Sumatera.",
    impactedRegionsCount: 12,
    statsCount: 6,
    verifiedNeedsCount: 1,
    confirmedDeliveriesCount: 0,
    provinceCodes: ["12", "13"],
    hasSimulationData: false,
  },
];

describe("events-directory helpers (Opsi A)", () => {
  it("classifies weekly national BNPB recaps separately from specific events", () => {
    expect(isWeeklyNationalRecap(SAMPLE_EVENTS[0])).toBe(true);
    expect(isWeeklyNationalRecap(SAMPLE_EVENTS[1])).toBe(true);
    expect(isWeeklyNationalRecap(SAMPLE_EVENTS[2])).toBe(false);
    expect(isWeeklyNationalRecap(SAMPLE_EVENTS[3])).toBe(false);
  });

  it("splits specific events and weekly recaps cleanly when filters are ALL", () => {
    const grouped = filterAndGroupEvents(SAMPLE_EVENTS, {
      type: "ALL",
      nature: "ALL",
      query: "",
    });
    expect(grouped.totalMatched).toBe(4);
    expect(grouped.specificEvents.map((e) => e.id)).toEqual([
      "evt-flores-2026",
      "evt-sumatera-banjir",
    ]);
    expect(grouped.weeklyRecaps.map((e) => e.id)).toEqual([
      "evt-karhutla-weekly",
      "evt-banjir-weekly",
    ]);
  });

  it("filters by disaster type and nature accurately", () => {
    const floodsOnly = filterAndGroupEvents(SAMPLE_EVENTS, {
      type: "FLOOD",
      nature: "ALL",
      query: "",
    });
    expect(floodsOnly.totalMatched).toBe(2);
    expect(floodsOnly.specificEvents.map((e) => e.id)).toEqual(["evt-sumatera-banjir"]);
    expect(floodsOnly.weeklyRecaps.map((e) => e.id)).toEqual(["evt-banjir-weekly"]);

    const geoOnly = filterAndGroupEvents(SAMPLE_EVENTS, {
      type: "ALL",
      nature: "GEOLOGICAL",
      query: "",
    });
    expect(geoOnly.totalMatched).toBe(1);
    expect(geoOnly.specificEvents.map((e) => e.id)).toEqual(["evt-flores-2026"]);
    expect(geoOnly.weeklyRecaps).toHaveLength(0);
  });

  it("matches search queries against event name, description, and province name via provinceCodes", () => {
    const byProvince = filterAndGroupEvents(SAMPLE_EVENTS, {
      type: "ALL",
      nature: "ALL",
      query: "Nusa Tenggara Timur",
    });
    expect(byProvince.totalMatched).toBe(1);
    expect(byProvince.specificEvents[0]?.id).toBe("evt-flores-2026");

    const byTitle = filterAndGroupEvents(SAMPLE_EVENTS, {
      type: "ALL",
      nature: "ALL",
      query: "Sumatera",
    });
    expect(byTitle.totalMatched).toBe(1);
    expect(byTitle.specificEvents[0]?.id).toBe("evt-sumatera-banjir");
  });

  it("builds dynamic type options sorted by count descending without zero-count entries", () => {
    const options = getEventTypeOptions(SAMPLE_EVENTS);
    expect(options).toEqual([
      { type: "FLOOD", label: "Banjir", count: 2 },
      { type: "EARTHQUAKE", label: "Gempabumi", count: 1 },
      { type: "OTHER", label: "Lainnya / Karhutla", count: 1 },
    ]);
  });

  it("returns distinct badge classes and nature labels for known and fallback types", () => {
    expect(getDisasterNatureLabel("GEOLOGICAL")).toBe("Geologis");
    expect(getDisasterNatureLabel("ENVIRONMENTAL")).toBe("Hidrometeorologis");
    expect(getDisasterTypeBadgeClasses("EARTHQUAKE")).toContain("#991b1b");
    expect(getDisasterTypeBadgeClasses("FLOOD")).toContain("#1e40af");
    expect(getDisasterTypeBadgeClasses("UNKNOWN_CUSTOM")).toContain("#9a3412");
  });
});

