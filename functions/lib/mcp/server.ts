import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { MCP_SERVER_DESCRIPTION, MCP_SERVER_INSTRUCTIONS, MCP_SERVER_TITLE, MCP_SERVER_VERSION } from './server-card';
import {
  searchRikishi,
  getRikishiProfile,
  searchOfficials,
  getOfficialProfile,
  getBanzuke,
  getTorikumi,
  listBasho,
} from './tools';

export interface SumoServerContext {
  env?: { ASSETS?: { fetch: typeof fetch } };
  request: Request;
}

export function createDataFetcher(ctx: SumoServerContext): (path: string) => Promise<unknown | null> {
  return async (path: string): Promise<unknown | null> => {
    const url = new URL(path, ctx.request.url);
    try {
      const res = ctx.env?.ASSETS?.fetch
        ? await ctx.env.ASSETS.fetch(url)
        : await fetch(url);
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  };
}

const READ_ONLY_TOOL_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: true,
} as const;

const TOOL_TITLES = {
  search_rikishi: 'Search rikishi（力士検索）',
  get_rikishi_profile: 'Get rikishi profile（力士プロフィール）',
  search_officials: 'Search officials（行司・呼出検索）',
  get_official_profile: 'Get official profile（行司・呼出プロフィール）',
  get_banzuke: 'Get banzuke（番付）',
  get_torikumi: 'Get torikumi（取組）',
  list_basho: 'List basho（場所一覧）',
} as const;

function readOnlyToolAnnotations(title: string) {
  return {
    title,
    ...READ_ONLY_TOOL_ANNOTATIONS,
  } as const;
}

/** Whether a tool payload reports a failure through a string `error` property. */
function hasErrorProperty(result: unknown): boolean {
  if (typeof result !== 'object' || result === null) return false;
  return typeof (result as Record<string, unknown>).error === 'string';
}

/**
 * Wraps a tool payload as an MCP text content result.
 *
 * The payload is serialized as compact JSON (no indentation) to keep responses
 * small. Payloads carrying a string `error` property are flagged with
 * `isError: true` so clients can tell "no data for this input" apart from a
 * successful call.
 */
export function toToolResult(result: unknown): CallToolResult {
  const content = [{ type: 'text' as const, text: JSON.stringify(result) }];
  return hasErrorProperty(result) ? { content, isError: true } : { content };
}

