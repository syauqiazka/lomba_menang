interface StoredIdempotentResponse {
  status: number;
  body: Record<string, unknown>;
  createdAtMs: number;
}

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;
const MAX_IDEMPOTENCY_ENTRIES = 2_000;
const KEY_PATTERN = /^[a-zA-Z0-9._:-]{8,128}$/;

const globalForIdem = globalThis as unknown as {
  __resqmapIdempotency?: Map<string, StoredIdempotentResponse>;
};

const idempotencyStore =
  globalForIdem.__resqmapIdempotency ??
  (globalForIdem.__resqmapIdempotency = new Map<string, StoredIdempotentResponse>());

export function resetIdempotencyStore(): void {
  idempotencyStore.clear();
}

export function extractIdempotencyKey(
  request: Request,
  bodyClientSubmissionId?: unknown
): string | null {
  const headerVal = request.headers.get('x-idempotency-key')?.trim();
  const raw =
    headerVal ||
    (typeof bodyClientSubmissionId === 'string' ? bodyClientSubmissionId.trim() : '');
  if (!raw || !KEY_PATTERN.test(raw)) {
    return null;
  }
  return raw;
}

function buildCompositeKey(userId: string, endpoint: string, key: string): string {
  return `${userId}:${endpoint}:${key}`;
}

export function getIdempotentReplay(params: {
  userId: string;
  endpoint: string;
  key: string | null;
  nowMs?: number;
}): { status: number; body: Record<string, unknown> } | null {
  if (!params.key) return null;
  const now = params.nowMs ?? Date.now();
  const composite = buildCompositeKey(params.userId, params.endpoint, params.key);
  const hit = idempotencyStore.get(composite);
  if (!hit) return null;
  if (now - hit.createdAtMs > IDEMPOTENCY_TTL_MS) {
    idempotencyStore.delete(composite);
    return null;
  }
  return { status: hit.status, body: hit.body };
}

export function storeIdempotentResponse(params: {
  userId: string;
  endpoint: string;
  key: string | null;
  status: number;
  body: Record<string, unknown>;
  nowMs?: number;
}): void {
  if (!params.key || params.status < 200 || params.status >= 300) return;
  const now = params.nowMs ?? Date.now();
  const composite = buildCompositeKey(params.userId, params.endpoint, params.key);

  if (idempotencyStore.size >= MAX_IDEMPOTENCY_ENTRIES) {
    const cutoff = now - IDEMPOTENCY_TTL_MS;
    for (const [k, v] of idempotencyStore.entries()) {
      if (v.createdAtMs < cutoff) idempotencyStore.delete(k);
    }
    while (idempotencyStore.size >= MAX_IDEMPOTENCY_ENTRIES) {
      const oldest = idempotencyStore.keys().next().value;
      if (!oldest) break;
      idempotencyStore.delete(oldest);
    }
  }

  idempotencyStore.set(composite, {
    status: params.status,
    body: params.body,
    createdAtMs: now,
  });
}
