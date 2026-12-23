import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getAllowedHostnames,
  getAllowedOriginHostnames,
  onRequestGet,
  onRequestHead,
  onRequestOptions,
  onRequestPost,
} from '../../../../functions/mcp/[[path]]';
import { createSumoMcpServer } from '../../../../functions/lib/mcp/server';
import { MCP_SERVER_CARD } from '../../../../functions/lib/mcp/server-card';

// jsdom provides DOMParser at runtime, but tsconfig.functions.json has no DOM lib.
interface ParsedElement {
  getAttribute(name: string): string | null;
  textContent: string | null;
  querySelector(selector: string): ParsedElement | null;
  querySelectorAll(selector: string): ParsedElementList;
}
interface ParsedElementList {
  readonly length: number;
  item(index: number): ParsedElement | null;
}
declare const DOMParser: new () => { parseFromString(html: string, type: string): ParsedElement };

const sampleRikishiIndex = {
  updatedAt: '2026-09-27',
  rikishi: [
    {
      id: 4227,
      name: '大の里',
      yomi: 'おおのさと',
      currentRank: '横綱',
      profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/4227/',
    },
    {
      id: 3842,
      name: '豊昇龍',
      yomi: 'ほうしょうりゅう',
      currentRank: '横綱',
      profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/3842/',
    },
  ],
};

const sampleProfile4227 = {
  id: 4227,
  name: '大の里',
  yomi: 'おおのさと',
  currentRank: '横綱',
  height: '192cm',
  weight: '182kg',
};

const sampleBanzuke = {
  bashoName: '九月場所',
  year: '令和八年',
  updatedAt: '2026-09-27',
  makuuchi: [
    {
      title: '横綱',
      east: [
        {
          id: 4227,
          name: '大の里',
          yomi: 'おおのさと',
          rank: '横綱',
          side: 'east',
          wins: 13,
          losses: 2,
          draws: 0,
          results: ['loss', 'win', 'win'],
          profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/4227/',
          memo: '',
        },
      ],
      west: [
        {
          id: 3842,
          name: '豊昇龍',
          yomi: 'ほうしょうりゅう',
          rank: '横綱',
          side: 'west',
          wins: 9,
          losses: 6,
          draws: 0,
          results: ['win', 'loss', 'win'],
          profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/3842/',
          memo: '',
        },
      ],
    },
  ],
  juryo: [
    {
      title: '十両',
      east: [
        {
          id: 5001,
          name: 'テスト東',
          yomi: 'てすとひがし',
          rank: '十両',
          side: 'east',
          wins: 8,
          losses: 7,
          draws: 0,
          results: ['win', 'win', 'loss'],
          profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/5001/',
          memo: '',
        },
      ],
      west: [],
    },
  ],
};

const sampleTorikumi = {
  bashoName: '九月場所',
  resultDays: [
    {
      pathDate: '20260927',
      status: 'completed',
      dayHead: '千秋楽',
      data: {
        makuuchi: {
          day: 15,
          dayName: '取組日 千秋楽',
          dayHead: '千秋楽',
          division: '幕内',
          matches: [
            {
              division: '幕内',
              boutNo: 1,
              eastName: '大の里',
              eastRank: '横綱',
              westName: '豊昇龍',
              westRank: '横綱',
              kimarite: '寄り切り',
              winner: 'east',
            },
          ],
        },
        juryo: {
          day: 15,
          dayName: '取組日 千秋楽',
          dayHead: '千秋楽',
          division: '十両',
          matches: [],
        },
      },
    },
  ],
  scheduleDays: [],
};

/** Copy of a banzuke entry without the day-by-day `results` array. */
function withoutResults(entry: object): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...entry };
  delete copy.results;
  return copy;
}

