# AI Agent Readiness (o-sumo / osada.us)

This document describes the discovery surfaces that o-sumo publishes for AI
agents, the rationale for each one, and the operator-side configuration that
must be applied to DNS so that validators can confirm the site is
agent-friendly.

The application code itself (in `public/.well-known/`, `public/auth.md`, and
`app/lib/webmcp.ts`) ships with the repository. The DNS-AID record and
DNSSEC configuration are **not** committed here because they live in the
Cloudflare DNS zone, not the Pages project.

For setup and example requests, use the public agent guide in [Japanese](https://osada.us/agents/) or [English](https://osada.us/agents/en), or follow the [client setup guide](../mcp/README.md).

## Discovery surfaces

| Path | Purpose |
| --- | --- |
| `/.well-known/api-catalog` | RFC 9727 linkset pointing at the public JSON APIs (banzuke, torikumi, rikishi, gyoji, yobidashi). |
| `/.well-known/oauth-protected-resource` | RFC 9728 resource metadata identifying the public JSON API and its documentation. Returns five keys — `{ resource, authorization_servers, bearer_methods_supported, scopes_supported, resource_documentation }` — and points agents at `/auth.md` for the metadata-only `agent_auth` declaration. The public APIs require no token. |
| `/mcp/server-card`, `/.well-known/mcp/server-card.json` | MCP Server Card (SEP-2127). Advertises the structured MCP endpoint only: `remotes` holds a single entry, `https://osada.us/mcp`. The AI Search server is advertised separately in `/.well-known/ai-catalog.json`. The Pages Function serves the canonical card. `mcpServerCardPlugin` sets the built mirror’s top-level `version` from `package.json`. |
| `/mcp` | Streamable HTTP Model Context Protocol (MCP) server endpoint. Exposes 5 read-only Grand Sumo tools (`search_rikishi`, `get_rikishi_profile`, `get_banzuke`, `get_torikumi`, `list_basho`). Stateless: no `Mcp-Session-Id`. `GET /mcp` (Japanese) and `GET /mcp/en` (English) serve the landing page with `200` when `Accept` includes `text/html`; other `GET /mcp` requests answer `405`. Plain POSTs are served on the 2025-era protocol revisions — `initialize` negotiates at most `2025-11-25` (a client that asks for `2026-07-28` is answered with `2025-11-25`), and a `server/discover` probe returns `-32601 Method not found`. |
| `/.well-known/agent-card.json` | A2A Agent Card (A2A Protocol v1.0.0 §4.4.1). Published for discovery only — `supportedInterfaces` is non-empty (HTTP+JSON pointing at `/a2a`), but the A2A endpoint returns `-32601 Method not found` for every method because o-sumo has no task state. `skills[]` is derived from `SKILL_MANIFEST` (`app/lib/agent-skills.ts`) via `mapSkillEntryToA2aSkill()` at build time, and `version` is synchronized with `package.json` via `vite.config.ts` (`a2aAgentCardPlugin`). The `capabilities.extensions` array declares the AP2 (Agent Payments Protocol) extension with `params.roles = ["merchant"]` and `required: true` — merchant agents should mark it as required per the AP2 spec. See [docs/agent-card.md](agent-card.md) for the discovery posture. |
| `/.well-known/agent-skills/index.json` | Agent Skills index (RFC v0.2.0). Lists the skills published under `.well-known/agent-skills/`. Generated at build time by `vite.config.ts` (`agentSkillsPlugin`); each entry carries `type: "skill-md"` and `digest: "sha256:{hex}"`. |
| `/.well-known/agent-skills/osumo-content/SKILL.md` | Skill description for fetching public API content (banzuke, torikumi, rikishi, gyoji, yobidashi). |
| `/.well-known/agent-skills/osumo-discovery/SKILL.md` | Resolve current/archived basho, daily and rikishi page URLs from API dates and the sitemap. |
| `/.well-known/http-message-signatures-directory` | Web Bot Auth (IETF WebBotAuth WG) signature directory. Returns a JWKS with at least one Ed25519 public key, signed per RFC 9421 with `tag="http-message-signatures-directory"`. See the dedicated **Web Bot Auth** section below. |
| `/.well-known/acp.json` | ACP (Agentic Commerce Protocol) discovery document. Advertises `protocol.name = "acp"`, `api_base_url`, `transports`, and `capabilities.services`. Served as a static JSON file alongside the other `.well-known/*` endpoints; satisfies `checks.commerce.acp` on isitagentready.com. |
| `/.well-known/poppy.json` | Personal Agent Protocol (Poppy) discovery document. Website-only declaration (`protocol_version: "0.1"`, `organization: { name, domain }`, `web: {}`); `auth` is intentionally absent because o-sumo publishes no agent/API/session surface that requires authorization (spec §3.1 only requires `auth` when one of `agent`, `apis`, `feedback`, or `web.browser_session_endpoint` is present). Served as a static JSON file with `Content-Type: application/json; charset=utf-8` and `Cache-Control: public, max-age=300`. |
| `/platform/v2/x402/discovery/resources` | x402 Bazaar discovery resources endpoint (SEP/Bazaar extension). Advertises discoverable API resources, pricing, and input/output schemas for autonomous agent commerce. |
| `/api`, `/api/v1` | x402 demonstration endpoints. Always return HTTP 402 Payment Required with a `Payment-Required` base64 header, Base USDC payment requirements, and the Bazaar extension. Payments are not verified and no content is sold, so the directory is never served from these routes; the same links are public at `/.well-known/api-catalog` and under `/api/v1/*.json`. |
| `/auth.md` | Top-level Auth.md instructions for metadata-only anonymous public access, including registration and claim information URIs and the no-credential constraint. |
| `/index.md`, `/<route>/index.md` | Static Markdown views served with `Content-Type: text/markdown; charset=utf-8` and `Vary: Accept`. Satisfies the "Markdown for Agents" check. `index.md` files are pre-rendered at build time by `scripts/build_markdown_views.ts`, so the views work on the Cloudflare Pages Free plan. The matching `functions/_middleware.ts` calls `prefersMarkdown()` (`app/lib/content-negotiation.ts`) to evaluate the `Accept` header per RFC 9110 §12.5.1 and rewrites markdown-positive requests to the pre-rendered `index.md` with the correct `Content-Type`. |

Note: `/.well-known/openid-configuration` was removed in 2026-08-10 (404 expected).
`/.well-known/oauth-authorization-server` is intentionally kept as a
metadata-only discovery surface carrying an `agent_auth` block per
Lesson #5.
`/.well-known/poppy.json` is a website-only declaration (no `auth`, no `apis`,
no `agent`, no `feedback`). The smallest possible Poppy document that the
spec accepts, chosen deliberately so that Poppy's spec §3.2 obligation (which
would require `poppy_domains`, `token_endpoint`, `revocation_endpoint`) does
not bind the site to an OAuth authorization server implementation. See
`app/lib/poppy-discovery.ts` and the forbidden guard in
`app/lib/agent-metadata.test.ts` for the locked-in posture.

