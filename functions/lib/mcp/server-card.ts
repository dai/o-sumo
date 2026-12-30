export interface McpServerCardRemote {
  type: 'streamable-http' | 'sse';
  url: string;
  headers?: Array<{
    name: string;
    description?: string;
    isRequired?: boolean;
    isSecret?: boolean;
  }>;
  supportedProtocolVersions?: string[];
}

export interface McpServerCard {
  $schema: string;
  name: string;
  version: string;
  title?: string;
  description: string;
  websiteUrl?: string;
  repository?: {
    source: string;
    url: string;
  };
  remotes?: McpServerCardRemote[];
  _meta?: Record<string, unknown>;
}

export const MCP_SERVER_VERSION = '1.1.0';
export const MCP_SERVER_TITLE = '縦綱 Tatezuna — o-sumo';
export const MCP_SERVER_DESCRIPTION =
  'Grand Sumo banzuke, torikumi, rikishi and gyoji/yobidashi directories. Read-only, no auth.';

/**
 * Usage instructions returned by `initialize` (the MCP `instructions` field).
 * Kept under 1,500 characters so clients can always fit it into the context.
 */
export const MCP_SERVER_INSTRUCTIONS = `Read-only public archive of Grand Sumo (大相撲) data from osada.us. No authentication, no writes.

Call search_rikishi with a 四股名 (kanji) or 読み (hiragana) to resolve the numeric rikishi ID, then call get_rikishi_profile with that ID. Never guess an ID.

Call search_officials with a name, reading, real name, rank, affiliation, or recorded former name (and optional kind: "gyoji" | "yobidashi" | "all"; omit query to list all) to find gyoji (行司) and yobidashi (呼出), then call get_official_profile with kind and id. Do not guess unrecorded former names.

Basho keys are YYYYMM (e.g. 202609) and day keys are YYYYMMDD (e.g. 20260927); call list_basho to see which keys exist. get_banzuke returns the makuuchi and juryo rankings. get_torikumi returns one day of bouts; use mode: schedule for bouts that have not been fought yet. In get_torikumi, eastName/westName are kana shikona (resolve kanji via the profile URL ID and get_banzuke), and eastRank/westRank look like 前頭十六枚目 while get_banzuke ranks look like 前頭16.

This is a public snapshot, not live results, and it is not an official Japan Sumo Association service. Use only what the tools return; when a tool reports an error or an empty result, say so instead of filling the gap.

This endpoint is for structured sumo data, not general site search.`;

export const MCP_SERVER_CARD: McpServerCard = {
  $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
  name: 'us.osada/o-sumo',
  version: MCP_SERVER_VERSION,
  title: MCP_SERVER_TITLE,
  description: MCP_SERVER_DESCRIPTION,
  websiteUrl: 'https://osada.us/',
  repository: {
    source: 'github',
    url: 'https://github.com/dai/o-sumo',
  },
  remotes: [
    {
      type: 'streamable-http',
      url: 'https://osada.us/mcp',
    },
  ],
};
