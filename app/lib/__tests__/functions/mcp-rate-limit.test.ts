/**
 * /mcp レートリミッタ単体テスト (Phase 2-1)
 *
 * Cache API は Map ベースのフェイクを `deps.cache` に注入し、KV は
 * og-compare-endpoint.test.ts と同じ形のフェイクを使う。時刻は `deps.now` で固定する。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KVNamespace } from '@cloudflare/workers-types';
import {
  checkRateLimit,
  rateLimitExceededResponse,
  type RateLimitCache,
  type RateLimitEnv,
} from '../../../../functions/lib/mcp-rate-limit';
import {
  onRequestGet,
  onRequestOptions,
  onRequestPost,
} from '../../../../functions/mcp/[[path]]';

/** 2026-12-08T12:00:30Z (1分単位の枠の途中で Retry-After が 60 より小さい時刻) */
const FIXED_NOW = Date.UTC(2026, 11, 8, 12, 0, 30);
const DAY_KEY = 'mcp:day:20261208';
const IP_A = '203.0.113.1';
const IP_B = '203.0.113.2';

interface MockKv {
  get: ReturnType<typeof vi.fn>;
  put: ReturnType<typeof vi.fn>;
}

function createMockKv(initial: Record<string, string | null> = {}): MockKv {
  const store = new Map(Object.entries(initial));
  return {
    get: vi.fn(async (key: string) => (store.has(key) ? store.get(key)! : null)),
    put: vi.fn(async (key: string, value: string) => {
      store.set(key, value);
    }),
  };
}

interface FakeCache extends RateLimitCache {
  readonly store: Map<string, Response>;
}

/** Map ベースの Cache API フェイク。TTL は無視し、キー単位で Response を保持する。 */
function createFakeCache(): FakeCache {
  const store = new Map<string, Response>();
  return {
    store,
    async match(key: string): Promise<Response | undefined> {
      const cached = store.get(key);
      return cached ? cached.clone() : undefined;
    },
    async put(key: string, res: Response): Promise<void> {
      store.set(key, res.clone());
    },
  };
}

function createRequest(ip?: string): Request {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (ip) headers.set('CF-Connecting-IP', ip);
  return new Request('https://osada.us/mcp', { method: 'POST', headers });
}

function createEnv(overrides: Partial<RateLimitEnv> = {}): RateLimitEnv {
  return { MCP_RATE_LIMIT: createMockKv() as unknown as KVNamespace, ...overrides };
}