The agent-skills index is generated at build time by `vite.config.ts` (see
`agentSkillsPlugin`). The sha256 digests in `index.json` are computed from
the on-disk SKILL.md files, so changing the skill content automatically
updates the digests in `dist/.well-known/agent-skills/index.json` on the next `npm run build`.
The committed public index is a fallback; refresh it from the built index when editing published skills.

The authentication metadata exists for agent discovery, not because o-sumo is
an authorization server. The anonymous registration declaration is
documentation-only: agents access the listed resources without credentials,
and no registration record is stored.

## Content policy and Cloudflare

`public/robots.txt` is the source of the site's policy:
`Content-Signal: ai-train=no, search=yes, ai-input=yes`.
Public read-only JSON APIs, skills, and supported Markdown pages need no credentials.
Agents may use content for search and query-time answers; report the source URL and its update time.
Do not infer permission to train or fine-tune models.

Change the policy in this repository and deploy it. A dashboard change is not required when
Cloudflare serves this file unchanged. If the response contains `BEGIN Cloudflare Managed content`,
review Cloudflare's managed robots.txt configuration and AI Crawl Control so that injected rules
or bot blocks do not conflict with the intended policy. A robots.txt preference is not an access-control rule.
See [Cloudflare managed robots.txt](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/).

## Markdown coverage and date resolution

The generator covers home, archives, rikishi index, kimarite, analytics, about, monthly
banzuke/results/schedules, and daily results/schedules present in the published datasets.
Monthly and historical dates follow `getAllArchiveRouteConfigs()`; current content is read from
`public/api/v1/torikumi.json`, and historical content uses the application's immutable snapshots.
Daily views include the date, status, mode-specific update time, and bouts; pending days explicitly
state that data is not yet published. Unsupported pages fall back to HTML.

