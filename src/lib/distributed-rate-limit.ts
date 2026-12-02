export type RateLimitBackend = 'upstash-redis' | 'memory-fallback';

export type DistributedRateLimitResult =
  | {
      usedRedis: true;
      backend: 'upstash-redis';
      allowed: boolean;
      limit: number;
      count: number;
      remaining: number;
      resetAtMs: number;
    }
  | {
      usedRedis: false;
      backend: 'memory-fallback';
    };

function getUpstashConfig(): { restUrl: string; restToken: string } | null {
  const rawUrl = process.env.UPSTASH_REDIS_REST_URL?.trim().replace(/\/+$/, '');
  const rawToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!rawUrl || !rawToken || !rawUrl.startsWith('https://')) {
    return null;
  }
  return { restUrl: rawUrl, restToken: rawToken };
}

export function isUpstashRateLimitConfigured(): boolean {
  return getUpstashConfig() !== null;
}

export async function checkDistributedRateLimit(input: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): Promise<DistributedRateLimitResult> {
  const config = getUpstashConfig();
  if (!config) {
    return { usedRedis: false, backend: 'memory-fallback' };
  }

  const nowMs = input.nowMs ?? Date.now();
  const bucketIndex = Math.floor(nowMs / input.windowMs);
  const resetAtMs = (bucketIndex + 1) * input.windowMs;
  const redisKey = `rl:${input.key}:${bucketIndex}`;

  try {
    const response = await fetch(`${config.restUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.restToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        ['INCR', redisKey],
        ['PTTL', redisKey],
      ]),
      signal: AbortSignal.timeout(1500),
    });

    if (!response.ok) {
      return { usedRedis: false, backend: 'memory-fallback' };
    }

    const results = (await response.json()) as Array<{ result?: number; error?: string }>;
    const count = typeof results?.[0]?.result === 'number' ? results[0].result : null;
    const pttl = typeof results?.[1]?.result === 'number' ? results[1].result : -1;

    if (count === null || count < 1) {
      return { usedRedis: false, backend: 'memory-fallback' };
    }

    if (count === 1 || pttl < 0) {
      await fetch(
        `${config.restUrl}/pexpire/${encodeURIComponent(redisKey)}/${Math.max(1000, Math.floor(input.windowMs))}`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.restToken}` },
          signal: AbortSignal.timeout(1000),
        }
      ).catch(() => undefined);
    }

    const remaining = Math.max(0, input.limit - count);
    return {
      usedRedis: true,
      backend: 'upstash-redis',
      allowed: count <= input.limit,
      limit: input.limit,
      count,
      remaining,
      resetAtMs,
    };
  } catch {
    return { usedRedis: false, backend: 'memory-fallback' };
  }
}
