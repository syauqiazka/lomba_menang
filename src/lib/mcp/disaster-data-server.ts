import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { getDisasterIncidentsFeed } from '@/lib/live-incidents';
import { getDisasterTrends } from '@/lib/trends-data';
import { getRegionDetail } from '@/lib/map-data';
import { getFallbackSourcesRegistry } from '@/lib/local-db-fallback';
import {
  getReconciliationOverview,
  listDisasterEventsWithSummary,
} from '@/lib/aid-store';
import type { AidCategory } from '@/types/aid';
import type { IncidentCategory } from '@/types/map';
import type { TrendCategory, TrendRange } from '@/types/trends';

/**
 * Factory for MCP Server 1: Disaster Data & Trends (read-only).
 * Wraps the existing official data layer (BNPB, BMKG, PVMBG MAGMA, NASA FIRMS,
 * NASA EONET, USGS, GDACS, and SITABA PU).
 */
export function createDisasterDataMcpServer(): McpServer {
  const server = new McpServer({
    name: 'satgas-disaster-data-mcp',
    version: '1.0.0',
  });

  server.tool(
    'get_disaster_incidents',
    'Mengambil daftar kejadian bencana terkini dan titik panas di Indonesia dari sumber resmi (BMKG, BNPB, MAGMA ESDM, NASA FIRMS, USGS, GDACS).',
    {
      category: z
        .enum(['ALL', 'FLOOD', 'LANDSLIDE', 'EARTHQUAKE', 'EXTREME_WEATHER', 'VOLCANO', 'OTHER'])
        .optional()
        .describe('Kategori bencana: ALL, FLOOD (banjir), LANDSLIDE (longsor/akses), EARTHQUAKE (gempa), EXTREME_WEATHER (cuaca ekstrem), VOLCANO (gunung api), OTHER (karhutla/titik panas).'),
      provinceCode: z
        .string()
        .optional()
        .describe('Filter opsional kode provinsi 2 digit (misal "32" untuk Jawa Barat, "53" untuk NTT).'),
      limit: z
        .number()
        .int()
        .min(1)
        .max(50)
        .optional()
        .describe('Jumlah maksimum kejadian yang dikembalikan (default 15, maks 50).'),
    },
    async ({ category, provinceCode, limit }) => {
      const feed = await getDisasterIncidentsFeed({
        category: (category ?? 'ALL') as IncidentCategory | 'ALL',
      });

      let filtered = feed.incidents;
      if (provinceCode) {
        const pCode = provinceCode.trim();
        filtered = filtered.filter(
          (inc) => inc.provinceCode === pCode || (inc.regionCode && inc.regionCode.startsWith(pCode))
        );
      }

      const maxItems = limit ?? 15;
      const items = filtered.slice(0, maxItems).map((inc) => ({
        id: inc.id,
        title: inc.title,
        category: inc.category,
        categoryLabel: inc.categoryLabel,
        occurredAt: inc.occurredAt,
        locationText: inc.locationText,
        provinceCode: inc.provinceCode,
        regionCode: inc.regionCode,
        coordinates: inc.coordinates,
        precisionLabel: inc.precisionLabel,
        summary: inc.summary,
        metrics: inc.metrics,
        sourceName: inc.source?.publisher ?? inc.source?.title,
        sourceUrl: inc.source?.url,
      }));

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              updatedAt: feed.updatedAt,
              totalMatched: filtered.length,
              returnedCount: items.length,
              incidents: items,
              liveStatus: feed.liveStatus,
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'get_disaster_trends',
    'Mengambil ringkasan tren bencana Indonesia (7 hari terakhir, perbandingan minggu lalu & tahun lalu, puncak harian, dan 5 provinsi dengan kenaikan tertinggi).',
    {
      category: z
        .enum(['ALL', 'FLOOD', 'LANDSLIDE', 'EARTHQUAKE', 'EXTREME_WEATHER', 'VOLCANO', 'OTHER'])
        .optional()
        .describe('Kategori bencana untuk tren (default ALL).'),
      rangeDays: z
        .union([z.literal(7), z.literal(30), z.literal(90), z.literal(365)])
        .optional()
        .describe('Rentang hari analisis tren: 7, 30, 90, atau 365 (default 30).'),
    },
    async ({ category, rangeDays }) => {
      const trends = await getDisasterTrends({
        category: (category ?? 'ALL') as TrendCategory,
        rangeDays: (rangeDays ?? 30) as TrendRange,
      });

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              updatedAt: trends.updatedAt,
              dataUntilLabel: trends.dataUntilLabel,
              category: trends.category,
              categoryLabel: trends.categoryLabel,
              rangeDays: trends.rangeDays,
              unitLabel: trends.unitLabel,
              hasPrevYearComparison: trends.hasPrevYearComparison,
              periodLabels: trends.periodLabels,
              summary: trends.summary,
              streakCounts: trends.streakCounts,
              topIncreases: trends.topIncreases.slice(0, 5),
              topProvincesBy7d: trends.provinces.slice(0, 10).map((p) => ({
                provinceCode: p.code,
                name: p.name,
                count7d: p.count7d,
                pctVsPrevWeek: p.pctVsPrevWeek,
                count30d: p.count30d,
                pctVsPrevYear: p.pctVsPrevYear,
                ratioVsPrevYear: p.ratioVsPrevYear,
                reportLabel: p.reportLabel,
              })),
              liveStatus: trends.liveStatus,
              sourceSummary: trends.sourceSummary,
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'get_region_detail',
    'Mengambil detail status akses bantuan, statistik, dan riwayat dampak bencana suatu provinsi atau kabupaten/kota berdasarkan kode wilayah.',
    {
      regionCode: z
        .string()
        .min(2)
        .max(6)
        .describe('Kode wilayah Kemendagri/BPS: 2 digit untuk provinsi (misal "32") atau 4 digit untuk kabupaten/kota (misal "3204").'),
    },
    async ({ regionCode }) => {
      const detail = await getRegionDetail(regionCode.trim());
      if (!detail) {
        return {
          content: [
            {
              type: 'text' as const,
              text: JSON.stringify({
                found: false,
                message: `Wilayah dengan kode ${regionCode} tidak ditemukan.`,
              }),
            },
          ],
        };
      }
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              found: true,
              region: detail,
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'list_official_sources',
    'Menampilkan daftar sumber data resmi dan terverifikasi yang digunakan oleh platform ResQMap.',
    {},
    async () => {
      const sources = await getFallbackSourcesRegistry();
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              totalSources: sources.length,
              sources: sources.map((s) => ({
                id: s.id,
                title: s.title,
                category: s.category,
                url: s.url,
                publicationDate: s.publicationDate,
              })),
            }),
          },
        ],
      };
    }
  );

  server.tool(
    'get_aid_reconciliation',
    'Mengambil ringkasan kebutuhan masyarakat terverifikasi, bantuan terkonfirmasi diterima, dan selisih kebutuhan per kejadian bencana (baca-saja).',
    {
      eventId: z.string().optional().describe('ID kejadian bencana opsional dari ResQMap.'),
      regionCode: z.string().optional().describe('Kode BPS wilayah opsional (misal 5308 atau 53).'),
      category: z
        .enum([
          'FOOD',
          'CLEAN_WATER',
          'SHELTER',
          'MEDICAL',
          'SANITATION',
          'CLOTHING',
          'LOGISTICS',
          'ACCESS_EQUIPMENT',
          'OTHER',
        ])
        .optional(),
      includeSimulation: z
        .boolean()
        .optional()
        .describe('Sertakan data demo berlabel [SIMULASI] jika diminta secara eksplisit (default false).'),
    },
    async ({ eventId, regionCode, category, includeSimulation }) => {
      const [reconciliation, eventsRes] = await Promise.all([
        getReconciliationOverview({
          eventId,
          regionCode,
          category: category as AidCategory | undefined,
          includeSimulation: Boolean(includeSimulation),
        }),
        listDisasterEventsWithSummary({
          includeSimulation: Boolean(includeSimulation),
          page: 1,
          limit: 10,
        }),
      ]);

      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              updatedAt: new Date().toISOString(),
              policyNotice:
                'AI bersifat baca-saja, tidak menetapkan status VERIFIED, dan tidak mengarang angka kebutuhan maupun bantuan.',
              eventsCount: eventsRes.events.length,
              events: eventsRes.events.map((e) => ({
                id: e.id,
                name: e.name,
                occurredAt: e.occurredAt,
                verifiedNeedsCount: e.verifiedNeedsCount,
                confirmedDeliveriesCount: e.confirmedDeliveriesCount,
              })),
              reconciliation,
            }),
          },
        ],
      };
    }
  );

  return server;
}