function createMockAssetFetch() {
  return vi.fn().mockImplementation(async (url: URL | RequestInfo) => {
    const pathname = typeof url === 'string' ? new URL(url).pathname : url instanceof URL ? url.pathname : new URL(url.url).pathname;
    if (pathname === '/api/v1/rikishi.json') {
      return new Response(JSON.stringify(sampleRikishiIndex), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (pathname === '/api/v1/rikishi/4227.json') {
      return new Response(JSON.stringify(sampleProfile4227), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (pathname === '/api/v1/banzuke.json') {
      return new Response(JSON.stringify(sampleBanzuke), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (pathname === '/api/v1/torikumi.json') {
      return new Response(JSON.stringify(sampleTorikumi), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('Not Found', { status: 404 });
  });
}

interface McpResponse {
  result?: {
    tools?: Array<{
      name: string;
      title?: string;
      description: string;
      inputSchema?: { properties?: Record<string, unknown> };
      annotations?: { readOnlyHint?: boolean; openWorldHint?: boolean; destructiveHint?: boolean };
    }>;
    content?: Array<{ type: string; text: string }>;
    isError?: boolean;
    instructions?: string;
  };
  error?: unknown;
}

/** Environment passed to the /mcp handler in tests. */
interface McpTestEnv {
  ASSETS?: { fetch: typeof fetch };
  MCP_RATE_LIMIT_PER_MINUTE?: string;
}

/** Sends one JSON-RPC request to the stateless /mcp handler and returns the raw response. */
async function postMcpRequest(
  method: string,
  params: Record<string, unknown> = {},
  env: McpTestEnv = { ASSETS: { fetch: createMockAssetFetch() } },
): Promise<Response> {
  const request = new Request('https://osada.us/mcp', {
    method: 'POST',
    headers: {
      Host: 'osada.us',
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 'test-call',
      method,
      params,
    }),
  });

  return onRequestPost({ request, env });
}

/** Sends one JSON-RPC request to the stateless /mcp handler and returns the parsed response. */
async function callMcpTool(method: string, params: Record<string, unknown> = {}): Promise<McpResponse> {
  const response = await postMcpRequest(method, params);
  expect(response.status).toBe(200);
  const text = await response.text();
  const dataLine = text.split('\n').find((line) => line.startsWith('data: '));
  expect(dataLine).toBeDefined();
  return JSON.parse(dataLine!.slice(6)) as McpResponse;
}

describe('MCP Server Card (SEP-2127)', () => {
  it('serves the Server Card at /mcp/server-card with SEP-2127 media type and CORS', async () => {
    const request = new Request('https://osada.us/mcp/server-card', {
      method: 'GET',
      headers: {
        Accept: 'application/mcp-server-card+json',
      },
    });

    const response = await onRequestGet({ request, params: { path: ['server-card'] } });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('application/mcp-server-card+json; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('ETag')).toBe(`"sc-${MCP_SERVER_CARD.version}"`);

    const card = await response.json() as typeof MCP_SERVER_CARD;
    expect(card.$schema).toBe('https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json');
    expect(card.name).toBe('us.osada/o-sumo');
    expect(card.remotes).toEqual([
      {
        type: 'streamable-http',
        url: 'https://osada.us/mcp',
      },
    ]);
  });
  it('supports ETag caching with 304 Not Modified', async () => {
    const etag = `"sc-${MCP_SERVER_CARD.version}"`;
    const request = new Request('https://osada.us/mcp/server-card', {
      method: 'GET',
      headers: {
        'If-None-Match': etag,
      },
    });

    const response = await onRequestGet({ request, params: { path: ['server-card'] } });
    expect(response.status).toBe(304);
    expect(response.headers.get('ETag')).toBe(etag);
  });

  it('responds with 204 to OPTIONS requests', async () => {
    const response = await onRequestOptions();
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
  });

  it('responds with 405 Method Not Allowed to GET /mcp per MCP spec when Accept is not text/html', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'GET',
      headers: { Host: 'osada.us' },
    });

    const response = await onRequestGet({ request, params: { path: [] } });
    expect(response.status).toBe(405);
    const body = await response.json() as { error?: { message?: string } };
    expect(body.error?.message).toMatch(/Method not allowed/i);
  });

  it('responds with 405 Method Not Allowed to GET /mcp when Accept is application/json', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'GET',
      headers: { Host: 'osada.us', Accept: 'application/json' },
    });

    const response = await onRequestGet({ request, params: { path: [] } });
    expect(response.status).toBe(405);
  });

  it('serves human-friendly HTML landing page to GET /mcp when Accept contains text/html', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'GET',
      headers: {
        Host: 'osada.us',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });

    const response = await onRequestGet({ request, params: { path: [] } });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('Content-Language')).toBe('ja');
    expect(response.headers.get('Vary')).toBe('Accept');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(response.headers.get('Strict-Transport-Security')).toContain('max-age=31536000');

    const html = await response.text();
    expect(html).toContain('<html lang="ja">');
    expect(html).toContain('<link rel="canonical" href="https://osada.us/mcp">');
    // 1. サーバー概要
    expect(html).toContain('o-sumo MCP サーバー');
    expect(html).toContain('大相撲');
    expect(html).toContain('読み取り専用');
    expect(html).toContain('認証不要');

    // 2. 接続 URL & コピー欄
    expect(html).toContain('https://osada.us/mcp');
    expect(html).toContain('copyEndpoint');
    expect(html).toContain('URLをコピー');

    // 3. 5 tools
    expect(html).toContain('search_rikishi');
    expect(html).toContain('get_rikishi_profile');
    expect(html).toContain('get_banzuke');
    expect(html).toContain('get_torikumi');
    expect(html).toContain('list_basho');

    // 4. 追加手順 (Claude, ChatGPT, Grok Build, Muse)
    expect(html).toContain('Claude');
    expect(html).toContain('ChatGPT');
    expect(html).toContain('Grok Build');
    expect(html).toContain('Muse');

    // 5. 関連リンク
    expect(html).toContain('https://osada.us/');
    expect(html).toContain('https://osada.us/terms/');
  });

  it('serves HEAD /mcp headers without a body', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'HEAD',
      headers: { Host: 'osada.us', Accept: 'text/html' },
    });

    const response = await onRequestHead({ request, params: { path: [] } });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('X-Frame-Options')).toBe('SAMEORIGIN');
    expect(await response.text()).toBe('');
  });

  it('can follow both language links without JS and keeps the MCP connection URL unchanged', async () => {
    const browserHeaders = { Accept: 'text/html' };
    const ja = await onRequestGet({ request: new Request('https://osada.us/mcp', { headers: browserHeaders }) });
    const jaHtml = await ja.text();
    expect(jaHtml).toContain('<a href="/mcp" lang="ja" hreflang="ja" aria-current="page">日本語</a>');
    const englishHref = jaHtml.match(/<a href="([^"]+)" lang="en" hreflang="en">English<\/a>/)?.[1];
    expect(englishHref).toBe('/mcp/en');

    const englishUrl = new URL(englishHref!, 'https://osada.us');
    const en = await onRequestGet({
      request: new Request(englishUrl, { headers: browserHeaders }),
      params: { path: ['en'] },
    });
    expect(en.status).toBe(200);
    expect(en.headers.get('Content-Language')).toBe('en');
    const enHtml = await en.text();
    expect(enHtml).toContain('<html lang="en">');
    expect(enHtml).toContain('<link rel="canonical" href="https://osada.us/mcp/en">');
    expect(enHtml).toContain('<link rel="alternate" hreflang="ja" href="https://osada.us/mcp">');
    expect(enHtml).toContain('<a href="/mcp/en" lang="en" hreflang="en" aria-current="page">English</a>');
    expect(enHtml).toContain('About the server</h2>');
    expect(enHtml).toContain('Available tools (5)</h2>');
    expect(enHtml).toContain('Set up your client</h2>');
    expect(enHtml).toContain('Copy URL');
    expect(enHtml).toContain('data-copied-label="Copied \u2713"');
    expect(enHtml).toContain('https://osada.us/agents/en');
    for (const html of [jaHtml, enHtml]) {
      expect(html).toContain('value="https://osada.us/mcp"');
      expect(html.match(/class="tool-name"/g)).toHaveLength(5);
    }

    const japaneseHref = enHtml.match(/<a href="([^"]+)" lang="ja" hreflang="ja">日本語<\/a>/)?.[1];
    expect(japaneseHref).toBe('/mcp');
    const back = await onRequestGet({
      request: new Request(new URL(japaneseHref!, englishUrl), { headers: browserHeaders }),
    });
    expect(back.headers.get('Content-Language')).toBe('ja');
    expect(await back.text()).toContain('サーバー概要</h2>');
  });

  it('does not serve an HTML guide to non-browser clients or unknown language paths', async () => {
    for (const [path, accept] of [['/mcp/en', 'application/json'], ['/mcp/fr', 'text/html']]) {
      const response = await onRequestGet({
        request: new Request('https://osada.us' + path, { headers: { Accept: accept } }),
      });
      expect(response.status).toBe(405);
      expect(response.headers.get('Content-Type')).not.toContain('text/html');
      expect(response.headers.get('Content-Language')).toBeNull();
    }
  });

  it('renders the one-click install controls in both languages', async () => {
    const expectedHrefs = [
      'https://cursor.com/install-mcp?name=o-sumo&config=eyJ1cmwiOiJodHRwczovL29zYWRhLnVzL21jcCJ9',
      'https://vscode.dev/redirect?url=vscode%3Amcp/install%3F%257B%2522name%2522%253A%2522o-sumo%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A//osada.us/mcp%2522%257D',
      'https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=o-sumo&connectorUrl=https%3A//osada.us/mcp',
    ];
    const expectedCommand = 'claude mcp add --transport http o-sumo https://osada.us/mcp';
    const cases = [
      {
        path: '/mcp',
        params: [] as string[],
        heading: 'ワンクリック追加',
        description: '対応クライアントに o-sumo MCP サーバーを追加します。',
        groupLabel: 'インストール方法',
        copied: 'コピー完了 ✓',
        copyLabel: 'Claude Code コマンドをコピー',
      },
      {
        path: '/mcp/en',
        params: ['en'],
        heading: 'One-click install',
        description: 'Add the o-sumo MCP server to a supported client.',
        groupLabel: 'Install options',
        copied: 'Copied ✓',
        copyLabel: 'Copy Claude Code command',
      },
    ];

    for (const testCase of cases) {
      const response = await onRequestGet({
        request: new Request('https://osada.us' + testCase.path, { headers: { Accept: 'text/html' } }),
        params: { path: testCase.params },
      });
      expect(response.status).toBe(200);
      const html = await response.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');

      const grid = doc.querySelector('.install-grid');
      expect(grid).not.toBeNull();
      expect(grid?.getAttribute('role')).toBe('group');
      expect(grid?.getAttribute('aria-label')).toBe(testCase.groupLabel);

      const controls = grid?.querySelectorAll(':scope > *');
      const links = grid?.querySelectorAll(':scope > a');
      const buttons = grid?.querySelectorAll(':scope > button');
      expect(links?.length).toBe(3);
      expect(buttons?.length).toBe(1);
      expect(controls?.length).toBe(4);

      for (let index = 0; index < expectedHrefs.length; index += 1) {
        const link = links?.item(index);
        expect(link?.getAttribute('href')).toBe(expectedHrefs[index]);
        expect(link?.getAttribute('target')).toBe('_blank');
        expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
      }

      const button = doc.querySelector('#claude-code-copy-btn');
      expect(button).not.toBeNull();
      expect(button?.getAttribute('type')).toBe('button');
      expect(button?.getAttribute('data-copy-text')).toBe(expectedCommand);
      expect(button?.getAttribute('data-copied-label')).toBe(testCase.copied);
      expect(button?.textContent?.trim()).toBe(testCase.copyLabel);

      expect(html).toContain('>' + testCase.heading + '</h2>');
      expect(html).toContain(testCase.description);

      // 既存の手動設定（JSON と osumo コマンド）は残す
      expect(html).toContain('claude_desktop_config.json');
      expect(html).toContain('mcpServers');
      expect(html).toContain('claude mcp add --transport http osumo https://osada.us/mcp');
    }
  });
});