Use `Accept: text/markdown` and verify `Content-Type: text/markdown`. Direct `<route>/index.md`
assets are also available. Middleware rejects HTML asset fallbacks rather than relabeling them as
Markdown. Negotiated responses use `Vary: Accept` and `Cache-Control: private, no-cache, no-transform`.

Cloudflare applies the first matching `_redirects` rule even when a static asset exists at the same
path, so a dynamic rule such as `/rikishi/:id` would swallow `/rikishi/index.md` and rewrite it to a
non-existent path. Every Markdown view under a dynamically routed prefix therefore needs a static
`/<route>/index.md /<route>/index.md 200` pin above the dynamic rules; `app/lib/redirect-rules.test.ts`
enforces that invariant for every route in `MARKDOWN_ROUTES`.

`bashoId` is a numeric upstream ID. Derive YYYYMM from the first valid 8-digit `pathDate` in
`resultDays` or `scheduleDays`; do not turn an ID such as `637` into a URL. Match today's or
yesterday's `isoDate` in Asia/Tokyo. Use the sitemap for older months, and do not mistake an HTTP
200 SPA fallback for proof that a requested date exists.

The HTTP integration provides public JSON APIs, skills, and a remote MCP server at `/mcp`
(with Server Card at `/mcp/server-card`). The A2A endpoint remains discovery-only (Method not found).
Browser WebMCP, described below, is separate.

## MCP Servers

The [MCP Registry manifest](../mcp/server.json) is versioned separately and describes only the structured server. The MCP Server Card's `remotes` array lists only the structured server too (`https://osada.us/mcp`); the AI Search server is advertised as a separate server in `/.well-known/ai-catalog.json` (`urn:air:osada.us:mcp:ai-search`, `url: https://ask.osada.us/mcp`, `type: application/json`) and in this document. Public JSON files under `/api/v1/` are available anonymously. The directory endpoints `/api` and `/api/v1` always answer with an x402 402 response and never serve content; use `/.well-known/api-catalog` for the endpoint list.

o-sumo exposes two complementary Model Context Protocol (MCP) Streamable HTTP endpoints:

### 1. Structured Sumo Data Server (`https://osada.us/mcp`)

Stateless, read-only MCP server running on Cloudflare Pages Functions (`@modelcontextprotocol/server`). Ideal for precise, deterministic data queries:

- **Endpoint**: `POST https://osada.us/mcp`
- **Server Card**: `GET /mcp/server-card` per SEP-2127 (`application/mcp-server-card+json`), mirrored at `/.well-known/mcp/server-card.json`.
- **Security**: Validates `Host` and `Origin` headers (DNS rebinding / browser cross-origin protection). Non-browser agent runners (CLI, desktop apps) send no `Origin` and pass without credentials.
  - `Host` allowlist: `osada.us`, `localhost`, `127.0.0.1`, plus the request's own host when it ends in `.pages.dev` or `.workers.dev`.
  - `Origin` allowlist (exact hostname match, `null` rejected): `osada.us`, `www.osada.us`, `localhost`, `127.0.0.1`, `[::1]`, `claude.ai`, `www.claude.ai`, `claude.com`, `www.claude.com`, `chatgpt.com`, `www.chatgpt.com`, `chat.openai.com`, plus the request's own host when it ends in `.pages.dev` or `.workers.dev`.
  - The `403` responses from both checks carry the same CORS headers as successful responses, so a browser client can read the rejection instead of failing with an opaque CORS error.
- **Tools exposed**:
  1. `search_rikishi` — search by shikona or yomi (returns up to 20 matching rikishi).
  2. `get_rikishi_profile` — get detailed profile and career record by numeric rikishi ID.
  3. `get_banzuke` — get official banzuke rankings (makuuchi and juryo) for current or historical basho. Optional `division` (`makuuchi` / `juryo` / `all`, default `all`) and `includeResults` (default `true`).
  4. `get_torikumi` — get daily match results or schedule by YYYYMMDD date. Optional `mode` (`result` / `schedule`, default `result`) and `division` (default `all`).
  5. `list_basho` — list current and archived basho available in o-sumo.
