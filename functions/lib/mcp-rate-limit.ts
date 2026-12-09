/**
 * Two-layer rate limiter for the public `/mcp` endpoint.
 *
 * Why two layers: the KV free tier allows 100,000 reads but only 1,000 writes
 * per day, so a limiter that writes to KV on every request can be drained by an
 * attacker with 1,000 requests. The per-IP minute window therefore lives in the
 * Cache API (`caches.default`, per data center, no KV quota at all) and KV is
 * only touched for the global daily cap, in batches.
 *
 * - Per IP, per minute: Cache API key
 *   `https://rate-limit.invalid/mcp/ip/<ip>/<minute window>`, value = count,
 *   `Cache-Control: max-age=120`. Default 120 requests/minute
 *   (`MCP_RATE_LIMIT_PER_MINUTE`). The window number is part of the key, so the
 *   counter resets when the minute rolls over.
 * - Global, per UTC day: KV key `mcp:day:<YYYYMMDD>` with `expirationTtl` of
 *   two days. Requests are counted in a Cache API "pending" bucket and merged
 *   into KV once `MCP_RATE_LIMIT_FLUSH_EVERY` (default 50) requests have piled
 *   up, and at most once per minute per data center. Default cap is 20,000
 *   requests/day (`MCP_RATE_LIMIT_DAILY`).
 *
 * IMPORTANT: the counters are not atomic and are split per data center, so the
 * limits are a coarse stop-gap that keeps the order of magnitude in check, not
 * an exact enforcement. Requests that are already rejected by the per-IP window
 * are not added to the daily counter, and a data center that goes idle can lose
 * its pending bucket to Cache eviction. Every KV/Cache failure fails open: the
 * limiter must never turn a working endpoint into a 5xx.
 *
 * The limiter is skipped entirely when `MCP_RATE_LIMIT_ENABLED=false`, when the
 * Cache API is unavailable (local development), or when no KV binding is
 * configured for the daily cap.
 */
import type { KVNamespace } from '@cloudflare/workers-types';

export interface RateLimitEnv {
  MCP_RATE_LIMIT?: KVNamespace;
  MCP_RATE_LIMIT_ENABLED?: string;
  MCP_RATE_LIMIT_PER_MINUTE?: string;
  MCP_RATE_LIMIT_DAILY?: string;
  MCP_RATE_LIMIT_FLUSH_EVERY?: string;
}