interface JsonRpcErrorBody {
  jsonrpc: string;
  id: null;
  error: {
    code: number;
    message: string;
    data: { retryAfterSeconds: number; scope: string };
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('/mcp rate limiter — フェイルオープン', () => {
  it('KV 未設定 + Cache API なしでは許可する', async () => {
    vi.stubGlobal('caches', undefined);

    const decision = await checkRateLimit(createRequest(IP_A), {});

    expect(decision.allowed).toBe(true);
    expect(decision.scope).toBe('none');
    expect(decision.retryAfterSeconds).toBe(0);
  });

  it('MCP_RATE_LIMIT_ENABLED=false で全バイパスする', async () => {
    const cache = createFakeCache();
    const env = createEnv({ MCP_RATE_LIMIT_ENABLED: 'false', MCP_RATE_LIMIT_PER_MINUTE: '1' });

    for (let i = 0; i < 5; i += 1) {
      const decision = await checkRateLimit(createRequest(IP_A), env, { now: () => FIXED_NOW, cache });
      expect(decision.allowed).toBe(true);
      expect(decision.scope).toBe('none');
    }
    expect(cache.store.size).toBe(0);
  });

  it('KV の読み取りが例外を投げても許可する', async () => {
    const kv = createMockKv();
    kv.get.mockRejectedValue(new Error('KV unavailable'));
    const env: RateLimitEnv = { MCP_RATE_LIMIT: kv as unknown as KVNamespace };

    const decision = await checkRateLimit(createRequest(IP_A), env, {
      now: () => FIXED_NOW,
      cache: createFakeCache(),
    });

    expect(decision.allowed).toBe(true);
  });

  it('KV の書き込みが例外を投げても許可する', async () => {
    const kv = createMockKv();
    kv.put.mockRejectedValue(new Error('KV unavailable'));
    const env: RateLimitEnv = { MCP_RATE_LIMIT: kv as unknown as KVNamespace };
    const deps = { now: () => FIXED_NOW, cache: createFakeCache() };

    for (let i = 0; i < 50; i += 1) {
      const decision = await checkRateLimit(createRequest(IP_A), env, deps);
      expect(decision.allowed, `request ${i + 1} should fail open`).toBe(true);
    }
    expect(kv.put).toHaveBeenCalled();
  });

  it('KV の書き込みが失敗し続けるとき、フラッシュの再試行は 60 秒に 1 回まで', async () => {
    const kv = createMockKv();
    kv.put.mockRejectedValue(new Error('KV unavailable'));
    const env: RateLimitEnv = { MCP_RATE_LIMIT: kv as unknown as KVNamespace };
    const deps = { now: () => FIXED_NOW, cache: createFakeCache() };

    for (let i = 0; i < 100; i += 1) {
      const decision = await checkRateLimit(createRequest(IP_A), env, deps);
      expect(decision.allowed, `request ${i + 1} should fail open`).toBe(true);
    }

    // 50 件目で 1 回だけフラッシュを試み、失敗後は 60 秒経過するまで再試行しない。
    expect(kv.put).toHaveBeenCalledTimes(1);
    expect(kv.get.mock.calls.filter(([key]) => key === DAY_KEY)).toHaveLength(2);
  });

  it('Cache API が例外を投げても許可する', async () => {
    const cache: RateLimitCache = {
      match: vi.fn(async () => {
        throw new Error('cache unavailable');
      }),
      put: vi.fn(async () => {
        throw new Error('cache unavailable');
      }),
    };

    const decision = await checkRateLimit(createRequest(IP_A), createEnv(), {
      now: () => FIXED_NOW,
      cache,
    });

    expect(decision.allowed).toBe(true);
  });
});

describe('/mcp rate limiter — IP 単位の1分ごとの上限', () => {
  it('同一 IP の 121 発目を 429 (JSON-RPC -32029) で返す', async () => {
    const env = createEnv();
    const deps = { now: () => FIXED_NOW, cache: createFakeCache() };

    for (let i = 1; i <= 120; i += 1) {
      const decision = await checkRateLimit(createRequest(IP_A), env, deps);
      expect(decision.allowed, `request ${i} should be allowed`).toBe(true);
      expect(decision.scope).toBe('none');
    }

    const decision = await checkRateLimit(createRequest(IP_A), env, deps);
    expect(decision.allowed).toBe(false);
    expect(decision.scope).toBe('ip');
    expect(decision.limit).toBe(120);
    expect(decision.remaining).toBe(0);

    const response = rateLimitExceededResponse(decision);
    expect(response.status).toBe(429);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-RateLimit-Limit')).toBe('120');
    expect(response.headers.get('X-RateLimit-Remaining')).toBe('0');
    expect(Number(response.headers.get('X-RateLimit-Reset'))).toBeGreaterThan(0);

    const retryAfter = Number(response.headers.get('Retry-After'));
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(60);

    const body = await response.json() as JsonRpcErrorBody;
    expect(body.jsonrpc).toBe('2.0');
    expect(body.id).toBeNull();
    expect(body.error.code).toBe(-32029);
    expect(body.error.message).toBe(`Rate limit exceeded. Retry after ${retryAfter} seconds.`);
    expect(body.error.data).toEqual({ retryAfterSeconds: retryAfter, scope: 'ip' });
  });

  it('deps.now を 60 秒進めるとカウントがリセットされる', async () => {
    let now = FIXED_NOW;
    const env = createEnv();
    const deps = { now: () => now, cache: createFakeCache() };

    const first = await checkRateLimit(createRequest(IP_A), env, deps);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(119);

    now = FIXED_NOW + 60_000;
    const afterWindow = await checkRateLimit(createRequest(IP_A), env, deps);
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(119);
  });

  it('異なる IP は独立してカウントされる', async () => {
    const env = createEnv();
    const deps = { now: () => FIXED_NOW, cache: createFakeCache() };

    for (let i = 1; i <= 121; i += 1) {
      await checkRateLimit(createRequest(IP_A), env, deps);
    }

    const exhausted = await checkRateLimit(createRequest(IP_A), env, deps);
    expect(exhausted.allowed).toBe(false);
    expect(exhausted.scope).toBe('ip');

    const other = await checkRateLimit(createRequest(IP_B), env, deps);
    expect(other.allowed).toBe(true);
    expect(other.remaining).toBe(119);
  });

  it('CF-Connecting-IP が無い場合は unknown として扱う', async () => {
    const env = createEnv();
    const deps = { now: () => FIXED_NOW, cache: createFakeCache() };

    const first = await checkRateLimit(createRequest(), env, deps);
    const second = await checkRateLimit(createRequest(), env, deps);

    expect(first.remaining).toBe(119);
    expect(second.remaining).toBe(118);
  });
});

describe('/mcp rate limiter — 日次上限 (KV)', () => {
  it('KV の日次値が上限に達していたら scope daily で 429 を返す', async () => {
    const kv = createMockKv({ [DAY_KEY]: '20000' });
    const env: RateLimitEnv = { MCP_RATE_LIMIT: kv as unknown as KVNamespace };

    const decision = await checkRateLimit(createRequest(IP_A), env, {
      now: () => FIXED_NOW,
      cache: createFakeCache(),
    });

    expect(decision.allowed).toBe(false);
    expect(decision.scope).toBe('daily');
    expect(decision.limit).toBe(20000);
    expect(decision.remaining).toBe(0);

    const expectedRetryAfter = Math.ceil((Date.UTC(2026, 11, 9) - FIXED_NOW) / 1000);
    expect(decision.retryAfterSeconds).toBe(expectedRetryAfter);

    const response = rateLimitExceededResponse(decision);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get('Retry-After'))).toBe(expectedRetryAfter);

    const body = await response.json() as JsonRpcErrorBody;
    expect(body.error.code).toBe(-32029);
    expect(body.error.data.scope).toBe('daily');
  });

  it('50 リクエストで kv.put は 1 回だけ呼ばれる', async () => {
    const kv = createMockKv();
    const env: RateLimitEnv = { MCP_RATE_LIMIT: kv as unknown as KVNamespace };
    const deps = { now: () => FIXED_NOW, cache: createFakeCache() };

    for (let i = 1; i <= 50; i += 1) {
      const decision = await checkRateLimit(createRequest(IP_A), env, deps);
      expect(decision.allowed, `request ${i} should be allowed`).toBe(true);
    }

    expect(kv.put).toHaveBeenCalledTimes(1);
    expect(kv.put).toHaveBeenCalledWith(DAY_KEY, '50', { expirationTtl: 172800 });
  });

  it('同じデータセンターからのフラッシュ間隔を 60 秒以上あける', async () => {
    const kv = createMockKv();
    const env: RateLimitEnv = { MCP_RATE_LIMIT: kv as unknown as KVNamespace };
    const deps = { now: () => FIXED_NOW, cache: createFakeCache() };

    for (let i = 1; i <= 120; i += 1) {
      await checkRateLimit(createRequest(IP_A), env, deps);
    }

    // 50 件目で 1 回フラッシュし、100 件目は 60 秒より小さいので保留のまま書き込まない。
    expect(kv.put).toHaveBeenCalledTimes(1);
  });
});

describe('/mcp rate limiter — 適用範囲', () => {
  it('Host / Origin 検証で 403 になる POST はカウントしない', async () => {
    const cache = createFakeCache();
    vi.stubGlobal('caches', { default: cache });

    const request = new Request('https://osada.us/mcp', {
      method: 'POST',
      headers: {
        Host: 'osada.us',
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });

    const response = await onRequestPost({ request });

    expect(response.status).toBe(403);
    expect(cache.store.size).toBe(0);
  });

  it('GET と OPTIONS はカウントしない', async () => {
    const cache = createFakeCache();
    vi.stubGlobal('caches', { default: cache });

    const getResponse = await onRequestGet({
      request: new Request('https://osada.us/mcp', {
        method: 'GET',
        headers: { Host: 'osada.us', Accept: 'application/json' },
      }),
      params: { path: [] },
    });
    expect(getResponse.status).toBe(405);

    const optionsResponse = await onRequestOptions();
    expect(optionsResponse.status).toBe(204);

    expect(cache.store.size).toBe(0);
  });
});
