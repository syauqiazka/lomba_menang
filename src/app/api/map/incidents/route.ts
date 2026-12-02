import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { detectIncidentAnomalies, evaluateSourceFreshness } from '@/lib/data-quality';
import { getDisasterIncidentsFeed } from '@/lib/live-incidents';
import type { IncidentCategory, IncidentsFeedResponse } from '@/types/map';

const QuerySchema = z.object({
  category: z
    .enum(['ALL', 'FLOOD', 'LANDSLIDE', 'EARTHQUAKE', 'EXTREME_WEATHER', 'VOLCANO', 'OTHER'])
    .optional(),
  refresh: z.enum(['0', '1']).optional(),
  bbox: z
    .string()
    .regex(/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/)
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const REFRESH_COOLDOWN_MS = 10_000;
let lastForcedRefreshAt = 0;
let lastRefreshCache: IncidentsFeedResponse | null = null;

function parseBbox(raw?: string): [number, number, number, number] | null {
  if (!raw) return null;
  const nums = raw.split(',').map((s) => Number.parseFloat(s));
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) return null;
  const [minLng, minLat, maxLng, maxLat] = nums;
  if (minLng > maxLng || minLat > maxLat) return null;
  return [minLng, minLat, maxLng, maxLat];
}

function buildSourceFreshness(feed: IncidentsFeedResponse) {
  const status = feed.liveStatus;
  return {
    bmkgInatews: evaluateSourceFreshness({
      isLive: (status.bmkgInatews ?? status.bmkg) === 'live',
      fetchedAtIso: feed.bmkgRealtimeUpdatedAt ?? feed.updatedAt,
      staleThresholdMinutes: 90,
    }),
    bmkgNowcast: evaluateSourceFreshness({
      isLive: status.bmkgNowcast === 'live',
      fetchedAtIso: feed.updatedAt,
      staleThresholdMinutes: 90,
    }),
    magmaVolcano: evaluateSourceFreshness({
      isLive: status.magmaVolcano === 'live',
      fetchedAtIso: feed.updatedAt,
      staleThresholdMinutes: 240,
    }),
    nasaFirms: evaluateSourceFreshness({
      isLive: status.nasaFirms === 'live',
      fetchedAtIso: feed.updatedAt,
      staleThresholdMinutes: 360,
    }),
    usgs: evaluateSourceFreshness({
      isLive: status.usgs === 'live',
      fetchedAtIso: feed.updatedAt,
      staleThresholdMinutes: 120,
    }),
    bnpbWeekly: evaluateSourceFreshness({
      isLive: status.bnpbWeekly === 'live',
      fetchedAtIso: feed.updatedAt,
      staleThresholdMinutes: 360,
    }),
    rainViewer: evaluateSourceFreshness({
      isLive: status.rainViewer === 'live',
      unavailable: status.rainViewer === 'unavailable',
      fetchedAtIso: feed.updatedAt,
      staleThresholdMinutes: 90,
    }),
  };
}

export async function GET(request: NextRequest) {
  const rawParams = {
    category: request.nextUrl.searchParams.get('category') ?? undefined,
    refresh: request.nextUrl.searchParams.get('refresh') ?? undefined,
    bbox: request.nextUrl.searchParams.get('bbox') ?? undefined,
    page: request.nextUrl.searchParams.get('page') ?? undefined,
    limit: request.nextUrl.searchParams.get('limit') ?? undefined,
  };

  const parsed = QuerySchema.safeParse(rawParams);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Parameter kategori, bbox, paginasi, atau refresh tidak valid.' },
      { status: 400 }
    );
  }

  const { category = 'ALL', refresh, bbox: rawBbox, page, limit } = parsed.data;
  const wantsForce = refresh === '1';
  const bbox = parseBbox(rawBbox);

  try {
    const now = Date.now();
    let feed: IncidentsFeedResponse;

    if (wantsForce && lastRefreshCache && now - lastForcedRefreshAt < REFRESH_COOLDOWN_MS) {
      const incidents =
        category === 'ALL'
          ? lastRefreshCache.incidents
          : lastRefreshCache.incidents.filter((i) => i.category === category);
      feed = { ...lastRefreshCache, incidents };
    } else {
      feed = await getDisasterIncidentsFeed({
        forceRefresh: wantsForce,
        category: category as IncidentCategory | 'ALL',
      });
      if (wantsForce && category === 'ALL') {
        lastForcedRefreshAt = now;
        lastRefreshCache = feed;
      }
    }

    let scopedIncidents = feed.incidents;
    if (bbox) {
      const [minLng, minLat, maxLng, maxLat] = bbox;
      scopedIncidents = scopedIncidents.filter((inc) => {
        const [lng, lat] = inc.coordinates;
        return lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat;
      });
    }

    const totalMatched = scopedIncidents.length;
    const anomalies = detectIncidentAnomalies(scopedIncidents, now);
    const isPaginated = page !== undefined || limit !== undefined;
    const safePage = page ?? 1;
    const safeLimit = limit ?? Math.max(1, totalMatched);
    const pagedIncidents = isPaginated
      ? scopedIncidents.slice((safePage - 1) * safeLimit, safePage * safeLimit)
      : scopedIncidents;

    return NextResponse.json(
      {
        ...feed,
        incidents: pagedIncidents,
        pagination: {
          page: safePage,
          limit: safeLimit,
          totalCount: totalMatched,
          totalPages: isPaginated ? Math.max(1, Math.ceil(totalMatched / safeLimit)) : 1,
          hasMore: isPaginated ? safePage * safeLimit < totalMatched : false,
        },
        sourceFreshness: buildSourceFreshness(feed),
        qualitySummary: {
          anomalyCount: anomalies.length,
          anomalies: anomalies.slice(0, 25),
        },
      },
      {
        headers: {
          'Cache-Control': wantsForce
            ? 'no-store'
            : 'public, s-maxage=30, stale-while-revalidate=60',
        },
      }
    );
  } catch (error) {
    console.error('Error fetching disaster incidents feed:', error);
    return NextResponse.json(
      { error: 'Gagal memuat feed titik bencana resmi saat ini.' },
      { status: 500 }
    );
  }
}