export interface RateLimitDecision {
  allowed: boolean;
  scope: 'none' | 'ip' | 'daily';
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

/** Minimal Cache API surface used by the limiter (`caches.default` satisfies it). */
export interface RateLimitCache {
  match(key: string): Promise<Response | undefined>;
  put(key: string, res: Response): Promise<void>;
}

export interface RateLimitDeps {
  now?: () => number;
  cache?: RateLimitCache;
}

const DEFAULT_PER_MINUTE = 120;
const DEFAULT_DAILY = 20_000;
const DEFAULT_FLUSH_EVERY = 50;

const MINUTE_MS = 60_000;
/** Minimum gap between two KV writes from the same data center. */
const FLUSH_MIN_INTERVAL_MS = 60_000;

/** IP window entries live a little longer than the window itself. */
const IP_WINDOW_TTL_SECONDS = 120;
/** Pending daily counts survive an idle data center for an hour. */
const PENDING_TTL_SECONDS = 3600;
/** Cached copy of the KV daily total; refreshed at most once a minute. */
const SNAPSHOT_TTL_SECONDS = 60;
const FLUSH_MARKER_TTL_SECONDS = 120;
const DAILY_KV_TTL_SECONDS = 172_800;

const CACHE_KEY_BASE = 'https://rate-limit.invalid/mcp';

/** JSON-RPC error code used for rate limit rejections. */
const RATE_LIMIT_ERROR_CODE = -32029;

/** Reads a positive integer from an environment string, falling back on junk. */
function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

/** `YYYYMMDD` in UTC for the given epoch milliseconds. */
function formatUtcDayKey(nowMs: number): string {
  const date = new Date(nowMs);
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${date.getUTCFullYear()}${month}${day}`;
}

/** Whole seconds until the current minute window ends (1..60). */
function secondsUntilNextMinute(nowMs: number): number {
  const elapsed = nowMs % MINUTE_MS;
  return Math.max(1, Math.ceil((MINUTE_MS - elapsed) / 1000));
}

/** Whole seconds until the next UTC midnight (1..86400). */
function secondsUntilNextUtcMidnight(nowMs: number): number {
  const date = new Date(nowMs);
  const nextMidnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
  return Math.max(1, Math.ceil((nextMidnight - nowMs) / 1000));
}

/** Resolves the Cache API to use, preferring an injected fake. */
function resolveCache(deps?: RateLimitDeps): RateLimitCache | undefined {
  if (deps?.cache) return deps.cache;
  try {
    // `caches.default` exists in the Workers runtime but not on the DOM
    // `CacheStorage` type, so read it through `globalThis` with a narrow shape.
    // This keeps the module type-checkable under both tsconfigs.
    const storage = (globalThis as unknown as { caches?: { default?: RateLimitCache } }).caches;
    return storage?.default;
  } catch {
    return undefined;
  }
}

/** Reads a counter from the Cache API; `null` means "no entry". */
async function readCounter(cache: RateLimitCache, key: string): Promise<number | null> {
  const cached = await cache.match(key);
  if (!cached) return null;
  const text = await cached.text();
  const parsed = Number.parseInt(text.trim(), 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/** Stores a counter in the Cache API with the given TTL. */
async function writeCounter(
  cache: RateLimitCache,
  key: string,
  value: number,
  ttlSeconds: number,
): Promise<void> {
  await cache.put(
    key,
    new Response(String(value), {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': `max-age=${ttlSeconds}`,
      },
    }),
  );
}

/** Reads the KV daily total; a missing or malformed value counts as zero. */
async function readKvTotal(kv: KVNamespace, dayKey: string): Promise<number> {
  const raw = await kv.get(dayKey);
  const parsed = typeof raw === 'string' ? Number.parseInt(raw, 10) : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/**
 * Applies the per-IP minute window and the global daily cap to one request.
 *
 * Order: the per-IP window is evaluated first (Cache API only) and a rejection
 * returns immediately without touching KV. Only requests that pass the per-IP
 * window are counted against the daily cap.
 *
 * @param request Incoming request; the client IP comes from `CF-Connecting-IP`.
 * @param env Pages environment holding the `MCP_RATE_LIMIT` KV binding and the
 *   optional overrides.
 * @param deps Test seams for the clock and the Cache API.
 * @returns Whether the request may proceed, plus the limit that was applied.
 */
export async function checkRateLimit(
  request: Request,
  env: RateLimitEnv | undefined,
  deps?: RateLimitDeps,
): Promise<RateLimitDecision> {
  const perMinute = parsePositiveInt(env?.MCP_RATE_LIMIT_PER_MINUTE, DEFAULT_PER_MINUTE);
  const failOpen: RateLimitDecision = {
    allowed: true,
    scope: 'none',
    limit: perMinute,
    remaining: perMinute,
    retryAfterSeconds: 0,
  };

  if (env?.MCP_RATE_LIMIT_ENABLED === 'false') return failOpen;

  const cache = resolveCache(deps);
  if (!cache) return failOpen;

  const now = deps?.now ? deps.now() : Date.now();

  try {
    // Layer 1: per-IP minute window in the Cache API.
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const window = Math.floor(now / MINUTE_MS);
    const ipKey = `${CACHE_KEY_BASE}/ip/${encodeURIComponent(ip)}/${window}`;
    const previous = (await readCounter(cache, ipKey)) ?? 0;
    const count = previous + 1;
    await writeCounter(cache, ipKey, count, IP_WINDOW_TTL_SECONDS);

    if (count > perMinute) {
      return {
        allowed: false,
        scope: 'ip',
        limit: perMinute,
        remaining: 0,
        retryAfterSeconds: secondsUntilNextMinute(now),
      };
    }

    const remaining = Math.max(0, perMinute - count);
    const allowed: RateLimitDecision = {
      allowed: true,
      scope: 'none',
      limit: perMinute,
      remaining,
      retryAfterSeconds: 0,
    };

    // Layer 2: global daily cap in KV. Without a binding there is nothing to enforce.
    const kv = env?.MCP_RATE_LIMIT;
    if (!kv) return allowed;

    const daily = parsePositiveInt(env?.MCP_RATE_LIMIT_DAILY, DEFAULT_DAILY);
    const flushEvery = parsePositiveInt(env?.MCP_RATE_LIMIT_FLUSH_EVERY, DEFAULT_FLUSH_EVERY);
    const day = formatUtcDayKey(now);
    const kvDayKey = `mcp:day:${day}`;
    const pendingKey = `${CACHE_KEY_BASE}/day/${day}/pending`;
    const snapshotKey = `${CACHE_KEY_BASE}/day/${day}/total`;
    const flushKey = `${CACHE_KEY_BASE}/day/${day}/flushed`;

    let storedTotal = await readCounter(cache, snapshotKey);
    if (storedTotal === null) {
      storedTotal = await readKvTotal(kv, kvDayKey);
      await writeCounter(cache, snapshotKey, storedTotal, SNAPSHOT_TTL_SECONDS);
    }

    const pending = (await readCounter(cache, pendingKey)) ?? 0;
    if (storedTotal + pending + 1 > daily) {
      return {
        allowed: false,
        scope: 'daily',
        limit: daily,
        remaining: 0,
        retryAfterSeconds: secondsUntilNextUtcMidnight(now),
      };
    }

    const nextPending = pending + 1;
    const lastFlush = await readCounter(cache, flushKey);
    const canFlush = lastFlush === null || now - lastFlush >= FLUSH_MIN_INTERVAL_MS;

    if (nextPending < flushEvery || !canFlush) {
      await writeCounter(cache, pendingKey, nextPending, PENDING_TTL_SECONDS);
      return allowed;
    }

    // Mark the attempt before touching KV. If the read or the write fails, the
    // marker still throttles the next attempt to once per minute per data
    // center; without it every later request would retry the failed KV call
    // (and fail open), burning the KV quota and disabling the daily cap.
    await writeCounter(cache, flushKey, now, FLUSH_MARKER_TTL_SECONDS);

    // Merge the pending bucket into KV, keeping the write rate low.
    const merged = (await readKvTotal(kv, kvDayKey)) + nextPending;
    await kv.put(kvDayKey, String(merged), { expirationTtl: DAILY_KV_TTL_SECONDS });
    await writeCounter(cache, snapshotKey, merged, SNAPSHOT_TTL_SECONDS);
    await writeCounter(cache, pendingKey, 0, PENDING_TTL_SECONDS);

    if (merged > daily) {
      return {
        allowed: false,
        scope: 'daily',
        limit: daily,
        remaining: 0,
        retryAfterSeconds: secondsUntilNextUtcMidnight(now),
      };
    }

    return allowed;
  } catch {
    // Fail open: a limiter outage must not break the endpoint.
    return failOpen;
  }
}

/**
 * Builds the HTTP 429 response for a rejected decision.
 *
 * The body is a JSON-RPC error so MCP clients can surface it; CORS headers are
 * added by the caller.
 *
 * @param decision Rejection produced by {@link checkRateLimit}.
 * @returns A 429 response carrying `Retry-After` and `X-RateLimit-*` headers.
 */
export function rateLimitExceededResponse(decision: RateLimitDecision): Response {
  const retryAfterSeconds = Math.max(1, Math.ceil(decision.retryAfterSeconds));
  const body = {
    jsonrpc: '2.0',
    id: null,
    error: {
      code: RATE_LIMIT_ERROR_CODE,
      message: `Rate limit exceeded. Retry after ${retryAfterSeconds} seconds.`,
      data: {
        retryAfterSeconds,
        scope: decision.scope,
      },
    },
  };

  return new Response(JSON.stringify(body), {
    status: 429,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Retry-After': String(retryAfterSeconds),
      'X-RateLimit-Limit': String(decision.limit),
      'X-RateLimit-Remaining': String(Math.max(0, decision.remaining)),
      'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + retryAfterSeconds),
    },
  });
}
