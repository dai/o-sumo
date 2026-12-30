# API Changelog

## Unreleased

- Added `search_officials` and `get_official_profile` to the MCP server for gyoji and yobidashi, bringing it to seven tools. Updated the public `osumo-content` / `osumo-discovery` skills and client documentation to match
- Synchronized the API v1 specification with actual data: removed the nonexistent `source` field and documented nullable `today` / `tomorrow`, the Gregorian `dayHead` format, kana `eastName` / `westName` and how to resolve kanji names, the two `rank` formats, `shikonaHistory`, the `photoUrl` fallback URL, and the five archive months (no schema change)
- Fixed past-basho daily Markdown views that returned empty match lists
- Unknown month or day slugs (for example `/202612-torikumi/`) now return HTTP 404 instead of a 200 SPA shell
- `nameHistory` on gyoji and yobidashi profiles is an optional field included only when the official profile lists a name history row, and profile pages and SEO output now show it only with two or more entries (a single name is hidden). Yobidashi history appears on regeneration after the official site publishes it
- Consolidated AI Search into the website chat bubble, removing the header search and public semantic MCP discovery entry. Chat answers can show links to retrieved pages. The five read-only Tatezuna tools and public JSON APIs are unchanged.

[日本語版](./changelog.md)

## 2026-12-14

### Authenticated AI Search preview for AI chat (#803)

- Added a Cloudflare Pages Preview path using `AI_CHAT_SEARCH_MODE=cloudflare-binding` and the Workers AI binding `AI_CHAT_SEARCH` (`default/rebuilt`). Only the configured `AI_CHAT_PREVIEW_HOST` with `AI_CHAT_PREVIEW_ACCESS_TOKEN` and `AI_CHAT_PREVIEW_MINIMAX_KEY` can use it; anonymous requests return 401, other hosts 404, and incomplete configuration 503
- Preview search failures or empty results stop with 502; there is no fallback to the public URL and no MiniMax call without retrieved documents. Preview keys are never used on production or custom domains
- News feed now contains Japan Sumo Association announcements only; dmenu Sports sumo news is linked externally (2026-12-13)

## 2026-12-12

### AI chat retrieval and generation caps, privacy disclosures (#800)

- AI chat sends only the first 500 characters of the latest question to Cloudflare AI Search (hybrid retrieval, up to 5 results, each excerpt up to 2,400 characters). The generator receives up to 10 messages including the question and 12,000 characters in total (up to 4,000 per earlier message), `max_completion_tokens` is capped at 2,048, and `MiniMax-M4` uses `reasoning_effort: low`
- Updated the privacy policy to describe sending to AI Search and MiniMax, using IP addresses for rate limiting, and chat history handling (last updated December 12, 2026)

## 2026-12-11

### AI chat routed through a Pages Function (#799)

- The chat bubble now posts to the same-origin `/api/ai-chat/chat/completions`. The server retrieves excerpts from Cloudflare AI Search and generates replies with MiniMax (default `MiniMax-M4`)
- Requests are capped at 256 KiB and the latest question at 2,000 characters. Query rewrite is disabled. Each IP is limited to 20 requests/minute by default (`AI_CHAT_RATE_LIMIT_PER_MINUTE`; 0 disables it) and receives HTTP 429 when exceeded
- Configure with `MINIMAX_API_KEY`, `AI_CHAT_MODEL`, `AI_CHAT_UPSTREAM_URL`, `AI_CHAT_SEARCH_URL`, and `CF_AIG_TOKEN`

## 2026-12-09

### Mark MCP public data tools as open-world (#797)

- Unified the five read-only MCP tool annotations as `readOnlyHint: true`, `destructiveHint: false`, `openWorldHint: true`

## 2026-12-08

### MCP Server Directory Readiness And Rate Limiting

