import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getMapRegions, getAllMapRegencies } from '@/lib/map-data';
import { getDisasterIncidentsFeed } from '@/lib/live-incidents';

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

const INARISK_HAZARDS = [
  {
    id: 'banjir',
    name: 'Bahaya Banjir (inaRISK BNPB)',
    wmsLayer: 'inarisk:layer_bahaya_banjir',
    description: 'Indeks bahaya banjir nasional berdasarkan histori genangan, topografi, dan curah hujan ekstrem.',
    source: 'https://gis.bnpb.go.id/',
  },
  {
    id: 'longsor',
    name: 'Bahaya Tanah Longsor (inaRISK BNPB)',
    wmsLayer: 'inarisk:layer_bahaya_tanah_longsor',
    description: 'Indeks bahaya gerakan tanah berdasarkan kemiringan lereng, jenis tanah, dan zona kerentanan geologi.',
    source: 'https://gis.bnpb.go.id/',
  },
  {
    id: 'gempa',
    name: 'Bahaya Gempabumi (inaRISK BNPB)',
    wmsLayer: 'inarisk:layer_bahaya_gempabumi',
    description: 'Indeks bahaya guncangan gempabumi berbasis peta sumber dan bahaya gempa nasional (PuSGeN).',
    source: 'https://gis.bnpb.go.id/',
  },
  {
    id: 'karhutla',
    name: 'Bahaya Kebakaran Hutan dan Lahan (inaRISK BNPB)',
    wmsLayer: 'inarisk:layer_bahaya_karhutla',
    description: 'Indeks bahaya karhutla berdasarkan tutupan lahan gambut, histori hotspot, dan kekeringan.',
    source: 'https://gis.bnpb.go.id/',
  },
  {
    id: 'gunungapi',
    name: 'Bahaya Letusan Gunung Api (inaRISK & PVMBG)',
    wmsLayer: 'inarisk:layer_bahaya_gunungapi',
    description: 'Kawasan Rawan Bencana (KRB) gunung api aktif dari PVMBG Badan Geologi dan inaRISK BNPB.',
    source: 'https://magma.esdm.go.id/',
  },
];

/**
 * Factory for MCP Server 2: Geospatial & inaRISK (read-only).
 * Provides region lookup, inaRISK hazard layer metadata, and Haversine proximity search.
 */
export function createGeoMapsMcpServer(): McpServer {
  const server = new McpServer({
    name: 'satgas-geo-maps-mcp',
    version: '1.0.0',
  });

  server.tool(
    'search_indonesia_regions',
    'Mencari provinsi atau kabupaten/kota di Indonesia berdasarkan nama untuk mendapatkan kode wilayah, koordinat centroid, dan status akses bantuan.',
    {
      query: z
        .string()
        .min(2)
        .max(80)
        .describe('Kata kunci nama provinsi atau kabupaten/kota (misal "Sumedang", "Papua Selatan", "Aceh").'),
      level: z
        .enum(['ALL', 'PROVINCE', 'REGENCY'])
        .optional()
        .describe('Filter tingkat wilayah: ALL, PROVINCE, atau REGENCY (default ALL).'),
      limit: z
        .number()
        .int()
        .min(1)
        .max(25)
        .optional()
        .describe('Jumlah maksimum hasil (default 10).'),
    },
    async ({ query, level, limit }) => {
      const q = query.trim().toLowerCase();
      const targetLevel = level ?? 'ALL';
      const maxResults = limit ?? 10;

      const [provinces, regencies] = await Promise.all([
        targetLevel === 'REGENCY' ? Promise.resolve([]) : getMapRegions(),
        targetLevel === 'PROVINCE' ? Promise.resolve([]) : getAllMapRegencies(),
      ]);

      const combined = [...provinces, ...regencies];
      const matches = combined
        .filter((r) => r.name.toLowerCase().includes(q) || r.code.includes(q))
        .slice(0, maxResults)
        .map((r) => ({
          code: r.code,
          name: r.name,
          level: r.level,
          parentCode: r.parentCode,
          status: r.status ?? 'TIDAK_ADA_LAPORAN_KHUSUS',
          centroid: r.centroid,
        }));

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              query,
              totalMatched: matches.length,
              regions: matches,
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'get_inarisk_hazard_info',
    'Mengambil informasi layer indeks bahaya inaRISK BNPB (banjir, longsor, gempa, karhutla, gunung api) yang tersedia di peta interaktif platform.',
    {
      hazardType: z
        .enum(['ALL', 'banjir', 'longsor', 'gempa', 'karhutla', 'gunungapi'])
        .optional()
        .describe('Jenis bahaya yang dicari (default ALL).'),
    },
    async ({ hazardType }) => {
      const target = hazardType ?? 'ALL';
      const layers =
        target === 'ALL'
          ? INARISK_HAZARDS
          : INARISK_HAZARDS.filter((h) => h.id === target);

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              platformMapUrl: '/peta',
              layers,
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'find_nearby_incidents',
    'Mencari kejadian bencana dan titik panas terdekat dalam radius tertentu (km) dari koordinat lintang/bujur di Indonesia.',
    {
      lat: z.number().min(-12).max(7).describe('Lintang (latitude) lokasi, misal -6.9175 untuk Bandung.'),
      lng: z.number().min(94).max(142).describe('Bujur (longitude) lokasi, misal 107.6191 untuk Bandung.'),
      radiusKm: z
        .number()
        .min(5)
        .max(1000)
        .optional()
        .describe('Radius pencarian dalam kilometer (default 150 km, maks 1000 km).'),
      limit: z
        .number()
        .int()
        .min(1)
        .max(30)
        .optional()
        .describe('Jumlah maksimum kejadian terdekat (default 10).'),
    },
    async ({ lat, lng, radiusKm, limit }) => {
      const radius = radiusKm ?? 150;
      const maxItems = limit ?? 10;
      const feed = await getDisasterIncidentsFeed({ category: 'ALL' });

      const nearby = feed.incidents
        .map((inc) => {
          const [incLng, incLat] = inc.coordinates;
          const distanceKm = Math.round(haversineKm(lat, lng, incLat, incLng) * 10) / 10;
          return {
            id: inc.id,
            title: inc.title,
            category: inc.category,
            categoryLabel: inc.categoryLabel,
            occurredAt: inc.occurredAt,
            locationText: inc.locationText,
            coordinates: inc.coordinates,
            distanceKm,
            summary: inc.summary,
            sourceName: inc.source?.publisher ?? inc.source?.title,
          };
        })
        .filter((item) => item.distanceKm <= radius)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, maxItems);

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              center: { lat, lng },
              radiusKm: radius,
              foundCount: nearby.length,
              incidents: nearby,
            }),
          },
        ],
      };
    }
  );

  return server;
}