describe('Host & Origin validation', () => {
  it('allows standard hosts and pages.dev preview domains', () => {
    const req1 = new Request('https://osada.us/mcp');
    expect(getAllowedHostnames(req1)).toContain('osada.us');

    const req2 = new Request('https://preview-123.o-sumo.pages.dev/mcp');
    expect(getAllowedHostnames(req2)).toContain('preview-123.o-sumo.pages.dev');
  });

  it('keeps the Host allowlist unchanged (MCP clients are not hosts)', () => {
    expect(getAllowedHostnames(new Request('https://osada.us/mcp'))).not.toContain('claude.ai');
    expect(getAllowedHostnames(new Request('https://osada.us/mcp'))).not.toContain('chatgpt.com');
  });

  it('allows MCP client origins in the Origin allowlist', () => {
    const origins = getAllowedOriginHostnames(new Request('https://osada.us/mcp'));
    for (const hostname of [
      'osada.us',
      'www.osada.us',
      'localhost',
      '127.0.0.1',
      '[::1]',
      'claude.ai',
      'www.claude.ai',
      'claude.com',
      'www.claude.com',
      'chatgpt.com',
      'www.chatgpt.com',
      'chat.openai.com',
    ]) {
      expect(origins).toContain(hostname);
    }

    const preview = new Request('https://preview-123.o-sumo.pages.dev/mcp');
    expect(getAllowedOriginHostnames(preview)).toContain('preview-123.o-sumo.pages.dev');
  });

  it('rejects POST with forbidden Host header with 403', async () => {
    const request = new Request('https://evil.com/mcp', {
      method: 'POST',
      headers: {
        Host: 'evil.com',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });

    const response = await onRequestPost({ request });
    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('rejects POST with forbidden Origin header with 403', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'POST',
      headers: {
        Host: 'osada.us',
        Origin: 'https://evil.com',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });

    const response = await onRequestPost({ request });
    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('rejects POST from an unlisted Origin with 403 and CORS headers', async () => {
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

    const response = await onRequestPost({
      request,
      env: { ASSETS: { fetch: createMockAssetFetch() } },
    });
    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('rejects POST with a null Origin with 403', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'POST',
      headers: {
        Host: 'osada.us',
        Origin: 'null',
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });

    const response = await onRequestPost({
      request,
      env: { ASSETS: { fetch: createMockAssetFetch() } },
    });
    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('allows POST from the claude.ai Origin', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'POST',
      headers: {
        Host: 'osada.us',
        Origin: 'https://claude.ai',
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });

    const response = await onRequestPost({
      request,
      env: { ASSETS: { fetch: createMockAssetFetch() } },
    });
    expect(response.status).toBe(200);
  });

  it('allows POST from the chatgpt.com Origin', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'POST',
      headers: {
        Host: 'osada.us',
        Origin: 'https://chatgpt.com',
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });

    const response = await onRequestPost({
      request,
      env: { ASSETS: { fetch: createMockAssetFetch() } },
    });
    expect(response.status).toBe(200);
  });

  it('allows POST without Origin header (CLI, agent runners, curl)', async () => {
    const request = new Request('https://osada.us/mcp', {
      method: 'POST',
      headers: {
        Host: 'osada.us',
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });

    const mockFetch = createMockAssetFetch();
    const response = await onRequestPost({
      request,
      env: { ASSETS: { fetch: mockFetch } },
    });
    expect(response.status).toBe(200);
  });

  it('advertises MCP session, resumability and rate limit headers in preflight', async () => {
    const response = await onRequestOptions();
    const allowHeaders = response.headers.get('Access-Control-Allow-Headers') ?? '';
    expect(allowHeaders).toContain('Mcp-Session-Id');
    expect(allowHeaders).toContain('Last-Event-ID');
    expect(allowHeaders).toContain('Authorization');

    const exposeHeaders = response.headers.get('Access-Control-Expose-Headers') ?? '';
    expect(exposeHeaders).toContain('Mcp-Session-Id');
    expect(exposeHeaders).toContain('Last-Event-ID');
    expect(exposeHeaders).toContain('Retry-After');
    expect(exposeHeaders).toContain('X-RateLimit-Limit');
    expect(exposeHeaders).toContain('X-RateLimit-Remaining');
    expect(exposeHeaders).toContain('X-RateLimit-Reset');

    expect(response.headers.get('Access-Control-Max-Age')).toBe('86400');
  });
});

describe('MCP Tools execution', () => {
  const toolsContext = {
    request: new Request('https://osada.us/mcp'),
    env: { ASSETS: { fetch: createMockAssetFetch() } },
  };

  it('registers all 5 Grand Sumo tools', () => {
    const server = createSumoMcpServer(toolsContext);
    expect(server).toBeDefined();
  });

  it('returns the 5 sumo tools from tools/list', async () => {
    const res = await callMcpTool('tools/list');
    expect(res.result).toBeDefined();
    const toolNames = res.result?.tools?.map((t) => t.name);
    expect(toolNames).toContain('search_rikishi');
    expect(toolNames).toContain('get_rikishi_profile');
    expect(toolNames).toContain('get_banzuke');
    expect(toolNames).toContain('get_torikumi');
    expect(toolNames).toContain('list_basho');
    expect(res.result?.tools).toEqual(expect.arrayContaining([
      expect.objectContaining({
        name: 'search_rikishi',
        title: 'Search rikishi（力士検索）',
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      }),
      expect.objectContaining({
        name: 'get_rikishi_profile',
        title: 'Get rikishi profile（力士プロフィール）',
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      }),
      expect.objectContaining({
        name: 'get_banzuke',
        title: 'Get banzuke（番付）',
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      }),
      expect.objectContaining({
        name: 'get_torikumi',
        title: 'Get torikumi（取組）',
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      }),
      expect.objectContaining({
        name: 'list_basho',
        title: 'List basho（場所一覧）',
        annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
      }),
    ]));
  });

  it('executes search_rikishi and returns matching rikishi', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'search_rikishi',
      arguments: { query: '大の里' },
    });
    expect(res.result?.content?.[0]?.text).toBeDefined();
    const data = JSON.parse(res.result!.content![0].text) as { count: number; matches: Array<{ name: string; id: number }> };
    expect(data.count).toBe(1);
    expect(data.matches[0].name).toBe('大の里');
    expect(data.matches[0].id).toBe(4227);
  });

  it('executes get_rikishi_profile by ID', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'get_rikishi_profile',
      arguments: { id: 4227 },
    });
    expect(res.result?.content?.[0]?.text).toBeDefined();
    const profile = JSON.parse(res.result!.content![0].text) as { id: number; name: string };
    expect(profile.id).toBe(4227);
    expect(profile.name).toBe('大の里');
  });

  it('executes get_banzuke for current basho', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'get_banzuke',
      arguments: {},
    });
    expect(res.result?.content?.[0]?.text).toBeDefined();
    const banzuke = JSON.parse(res.result!.content![0].text) as { bashoName: string };
    expect(banzuke.bashoName).toBe('九月場所');
  });

  it('executes get_torikumi by pathDate', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'get_torikumi',
      arguments: { pathDate: '20260927', mode: 'result' },
    });
    expect(res.result?.content?.[0]?.text).toBeDefined();
    const torikumi = JSON.parse(res.result!.content![0].text) as { pathDate: string; dayHead: string };
    expect(torikumi.pathDate).toBe('20260927');
    expect(torikumi.dayHead).toBe('千秋楽');
  });

  it('executes list_basho returning current and archive basho', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'list_basho',
      arguments: {},
    });
    expect(res.result?.content?.[0]?.text).toBeDefined();
    const basho = JSON.parse(res.result!.content![0].text) as { current: { id: string }; archive: Array<{ id: string }> };
    expect(basho.current.id).toBe('202701');
    expect(basho.archive.length).toBeGreaterThan(0);
  });

  it('marks a rikishi ID that does not exist as a tool error', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'get_rikishi_profile',
      arguments: { id: 999999 },
    });
    expect(res.result?.isError).toBe(true);
    const data = JSON.parse(res.result!.content![0].text) as { error?: string };
    expect(data.error).toContain('999999');
  });

  it('marks an unsupported monthKey as a tool error', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'get_banzuke',
      arguments: { monthKey: '199901' },
    });
    expect(res.result?.isError).toBe(true);
    const data = JSON.parse(res.result!.content![0].text) as { error?: string };
    expect(data.error).toContain('Unsupported monthKey');
  });

  it('marks a date without data as a tool error', async () => {
    const res = await callMcpTool('tools/call', {
      name: 'get_torikumi',
      arguments: { pathDate: '20261231', mode: 'result' },
    });
    expect(res.result?.isError).toBe(true);
    const data = JSON.parse(res.result!.content![0].text) as { error?: string };
    expect(data.error).toContain('20261231');
  });

  it('does not mark successful tool calls as errors', async () => {
    const calls: Array<[string, Record<string, unknown>]> = [
      ['search_rikishi', { query: '大の里' }],
      ['get_rikishi_profile', { id: 4227 }],
      ['get_banzuke', {}],
      ['get_torikumi', { pathDate: '20260927' }],
      ['list_basho', {}],
    ];

    for (const [name, args] of calls) {
      const res = await callMcpTool('tools/call', { name, arguments: args });
      expect(res.result?.isError, `${name} should not be an error`).toBeUndefined();
    }
  });
});