export function createSumoMcpServer(ctx: SumoServerContext): McpServer {
  const server = new McpServer(
    {
      name: 'us.osada/o-sumo',
      version: MCP_SERVER_VERSION,
      title: MCP_SERVER_TITLE,
      description: MCP_SERVER_DESCRIPTION,
    },
    { instructions: MCP_SERVER_INSTRUCTIONS },
  );

  const fetcher = createDataFetcher(ctx);

  server.registerTool(
    'search_rikishi',
    {
      title: TOOL_TITLES.search_rikishi,
      annotations: readOnlyToolAnnotations(TOOL_TITLES.search_rikishi),
      description: 'Search Grand Sumo rikishi by 四股名 (shikona) or 読み (yomi). Returns up to 20 matching rikishi with their ID, name, reading, current rank, and profile URLs.',
      inputSchema: z.object({
        query: z.string().min(1).describe('Search query for rikishi name or reading (e.g. "大の里", "おおのさと")'),
      }),
    },
    async ({ query }) => {
      const result = await searchRikishi(query, fetcher);
      return toToolResult(result);
    },
  );

  server.registerTool(
    'get_rikishi_profile',
    {
      title: TOOL_TITLES.get_rikishi_profile,
      annotations: readOnlyToolAnnotations(TOOL_TITLES.get_rikishi_profile),
      description: 'Get detailed profile and career record for a specific rikishi by numeric ID.',
      inputSchema: z.object({
        id: z.number().int().positive().describe('Official rikishi ID (e.g. 4227)'),
      }),
    },
    async ({ id }) => {
      const result = await getRikishiProfile(id, fetcher);
      return toToolResult(result);
    },
  );

  server.registerTool(
    'search_officials',
    {
      title: TOOL_TITLES.search_officials,
      annotations: readOnlyToolAnnotations(TOOL_TITLES.search_officials),
      description: 'Search Grand Sumo gyoji (行司 / referees) and yobidashi (呼出 / callers) by name, reading, real name, rank, affiliation, or recorded nameHistory. Normalization ignores spaces, width differences, and hiragana/katakana differences. Omit query to return the full list for the selected kind. Responses include total, count, and truncated; when one kind fails to load, partial, failedKinds, and error are returned.',
      inputSchema: z.object({
        query: z.string().optional().describe('Search query for name, reading, real name, rank, affiliation, or recorded former name (e.g. "市造", "いちぞう", "木村城之介", "木村悟志"). Omit to list all officials.'),
        kind: z.enum(['gyoji', 'yobidashi', 'all']).optional().default('all').describe('Which official kind to return: "gyoji", "yobidashi", or "all". Defaults to "all".'),
      }),
    },
    async ({ query, kind }) => {
      const result = await searchOfficials(query, kind, fetcher);
      return toToolResult(result);
    },
  );

  server.registerTool(
    'get_official_profile',
    {
      title: TOOL_TITLES.get_official_profile,
      annotations: readOnlyToolAnnotations(TOOL_TITLES.get_official_profile),
      description: 'Get detailed profile for a specific gyoji (行司) or yobidashi (呼出) by kind and numeric ID, including birth date, birthplace, adoption date, and nameHistory when available.',
      inputSchema: z.object({
        kind: z.enum(['gyoji', 'yobidashi']).describe('Official kind: "gyoji" or "yobidashi".'),
        id: z.number().int().positive().describe('Official numeric ID returned by search_officials (e.g. 1987 for gyoji, 1949 for yobidashi).'),
      }),
    },
    async ({ kind, id }) => {
      const result = await getOfficialProfile(kind, id, fetcher);
      return toToolResult(result);
    },
  );

  server.registerTool(
    'get_banzuke',
    {
      title: TOOL_TITLES.get_banzuke,
      annotations: readOnlyToolAnnotations(TOOL_TITLES.get_banzuke),
      description: 'Get official Grand Sumo banzuke (rankings for makuuchi and juryo divisions). Optionally specify monthKey (YYYYMM, e.g. "202609") for historical basho, or omit for the latest basho. Use division to return a single division, and includeResults: false when you only need the rankings list (the day-by-day results of every rikishi are then omitted).',
      inputSchema: z.object({
        monthKey: z.string().regex(/^\d{6}$/).optional().describe('Basho month key in YYYYMM format (e.g. "202609"). Defaults to current basho.'),
        division: z.enum(['makuuchi', 'juryo', 'all']).optional().default('all').describe('Which division to return: "makuuchi", "juryo" or "all". Defaults to "all".'),
        includeResults: z.boolean().optional().default(true).describe('Whether to include the day-by-day results array of every rikishi. Set false when you only need the rankings list. Defaults to true.'),
      }),
    },
    async ({ monthKey, division, includeResults }) => {
      const result = await getBanzuke(monthKey, fetcher, { division, includeResults });
      return toToolResult(result);
    },
  );

  server.registerTool(
    'get_torikumi',
    {
      title: TOOL_TITLES.get_torikumi,
      annotations: readOnlyToolAnnotations(TOOL_TITLES.get_torikumi),
      description: 'Get torikumi match results or schedule for a specific day (pathDate in YYYYMMDD format). Use division to return a single division. eastName/westName are kana shikona; match the profile URL ID against get_banzuke for kanji names. eastRank/westRank use the 前頭十六枚目 format.',
      inputSchema: z.object({
        pathDate: z.string().regex(/^\d{8}$/).describe('Date key in YYYYMMDD format (e.g. "20260927")'),
        mode: z.enum(['result', 'schedule']).optional().default('result').describe('Whether to fetch "result" (completed bouts) or "schedule" (scheduled bouts). Defaults to "result".'),
        division: z.enum(['makuuchi', 'juryo', 'all']).optional().default('all').describe('Which division to return: "makuuchi", "juryo" or "all". Defaults to "all".'),
      }),
    },
    async ({ pathDate, mode, division }) => {
      const result = await getTorikumi(pathDate, mode, fetcher, { division });
      return toToolResult(result);
    },
  );

  server.registerTool(
    'list_basho',
    {
      title: TOOL_TITLES.list_basho,
      annotations: readOnlyToolAnnotations(TOOL_TITLES.list_basho),
      description: 'List current and archived Grand Sumo basho available in o-sumo, along with their page URLs and API endpoints.',
      inputSchema: z.object({}),
    },
    async () => {
      const result = listBasho();
      return toToolResult(result);
    },
  );

  return server;
}
