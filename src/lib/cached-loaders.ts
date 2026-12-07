import { cacheLife, cacheTag } from 'next/cache';
import {
  getDisasterEventDetailWithTimeline,
  getReconciliationOverview,
  listDisasterEventsWithSummary,
} from '@/lib/aid-store';
import { getBmkgRealtimeEarthquakes } from '@/lib/bmkg-realtime';
import { getDisasterIncidentsFeed } from '@/lib/live-incidents';
import { getAllCaseStudySummaries } from '@/lib/case-studies';
import { queryPublicCommunityReportsPaginated } from '@/lib/community-store';
import {
  getAllMapRegencies,
  getMapRegions,
  getMapSummaryCounts,
} from '@/lib/map-data';
import { getNationalStatsBundle, getSourcesRegistry } from '@/lib/site-data';
import { getDisasterTrends } from '@/lib/trends-data';
import type { SourceRegistryItem } from '@/app/sumber/SourcesRegistryClient';

export async function getCachedLiveSituation() {
  'use cache';
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });

  const [bmkgResult, summaryCounts] = await Promise.all([
    Promise.race([
      getBmkgRealtimeEarthquakes().catch(() => null),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1800)),
    ]),
    getMapSummaryCounts(),
  ]);

  return {
    latestEq: bmkgResult?.response.latestEarthquake ?? null,
    isInatewsLive: bmkgResult?.response.liveStatus.inatews === 'live',
    updatedAt: bmkgResult?.response.updatedAt ?? null,
    summaryCounts,
  };
}

export async function getCachedHomeStats() {
  'use cache';
  cacheLife({ stale: 120, revalidate: 120, expire: 600 });

  return getNationalStatsBundle();
}

export async function getCachedCaseStudies() {
  'use cache';
  cacheLife({ stale: 300, revalidate: 300, expire: 900 });

  return getAllCaseStudySummaries();
}

export async function getCachedMapBundle() {
  'use cache';
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });

  const [regions, regencies, summaryCounts, initialIncidents] = await Promise.all([
    getMapRegions(),
    getAllMapRegencies(),
    getMapSummaryCounts(),
    getDisasterIncidentsFeed({ category: 'ALL' }),
  ]);

  return { regions, regencies, summaryCounts, initialIncidents };
}

export async function getCachedDisasterEvents() {
  'use cache';
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag('aid-data');

  return listDisasterEventsWithSummary({
    includeSimulation: false,
    page: 1,
    limit: 30,
  });
}

export async function getCachedEventDetail(eventId: string) {
  'use cache';
  cacheLife({ stale: 60, revalidate: 60, expire: 300 });
  cacheTag('aid-data');

  return getDisasterEventDetailWithTimeline(eventId, {
    includeSimulation: false,
  });
}

export async function getCachedSourcesRegistry(): Promise<SourceRegistryItem[]> {
  'use cache';
  cacheLife({ stale: 300, revalidate: 300, expire: 900 });

  const rows = await getSourcesRegistry();
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    publisher: row.publisher,
    url: row.url,
    category: row.category,
    publicationDate: row.publicationDate ? row.publicationDate.toISOString() : null,
    accessDate: row.accessDate.toISOString(),
    description: row.description,
    importBatchId: row.importBatchId,
  }));
}

export async function getCachedTrendsDefault() {
  'use cache';
  cacheLife({ stale: 300, revalidate: 300, expire: 900 });

  return getDisasterTrends({ category: 'ALL', rangeDays: 30 });
}

export async function getCachedAidOverview() {
  'use cache';
  cacheLife({ stale: 30, revalidate: 30, expire: 180 });
  cacheTag('aid-data');

  const [evResult, summary] = await Promise.all([
    listDisasterEventsWithSummary({
      includeSimulation: false,
      page: 1,
      limit: 30,
    }),
    getReconciliationOverview({ includeSimulation: false }),
  ]);

  return {
    events: evResult.events,
    summary,
  };
}

export async function getCachedCommunityFeed() {
  'use cache';
  cacheLife({ stale: 30, revalidate: 30, expire: 180 });
  cacheTag('community-data');

  return queryPublicCommunityReportsPaginated({
    page: 1,
    limit: 20,
  });
}