describe('MCP initialize', () => {
  it('returns instructions that explain the tool order and the key formats', async () => {
    const res = await callMcpTool('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'vitest', version: '0.0.0' },
    });

    const instructions = res.result?.instructions;
    expect(typeof instructions).toBe('string');
    expect((instructions ?? '').length).toBeGreaterThan(0);
    expect((instructions ?? '').length).toBeLessThanOrEqual(1500);
    expect(instructions).toContain('search_rikishi');
    expect(instructions).toContain('YYYYMMDD');
  });
});

describe('Response size controls', () => {
  async function callToolText(name: string, args: Record<string, unknown>): Promise<string> {
    const res = await callMcpTool('tools/call', { name, arguments: args });
    expect(res.result?.content?.[0]?.text).toBeDefined();
    return res.result!.content![0].text;
  }

  it('serializes tool results as compact JSON', async () => {
    for (const [name, args] of [
      ['get_banzuke', {}],
      ['get_torikumi', { pathDate: '20260927' }],
    ] as Array<[string, Record<string, unknown>]>) {
      const text = await callToolText(name, args);
      expect(text, `${name} should not be pretty-printed`).not.toContain('\n');
      expect(() => JSON.parse(text)).not.toThrow();
    }
  });

  it('returns the full banzuke document by default', async () => {
    const banzuke = JSON.parse(await callToolText('get_banzuke', {}));
    expect(banzuke).toEqual(sampleBanzuke);
  });

  it('returns the full banzuke document for division: all and includeResults: true', async () => {
    const banzuke = JSON.parse(await callToolText('get_banzuke', { division: 'all', includeResults: true }));
    expect(banzuke).toEqual(sampleBanzuke);
  });

  it('narrows get_banzuke to makuuchi', async () => {
    const banzuke = JSON.parse(await callToolText('get_banzuke', { division: 'makuuchi' }));
    expect(banzuke.bashoName).toBe('九月場所');
    expect(banzuke.makuuchi).toEqual(sampleBanzuke.makuuchi);
    expect(banzuke).not.toHaveProperty('juryo');
  });

  it('narrows get_banzuke to juryo', async () => {
    const banzuke = JSON.parse(await callToolText('get_banzuke', { division: 'juryo' }));
    expect(banzuke.bashoName).toBe('九月場所');
    expect(banzuke.juryo).toEqual(sampleBanzuke.juryo);
    expect(banzuke).not.toHaveProperty('makuuchi');
  });

  it('omits the day-by-day results when includeResults is false', async () => {
    const banzuke = JSON.parse(await callToolText('get_banzuke', { includeResults: false }));
    expect(banzuke.makuuchi[0].east[0]).toEqual(withoutResults(sampleBanzuke.makuuchi[0].east[0]));
    expect(banzuke.makuuchi[0].west[0]).toEqual(withoutResults(sampleBanzuke.makuuchi[0].west[0]));
    expect(banzuke.juryo[0].east[0]).toEqual(withoutResults(sampleBanzuke.juryo[0].east[0]));
    expect(JSON.stringify(banzuke)).not.toContain('"results"');
  });

  it('combines division and includeResults', async () => {
    const banzuke = JSON.parse(await callToolText('get_banzuke', { division: 'juryo', includeResults: false }));
    expect(banzuke).not.toHaveProperty('makuuchi');
    expect(banzuke.juryo[0].east[0]).toEqual(withoutResults(sampleBanzuke.juryo[0].east[0]));
    expect(JSON.stringify(banzuke)).not.toContain('"results"');
  });

  it('returns both divisions for get_torikumi by default', async () => {
    const day = JSON.parse(await callToolText('get_torikumi', { pathDate: '20260927' }));
    expect(day.data.makuuchi).toEqual(sampleTorikumi.resultDays[0].data.makuuchi);
    expect(day.data.juryo).toEqual(sampleTorikumi.resultDays[0].data.juryo);
  });

  it('narrows get_torikumi to makuuchi', async () => {
    const day = JSON.parse(await callToolText('get_torikumi', { pathDate: '20260927', division: 'makuuchi' }));
    expect(day.pathDate).toBe('20260927');
    expect(day.dayHead).toBe('千秋楽');
    expect(day.data.makuuchi).toEqual(sampleTorikumi.resultDays[0].data.makuuchi);
    expect(day.data).not.toHaveProperty('juryo');
  });

  it('narrows get_torikumi to juryo', async () => {
    const day = JSON.parse(await callToolText('get_torikumi', { pathDate: '20260927', division: 'juryo' }));
    expect(day.pathDate).toBe('20260927');
    expect(day.data.juryo).toEqual(sampleTorikumi.resultDays[0].data.juryo);
    expect(day.data).not.toHaveProperty('makuuchi');
  });

  it('exposes division and includeResults in the tool schemas and description', async () => {
    const res = await callMcpTool('tools/list');
    const banzuke = res.result?.tools?.find((t) => t.name === 'get_banzuke');
    const torikumi = res.result?.tools?.find((t) => t.name === 'get_torikumi');

    expect(banzuke?.inputSchema?.properties).toHaveProperty('division');
    expect(banzuke?.inputSchema?.properties).toHaveProperty('includeResults');
    expect(torikumi?.inputSchema?.properties).toHaveProperty('division');
    expect(banzuke?.description).toContain('includeResults');
  });
});