- **Tool results**: text content is compact JSON (no indentation). A payload that reports a failure through a string `error` property is returned with `isError: true`, so clients can tell "no data for this input" apart from a successful call. `initialize` returns `instructions` describing the tool order and the key formats.
- **Rate limiting**: two layers, applied to `POST /mcp` after the Host and Origin checks. Rejected `403` requests are never counted, and `GET` / `OPTIONS` are not counted either.
  - Per IP, per minute: 120 requests (`MCP_RATE_LIMIT_PER_MINUTE`), counted in the Cache API under `https://rate-limit.invalid/mcp/ip/<ip>/<minute window>`. The window number is part of the key, so the counter resets when the minute rolls over.
  - Global, per UTC day: 20,000 requests (`MCP_RATE_LIMIT_DAILY`), counted in the KV binding `MCP_RATE_LIMIT` under `mcp:day:<YYYYMMDD>`. Pending counts are held in the Cache API and merged into KV every `MCP_RATE_LIMIT_FLUSH_EVERY` (default 50) requests and at most once per minute per data center, so the KV free-tier write allowance is not exhausted.
  - Over the limit: HTTP `429` with `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset` and the shared CORS headers. The body is a JSON-RPC error with `code: -32029` and `data: { retryAfterSeconds, scope }`, where `scope` is `ip` or `daily`.
  - `MCP_RATE_LIMIT_ENABLED=false` bypasses the limiter entirely.
  - Every KV or Cache API failure fails open: the limiter never turns a working endpoint into a 5xx, and the daily cap is skipped when no KV binding is configured.
  - The counters are not atomic and are split per data center, so the limits are a coarse stop-gap that keeps the order of magnitude in check, not an exact enforcement.
- **Claude Code**: install the plugin with `claude plugin marketplace add dai/o-sumo` and `claude plugin install o-sumo@osada`. See [the plugin README](../mcp/claude-code/README.md).

### 2. Semantic AI Search Server (`https://ask.osada.us/mcp`)

Cloudflare AI Search managed MCP endpoint. Ideal for natural language, fuzzy, or exploratory queries across articles, profiles, and historical records:

- **Endpoint**: `POST https://ask.osada.us/mcp`
- **Tool exposed**:
  1. `search` — natural language semantic / hybrid search returning ranked text chunks and source URLs.

Only the structured endpoint appears in the Server Card's `remotes` array. Both endpoints are listed in `/.well-known/ai-catalog.json`, and the AI Search entry there points at the endpoint itself (`url: https://ask.osada.us/mcp`, `type: application/json`) rather than at a Server Card.

## Site search and AI chat

The site search modal (`app/components/SiteSearch.tsx`) queries `https://ask.osada.us/` from the browser. The chat bubble (`app/components/AiSearchChatBubble.tsx`) instead posts to the same-origin Pages Function at `/api/ai-chat/chat/completions`, which retrieves excerpts from Cloudflare AI Search and calls MiniMax to generate the reply. The per-instance UUID host is no longer used.