- Added `claude.ai` / `www.claude.ai` / `claude.com` / `www.claude.com` / `chatgpt.com` / `www.chatgpt.com` / `chat.openai.com` to the Origin allowlist (`osada.us` / `www.osada.us` / `localhost` / `127.0.0.1` / `[::1]` and `*.pages.dev` / `*.workers.dev` are unchanged). Host and Origin `403` responses now carry the CORS headers as well
- Tool execution errors (unknown ID, unsupported `monthKey`, date without data) are returned with `isError: true`, and `initialize` now returns `instructions`
- Tool output is serialized as compact JSON; `get_banzuke` accepts `division` / `includeResults` and `get_torikumi` accepts `division` (defaults unchanged)
- Narrowed the Server Card `remotes` to the single `https://osada.us/mcp` entry, unified `title` as `縦綱 Tatezuna — o-sumo` and `description` as "Grand Sumo (大相撲) banzuke, torikumi results, and rikishi profiles from osada.us. Read-only, no auth.", and raised the version to 1.0.2 (`package.json` / `mcp/server.json` / runtime / static card)
- Changed `urn:air:osada.us:mcp:ai-search` in `/.well-known/ai-catalog.json` to `url: https://ask.osada.us/mcp` / `type: application/json`
- Unified the site search and AI chat endpoints on `https://ask.osada.us/`, removed the UUID host from the CSP (Report-Only) `connect-src`, and set `retrieval_type: hybrid` plus `disable-analytics` for search and `chat-query-rewrite='{"enabled":false}'` for chat (chat moved to `/api/ai-chat/chat/completions` in #799)
- Site search now shows "検索を利用できません" when the snippet import fails, and the chat empty state points readers at site search for sources. The privacy policy and `/privacy/index.md` disclose the AI Search data flow (at the time, last updated December 8, 2026; updated December 12 by #800)
- Added a two-layer rate limiter to `POST /mcp` (120 requests/minute per IP in the Cache API, 20,000 requests/day in the `MCP_RATE_LIMIT` KV binding). Over the limit returns HTTP 429 with JSON-RPC `-32029`, `Retry-After` and `X-RateLimit-*`; KV and Cache failures fail open. The daily cap becomes active once the `MCP_RATE_LIMIT` KV binding is configured; without it only the per-IP limit applies

### AI Chat Bubble (#794)

- Added the AI chat bubble built on Cloudflare AI Search's `<chat-bubble-snippet>` (`app/components/AiSearchChatBubble.tsx`, with Japanese/English copy and a refreshed webfont subset)

## 2026-11-29

### AI Search Site Search Endpoint Switch (#774)

- Switched the site search modal to the endpoint of the rebuilt AI Search instance (`app/lib/ai-search.ts` and the `connect-src` entry in `public/_headers`)

## 2026-11-28

### AI Search Site Search Modal (#773)

- Added the site search modal built on `@cloudflare/ai-search-snippet`'s `<search-modal-snippet>` (`app/components/SiteSearch.tsx`, with Japanese/English copy)

## 2026-11-07

- Resumed cron for `daily-data-update.yml` (JST 13/15/17/19) and `realtime-torikumi-direct-update.yml` (every 3 minutes, JST 15:00-18:59) for the November basho (no API schema changes)

## 2026-10-21

### Personal Agent Protocol (Poppy) discovery document

- Published `/.well-known/poppy.json` (`protocol_version: "0.1"`, `organization: { name: "o-sumo", domain: "osada.us" }`, `web: {}`). The minimum declaration accepted by the Personal Agent Protocol discovery spec
- `auth` is intentionally omitted. o-sumo publishes no `agent` / `apis` / `feedback` / `web.browser_session_endpoint`, so spec §3.1 does not trigger the `auth` requirement
- A typed builder (`app/lib/poppy-discovery.ts`) anchors the static file as a single source of truth; posture is locked by three independent guards in `agent-metadata.test.ts`, `poppy-discovery.test.ts`, and `auth-md.test.ts`
- `_headers` declares `Cache-Control: public, max-age=300` and `Content-Type: application/json; charset=utf-8`. The homepage `Link:` header advertises `rel="poppy"` (kept in sync between the static file and the Functions middleware)
- Added the new discovery row to `auth.md`, `docs/agent-ready.md`, and `DEVELOPMENT.md` / `DEVELOPMENT_en.md`. No change to the `oauth-authorization-server` posture; no obligation to implement an OAuth authorization server

## 2026-10-20

### MCP Server Publication And Markdown Delivery Routing Fix

- Published a Streamable HTTP Model Context Protocol (MCP) server endpoint at `POST /mcp` via Pages Functions, exposing 5 read-only Grand Sumo structured data tools (`search_rikishi`, `get_rikishi_profile`, `get_banzuke`, `get_torikumi`, `list_basho`)
- Integrated with Cloudflare AI Search semantic MCP endpoint at `POST https://ask.osada.us/mcp`; registered both endpoints in the SEP-2127 Server Card (`/mcp/server-card`) and `/.well-known/ai-catalog.json`
- Implemented Host and Origin validation to protect against DNS rebinding and cross-origin browser abuse; non-browser agent clients connect credential-free
- Fixed `public/_redirects` dynamic rules (`/rikishi/:id` etc.) shadowing `/rikishi/index.md` into 404s; pinned Markdown views above dynamic rules and added regression invariant tests

## 2026-09-26

### Agent entry points

- Permit query-time grounding with `ai-input=yes`; retain `ai-train=no`
- Correct skill month keys, supported-month discovery and JST date resolution; verify build-time digests
- Generate monthly/daily Markdown from configured datasets, including publication status, mode-specific timestamps and bouts
- Keep historical banzuke tied to its own snapshot; never relabel HTML asset fallbacks as Markdown
- Document coverage and the absence of remote MCP/A2A task execution. No JSON API schema changes

## 2026-08-17

### Rikishi Comparison And Matchup API

- Rebuilt `/compare/` around exactly two current makuuchi/juryo selections with shikona, kana, romaji, and rank search, URL sync, keyboard operation, and seven comparison metrics
- Added `GET /api/v1/rikishi-matchups.json`, merging pre/post-rename shikona into official rikishi IDs and publishing ordered unique ID pairs with both career win totals from official basho/day profile history
- Replaces the matchup JSON only after all target profiles pass retrieval, ID resolution, and cross-profile consistency checks; partial fetches or parse inconsistencies preserve the last valid file
- At generation time, the official history gives Aonishiki (4230) vs Yoshinofuji (4279) as `1-5`; reversing comparison columns displays `5-1`
- Synced `/.well-known/api-catalog`, the Japanese/English API specifications and READMEs, and the refresh runbook with the new endpoint

### Directory Search IME Input Fix

- Introduced the shared `useDirectorySearchQuery` hook so in-progress IME composition is not pushed into the URL query for rikishi, gyoji/yobidashi, and banzuke directory searches
- Aligns the input field with the URL `q=` and auxiliary filters (rank, heya, shusshin) on Back / Forward navigation
- Kept existing URL filters intact across the four surfaces; verified with focused and full Vitest suites

### Compare Rikishi Career Record And Win Rate Fix

- Extended the rikishi profile generator to interpret both the legacy 通算成績 label and the current 生涯戦歴 label (e.g. `401勝235敗34休` → `401-235-34`)
- Redefined the compare screen win-rate denominator to use only bouts with a decisive winner (kusshi-susumu and fusen-make are excluded)
- Example on `/compare/?ids=…`: Tobizaru (3842) `401-235-34 / 63.1%`, Onosato (4227) `189-69-26 / 73.3%`
- Orphaned detail JSON outside the current index (e.g. `4275.json`) remains as-is; it is not referenced by the compare screen

### Banner Copy Update (Official Directory Release)

- Refreshed the Japanese banner from the 2026-08-12 gyoji/yobidashi directory announcement to the official directory release and its accompanying discovery surfaces
- English banner unchanged — no copy was requested

## 2026-08-13

### July Archive And September Handoff Preparation

- Added immutable TypeScript snapshots for finalized July 2026 (`202607`) torikumi and banzuke data
- Kept monthly HTML routes, metadata, and sitemap entries unique while the public v1 JSON API remains on July
- Synced operations documentation: torikumi workflows are manual-only until the official September banzuke release, while news remains scheduled

## 2026-08-12

### Gyoji And Yobidashi Directories

- Added list APIs for 42 gyoji and 45 yobidashi plus detail APIs keyed by official numeric IDs
- Added a photo-free data contract sourced from the official Japan Sumo Association website
- Added the gyoji and yobidashi list APIs to `/.well-known/api-catalog`

## 2026-08-10

### AI Agent Readiness: Discovery Surface Rebuild

- Migrated the Agent Skills Index to RFC v0.2.0 (`type: "skill-md"` + `digest: "sha256:{hex}"`) and published two SKILL.md files: `osumo-content` and `osumo-discovery`
- Published the MCP Server Card under the new schema (build-time `serverInfo.version` sync via `mcpServerCardPlugin`, `endpoint: null`)
- Removed `/.well-known/openid-configuration` and `/.well-known/oauth-authorization-server`; minimized `/.well-known/oauth-protected-resource` to `{ resource, resource_documentation }`
- Switched Markdown for Agents to a build-time pre-render pipeline and added `Link: </index.md>; rel="alternate"; type="text/markdown"` headers on supported routes
- Refreshed WebMCP to prefer W3C Draft `document.modelContext.registerTool` with a `navigator.modelContext.registerTool` fallback, exposing four tools: `search_rikishi`, `list_basho`, `get_banzuke_for_month`, `get_torikumi_for_day`
- Published the Web Bot Auth directory at `/.well-known/http-message-signatures-directory` with JWKS and RFC 9421 signatures
- Added the WorkOS-shaped `agent_auth` block to `public/auth.md` (`register_uri`, `identity_types_supported: ["anonymous"]`, `anonymous.credential_types_supported: ["none"]`)

## 2026-08-04

### auth.md Agent Registration Metadata

- Documented anonymous, credential-free public access as the registration flow on `public/auth.md`, with a scanner-facing `agent_auth` block
- Aligned Protected Resource Metadata and Authorization Server Metadata with the public, read-only service contract

## 2026-04-30

### Rikishi Image Credit And Banzuke Usage

- Added a MiniMax I2I Generation image-credit note to the `/rikishi/{id}` source section for locally managed profile illustrations
- Updated the banzuke page to prefer `public/images/rikishi/{id}.png` processed images
- Synced `docs/api/v1.en.md`, `README*.md`, `DEVELOPMENT*.md`, `docs/rikishi-profile-refresh-runbook.md`, and `public/images/rikishi/README.md` with the current image workflow

## 2026-04-28

### Rikishi Profile Pages

- Added first-party profile pages at `/rikishi` and `/rikishi/{id}`
- Added links from banzuke and daily torikumi pages to first-party profiles
- Added backward-compatible fields to `public/api/v1/rikishi/{id}.json`: `name`, `yomi`, `currentRank`, `sourceUrl`, and `updatedAt`
- Added the place-by-place profile refresh runbook at `docs/rikishi-profile-refresh-runbook.md`

## 2026-04-28 (Addendum)

### Banzuke Profile Navigation

- Standardized the banzuke "Profile" link to `/rikishi/{id}` (first-party profile page)
- Exposed the external Kyokai profile link only on `/rikishi/{id}` via `sourceUrl`

## 2026-04-27

### Documentation Sync

- Updated `README.md` / `README_en.md` with the `/archives` route and rikishi API endpoint references (`rikishi.json`, `rikishi/{id}.json`)
- Removed stale README references that no longer match the implementation (`app/rikishi/[id]/page.tsx` and `/rikishi/{id}` as a local UI route)
- Updated `DEVELOPMENT.md` / `DEVELOPMENT_en.md` with `--rikishi-only` / `--profile-limit`, `/archives` local URL checks, and archives-related main files
- Added `GET /api/v1/rikishi.json` and `GET /api/v1/rikishi/{id}.json` sections with response shapes/examples to `docs/api/v1.md` / `docs/api/v1.en.md`

## 2026-04-24

### May Basho Update Preparation

- Added the manual update procedure for the May 2026 banzuke release on April 27, 2026 to the README, development guide, and API policy
- Synced documentation with the current `realtime-torikumi-update.yml` state: `workflow_dispatch` only until May 1, 2026
- Normalized May pending-data `isoDate` values to API-format `YYYY-MM-DD` while keeping `pathDate` as `YYYYMMDD`
- Added homepage links to every page header and footer

## 2026-04-14

### Spec And Operations Updates

- Normalized May basho `pending` behavior and unified `statusMessage` values to `結果未更新` / `取組予定未更新`
- Corrected May date coverage to 15 consecutive days (`20260510` - `20260524`)
- Re-enabled cron for realtime result updates (`realtime-torikumi-update.yml`) while keeping daily updates manual (`workflow_dispatch`)
- Synced API docs examples and pending-state wording with current operations

## 2026-03-30

### New Features

- Rikishi profile page at `/rikishi/{id}` - click rikishi names on banzuke page to view
- Washin-modern UI refresh: Shippori Mincho font, refined color palette

### Data Model Extensions

- Extended `Rikishi` interface with: `birthDate`, `height`, `weight`, `shusshin`, `debut`, `careerStats`, `photoUrl`
- Added new `RikishiProfile` interface

### Python Script Updates

- Added `--rikishi-only` option: fetch rikishi profile data only
- Added `--profile-limit N` option: limit number of rikishi profiles to fetch (for testing)

## 2026-03-23

- Updated `README.md` and `README_en.md` to match the current route design, update commands, and GitHub Actions operations
- Updated `DEVELOPMENT.md` to match the current developer commands, update flows, and CI behavior
- Corrected the update schedule in `docs/api/policy.md` to match the workflow implementation
- Updated `docs/api/v1.md` to match live data for `winner`, `dayHead`, `resultUpdatedAt`, `scheduleUpdatedAt`, and `statusMessage`
- Updated the response examples in `docs/api/v1.md` to better reflect the current data in `public/api/v1/*.json`
- Added `docs/api/v1.en.md` as the English API v1 specification
- Added `docs/api/policy.en.md` as the English API policy
- Added `docs/api/changelog.en.md` as the English API changelog
- Added Japanese and English API documentation links to `SKILLS.md`
- Added `SKILLS_en.md` as the English skills index
- Added `DEVELOPMENT_en.md` as the English development guide
- Added a bilingual document index near the top of `README.md` and `README_en.md`
- Synced `skills/osumo-api/SKILL.md` and `skills/osumo-api/references/field-map.md` with the current API v1 specification

## 2026-03-11

- Added `docs/api/v1.md` to document the field specifications for `banzuke.json` and `torikumi.json`
- Added `docs/api/policy.md` to document update frequency, compatibility, and deprecation policy
- Added `skills/osumo-api/SKILL.md` as a Codex-facing usage guide