describe('Rate limiting', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns 429 with a JSON-RPC error and CORS headers once the per-IP limit is exceeded', async () => {
    // Minimal Cache API stand-in: the limiter keeps its per-IP window there.
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        async match(key: string): Promise<Response | undefined> {
          const cached = store.get(key);
          return cached ? cached.clone() : undefined;
        },
        async put(key: string, res: Response): Promise<void> {
          store.set(key, res.clone());
        },
      },
    });

    const env: McpTestEnv = {
      ASSETS: { fetch: createMockAssetFetch() },
      MCP_RATE_LIMIT_PER_MINUTE: '1',
    };

    const first = await postMcpRequest('tools/list', {}, env);
    expect(first.status).toBe(200);

    const second = await postMcpRequest('tools/list', {}, env);
    expect(second.status).toBe(429);
    expect(second.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(second.headers.get('Retry-After')).not.toBeNull();
    expect(second.headers.get('X-RateLimit-Limit')).toBe('1');

    const body = await second.json() as {
      jsonrpc?: string;
      id?: null;
      error?: { code?: number; data?: { scope?: string } };
    };
    expect(body.jsonrpc).toBe('2.0');
    expect(body.id).toBeNull();
    expect(body.error?.code).toBe(-32029);
    expect(body.error?.data?.scope).toBe('ip');
  });
});