- The search modal sets `disable-analytics="true"`, so the snippet does not post search terms and clicks to `/stats`, and `request-options='{"body":{"ai_search_options":{"retrieval":{"retrieval_type":"hybrid"}}}}'`, which the snippet deep-merges into its default request body.
- The chat bubble disables query rewrite. Only the first 500 characters of the latest question go to AI Search, with hybrid retrieval and `ai_search_options.retrieval.max_num_results: 5`. The server keeps at most five excerpts, each at most 2,400 characters. The model receives those excerpts with up to ten recent messages including the question, within a 12,000-character conversation budget.
- The function rejects bodies over 256 KiB and questions over 2,000 characters before calling either service. It sends at most 2,048 `max_completion_tokens` to MiniMax, with low reasoning effort for MiniMax-M4. This is a per-reply generation limit, not a spending cap.
- Requests are limited per IP to 20 per minute by default, counted in the Cache API under `https://rate-limit.invalid/ai-chat/ip/<ip>/<minute window>`. Over the limit returns HTTP 429 with `{ "error": { "message": "Too many requests. Please wait a moment and try again." } }`. Set `AI_CHAT_RATE_LIMIT_PER_MINUTE` to change the limit; `0` disables it. The limiter fails open and runs after preview authentication but before the request body is read.
- Configure `MINIMAX_API_KEY` as a server-side Pages secret. The defaults are `MiniMax-M4`, `https://api.minimax.io/v1/chat/completions`, and `https://ask.osada.us/search`; override them with `AI_CHAT_MODEL`, `AI_CHAT_UPSTREAM_URL`, and `AI_CHAT_SEARCH_URL`. For an authenticated Cloudflare AI Gateway URL, set the optional `CF_AIG_TOKEN` secret. See the [privacy policy](https://osada.us/privacy/) for the processing and disclosure details.
- The CSP in `public/_headers` is Report-Only; its `connect-src` no longer lists a per-instance UUID host, and `https://ask.osada.us` is the only AI Search origin in it.
- Library constraints (`@cloudflare/ai-search-snippet` 0.0.43): the snippets have no request timeout, so an unresponsive endpoint keeps the loading state, and error text is the library's internal message. Chat answers do not expose their source chunks, so the chat empty state points readers at site search instead.

### Preview the chat-only connection to AI Search

The existing public search remains the default during migration. In the **Cloudflare Pages Preview** environment, add a [Workers AI binding](https://developers.cloudflare.com/pages/functions/bindings/#workers-ai) named `AI_CHAT_SEARCH`, then set:

| Name | Value |
| --- | --- |
| `AI_CHAT_SEARCH_MODE` | `cloudflare-binding` |
| `AI_CHAT_PREVIEW_HOST` | The exact branch alias shown under the Preview deployment, without the scheme or path. This must be a subdomain of `o-sumo.pages.dev`; the production host does not match. |
| `AI_CHAT_PREVIEW_ACCESS_TOKEN` | A separate Pages secret used only to authenticate test requests. Generate a random 32-byte token (64 hex characters); do not use either provider credential here. |
| `AI_CHAT_PREVIEW_MINIMAX_KEY` | A separate MiniMax test key stored as a Pages secret. Do not copy the production `MINIMAX_API_KEY` to Preview. |

Redeploy the preview after configuring it. The Pages Function uses the [Cloudflare-supported Pages-compatible search binding](https://developers.cloudflare.com/ai-search/api/migration/workers-binding-legacy/) to call only `default/rebuilt`, without a REST API token or a new Worker. It ignores `AI_CHAT_SEARCH_URL` in this mode. Missing configuration, a failed search or an empty result stops the request, rather than retrying on the public URL or calling MiniMax without retrieved documents.

The Preview site stays public; only requests to its chat completion route are gated. After redeploying, verify that an anonymous `POST /api/ai-chat/chat/completions` on the configured branch returns `401` before calling either provider. Test the same route in Japanese and English (for example, where 大の里 is from) by using `Authorization: Bearer <preview access token>` in a controlled test client. Do not put the token into the share URL, the web component, or any client build. Other branch and deployment URLs cannot use the test key. Public site search and the structured `https://osada.us/mcp` are unchanged.

Check the answers against the profile. The existing chat component does not render clickable source links; verify those separately before retiring public search. Remove or revoke the short-lived test credentials after the test. No indexing jobs or Cloudflare instance changes are part of this preview.

For rollback while the public endpoint still exists, unset `AI_CHAT_SEARCH_MODE` (or set it to `public`) and redeploy the affected Pages environment. That restores the existing `AI_CHAT_SEARCH_URL` behavior.

## Search for Agents (zone setting)

`https://osada.us/.well-known/search?q=` answers `404`: "Search for Agents" is enabled for the `osada.us` zone, but no AI Search instance is configured to serve that hostname. The zone setting still injects `agent:endpoint` (`https://osada.us/.well-known/search?q={query}`) and `agent:instructions` meta tags into every HTML page, including the `/mcp` landing page, so agents are pointed at a dead endpoint. Disabling Search for Agents for the zone is recommended and has not been done yet; agent-facing search is covered by `https://ask.osada.us/mcp` and the site search modal.

## WebMCP

WebMCP is registered from `app/components/WebMcpProvider.tsx` on app mount.
The tools are defined in `app/lib/webmcp.ts`:

- `search_rikishi` — partial-match search against the public rikishi index
- `list_basho` — current and archive basho with their URLs
- `get_banzuke_for_month` — resolve a YYYYMM to the banzuke JSON / page URLs. The accepted month set is derived dynamically from `PAST_BASHO` (`app/lib/archives-data.ts`) via `bashoListForMonthKey()` so that adding a new basho to the source of truth automatically extends the WebMCP tool.
- `get_torikumi_for_day` — resolve a YYYYMMDD to the torikumi / yotei page URL

The provider follows the WebMCP registration priority (per Lesson #4):

1. W3C Draft `document.modelContext.registerTool({ name, description, inputSchema, annotations, execute })` — Chrome 138+
2. `navigator.modelContext.registerTool(...)` — early Chrome builds behind a flag
3. (legacy) `navigator.modelContext.provideContext({ tools: [...] })` — kept for isitagentready.com and pre-138 Chrome

Registration and cleanup are managed with `AbortController.signal` so that
React Strict Mode's double-mount does not duplicate tools. The provider is
defensive: if neither `document.modelContext` nor `navigator.modelContext`
is available (currently Chrome 138+ behind a flag), the call is a no-op and
the rest of the SPA continues to work.

## Web Bot Auth (IETF WebBotAuth WG)

`/.well-known/http-message-signatures-directory` is served by
`functions/.well-known/http-message-signatures-directory.ts`. The handler
returns a JWKS containing at least one Ed25519 public key and signs the
response per RFC 9421 with `tag="http-message-signatures-directory"`,
covering `@authority`. The signing keypair is generated by
`scripts/generate_web_bot_auth_keys.mjs`; the private JWK is uploaded as
the `WEB_BOT_AUTH_PRIVATE_JWK` Pages secret and is never committed. The
handler derives the published public JWK and its `kid` thumbprint from
that secret at request time, and returns `503` when the secret is unset,
malformed, or does not match itself. The shared RFC 9421
primitives (`base64UrlEncode`, `buildSignatureBase`, `buildSignatureParams`,
`formatSignatureHeader`, `formatSignatureInputHeader`, `jwkThumbprint`)
live in `app/lib/web-bot-auth/rfc9421.ts` so the SPA client signer and
this server function stay in lock-step.

The function is exercised by
`app/lib/__tests__/functions/http-message-signatures-directory.test.ts`,
which calls `onRequestGet` directly with a generated Ed25519 keypair in
`env.WEB_BOT_AUTH_PRIVATE_JWK` and asserts the `Content-Type`,
`Signature` / `Signature-Input` headers, the JWKS shape, that the
signature verifies against the published key, and that an unset or
invalid secret yields `503`. The test deliberately lives under `app/lib/__tests__/functions/`
rather than `functions/.well-known/__tests__/` because the Cloudflare Pages
build (wrangler) bundles every `.ts` file under `functions/` — a colocated
Vitest test would pull in `vitest` and break the Pages build.

## DNS-AID (operator-side)

To satisfy the "Publish DNS for AI Discovery (DNS-AID) records" goal, add a
SVCB / HTTPS record to the `osada.us` Cloudflare DNS zone. The record is
not checked into this repository because it is part of the DNS configuration.

### Steps in Cloudflare DNS

1. In the Cloudflare dashboard, open the `osada.us` zone.
2. Add a record with the following values:

   | Field | Value |
   | --- | --- |
   | Type | `HTTPS` (SVCB) |
   | Name | `_index._agents` |
   | TTL | Auto |
   | Priority | `0` (alias mode) |
   | Target | `_index._agents.osada.us.` (or `osada.us.`) |
   | Service parameters | `alpn=h2,h3` |
   | Service parameters | `port=443` |
   | Service parameters | `endpoint=osada.us` |

3. Repeat with `_a2a._agents` if you want to advertise the A2A endpoint as
   well. The published skills index lives at
   `https://osada.us/.well-known/agent-skills/index.json`, so an explicit
   `_a2a` record is optional.
4. Publish the zone.

### DNSSEC

1. In the Cloudflare dashboard, open the `osada.us` zone → **DNS** → **Settings**.
2. Enable **DNSSEC**.
3. Copy the DS record that Cloudflare generates.
4. Add the DS record to the `.us` registry (TLD) so validating resolvers
   can chain trust from the root.

After DNSSEC is enabled, the SVCB record above will be served with the
`AD` (Authenticated Data) flag by validating resolvers, which is the
expected signal for DNS-AID consumers.

## WWW → Apex canonicalization (operator-side)

Poppy spec §3 is satisfied when `organization.domain` exactly matches the
host that served the manifest. Today `https://www.osada.us/` serves the same
content as `https://osada.us/`, so spec-aware scanners that ignore the leading
`www.` (such as the isitagentready.com skill) succeed against either host,
but a strict reader of §3 will treat the two hosts as different providers.
To remove the ambiguity, canonicalize `www.osada.us` to `osada.us` at the
edge. This cannot live in `public/_redirects` because Pages redirects are
path-based only — host-level redirects must be configured in the Cloudflare
zone.

### Steps in Cloudflare Dashboard

1. Open the `osada.us` zone in Cloudflare and choose **Rules** → **Redirect Rules**.
2. Click **Create rule**, set:
   - **Rule name**: `Canonicalize www → apex`
   - **When**: `Hostname = "www.osada.us"`
   - **Then**: `URL redirect`
     - **Type**: Static
     - **URL**: `https://osada.us${1}` (where `${1}` is the matched path)
     - **Status code**: `301`
     - **Preserve query string**: enabled
3. Save and deploy the rule.

If Redirect Rules is unavailable on the plan, the equivalent legacy
expression is **Page Rules** → **Add rule** → `*www.osada.us/*` →
`301` Forwarding URL to `https://osada.us/$1`. The repository cannot see
which interface the zone uses; record the choice in the zone-side runbook.

### Verifying

- `curl -I https://www.osada.us/.well-known/poppy.json` — returns `301` with
  `Location: https://osada.us/.well-known/poppy.json`. Follow with `-L` to
  confirm the apex returns the canonical manifest with `200`.
- `curl -I https://www.osada.us/` — same pattern; any host-level path under
  `www.osada.us` should end up at the apex with `301`.

If the redirect is not in place, the existing skill (which ignores `www.`)
will still mark `checks.discovery.personalAgentProtocol` green, but strict
implementations will not. Fix the zone rule before that becomes a blocker.

## Verifying the deployment

After the site is deployed and the DNS record is published, run the
following checks:

- `curl -i https://osada.us/.well-known/agent-skills/index.json` —
  returns 200 with the skills index JSON.
- `curl -i https://osada.us/.well-known/acp.json` — returns 200 with
  the ACP discovery JSON (used by `checks.commerce.acp` validators).
- `curl -i https://osada.us/.well-known/poppy.json` — returns 200 with
  the Poppy discovery JSON (`protocol_version`, `organization`,
  `web: {}`; `auth` absent). Used by `checks.discovery.personalAgentProtocol`
  validators such as isitagentready.com.
- `curl -i https://osada.us/auth.md` — returns 200 with
  `Content-Type: text/markdown; charset=utf-8`.
- `curl -i https://osada.us/.well-known/oauth-protected-resource` —
  returns the `{ resource, authorization_servers, bearer_methods_supported,
  scopes_supported, resource_documentation }` metadata.
- `curl -i https://osada.us/.well-known/openid-configuration` — returns 404
  (removed in 2026-08-10; this is the expected state).
- `curl -i -H 'Accept: text/markdown' https://osada.us/` — returns
  `Content-Type: text/markdown; charset=utf-8` and a `Vary: Accept` header.
- `curl -i -H 'Accept: text/markdown' https://osada.us/20261108-yotei/` —
  returns Markdown for the specified date; also check a result date and a pending day.
- `curl -fsS https://osada.us/robots.txt` — includes `ai-input=yes` without conflicting rules.
- `curl -IL https://www.osada.us/.well-known/poppy.json` — once the
  WWW→apex redirect is in place, returns `301` to
  `https://osada.us/.well-known/poppy.json` followed by `200` of the
  canonical manifest. See the "WWW → Apex canonicalization (operator-side)"
  section above.
- Download each SKILL.md listed in the index and compare its SHA-256 with `digest`.
- `dig +multi _index._agents.osada.us HTTPS` — returns the SVCB record
  with the expected `alpn` and `endpoint` parameters.
- `dig +dnssec osada.us` — the `ad` flag is set when the resolver
  validates DNSSEC.

## Maintenance

- New SKILL.md files should be added under
  `public/.well-known/agent-skills/<skill-name>/SKILL.md`. The next
  add the entry to `SKILL_MANIFEST` in `app/lib/agent-skills.ts`. The next
  `npm run build` regenerates the output index with fresh SHA-256 digests.
- Add new basho data to the application archive/route configuration. Markdown derives
  its monthly routes from that configuration and its daily routes from the datasets.
- The DNS-AID record and DNSSEC configuration are zone-scoped and live in
  Cloudflare DNS, not in this repository.

Last reviewed: 2026-12-15 (MCP Server Card remotes, /mcp landing languages, rate limiting, browser-side AI Search, AI chat limits and preview, Search for Agents status).
