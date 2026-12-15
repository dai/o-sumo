# Cloudflare Pages Functions

This directory contains Cloudflare Pages Functions for o-sumo:

- [`_middleware.ts`](./_middleware.ts) — catch-all middleware that powers
  **Markdown for Agents** content negotiation and server-rendered social metadata.
- [`mcp/[[path]].ts`](./mcp/[[path]].ts) — stateless Streamable HTTP MCP server
  (`POST /mcp`), the SEP-2127 Server Card (`GET /mcp/server-card`) and the HTML
  landing pages (`GET /mcp` and `GET /mcp/en`). Host/Origin validation and the
  rate limiter live here; see
  [MCP endpoint and rate limiting](#mcp-endpoint-and-rate-limiting--mcppathts).
- [`api/ai-chat/chat/completions.ts`](./api/ai-chat/chat/completions.ts) —
  same-origin AI chat endpoint that retrieves excerpts from Cloudflare AI Search
  through the `AI_CHAT_SEARCH` Workers AI binding and calls MiniMax; see
  [AI chat](../docs/agent-ready.md#ai-chat).
- [`lib/ai-chat-query.ts`](./lib/ai-chat-query.ts) — builds the bounded,
  language-aware AI Search query from the latest chat question.
- [`lib/ai-chat-sources.ts`](./lib/ai-chat-sources.ts) — validates retrieved
  page links and appends them to JSON and streaming chat answers.
- [`.well-known/openai-apps-challenge.ts`](./.well-known/openai-apps-challenge.ts)
  — serves the `OPENAI_APPS_CHALLENGE` Pages secret verbatim for OpenAI Apps
  domain verification (`GET`/`HEAD`; `404` when the secret is unset).
- [`a2a/[[path]].ts`](./a2a/[[path]].ts) — JSON-RPC 2.0 endpoint
  advertised in the A2A Agent Card's `supportedInterfaces[0].url`
  (`/.well-known/agent-card.json` → `https://osada.us/a2a`).
- [`.well-known/http-message-signatures-directory.ts`](./.well-known/http-message-signatures-directory.ts)
  — serves the Web Bot Auth signature directory (RFC 9421).
- [`api/auth/`](./api/auth/) and [`api/my-rikishi.ts`](./api/my-rikishi.ts)
  — optional Google login and D1-backed My Rikishi synchronization. Anonymous
  browser storage remains available when no account is used.

## My Rikishi authentication boundary

The authentication Functions require a dedicated D1 binding named
`MY_RIKISHI_DB`. Do not point this binding at `COMPARE_OG_CACHE` or at an
unrelated D1 database. Runtime configuration consists of:

- `GOOGLE_CLIENT_ID` and `AUTH_ORIGIN`: environment-specific configuration;
- `GOOGLE_CLIENT_SECRET` and `AUTH_SESSION_SECRET`: environment-specific secrets;
- `AUTH_SESSION_TTL_SECONDS`: optional session lifetime, defaulting to 30 days.

OAuth access tokens are used only for the server-side Google userinfo request.
They are not stored. D1 stores only the SHA-256 hash of the random session token,
and the browser receives the raw token only as an `HttpOnly`, `Secure`,
`SameSite=Lax` cookie. Preview and Production must use separate D1 databases and
OAuth credentials.

## Markdown for Agents — `_middleware.ts`

`_middleware.ts` runs for every incoming request:

1. Reads the `Accept` header.
2. If `text/markdown` is preferred according to the Accept header, fetches the pre-built
   `<route>/index.md` from the Pages static assets and returns it with
   `Content-Type: text/markdown; charset=utf-8` plus `Vary: Accept`.
3. Otherwise, falls back to the normal SPA routing.

For comparison URLs and named rikishi, gyoji, and yobidashi detail pages,
the same middleware reads the public API indexes and rewrites the initial HTML
`title`, description, Open Graph, and Twitter metadata. This lets social crawlers
see page-specific Japanese metadata without running JavaScript. Unknown or
unavailable records use the existing route fallback. Rewritten HTML is cached for
60 seconds, varies on `Accept`, the request-classifier headers (`Sec-Fetch-Dest`,
`Sec-Fetch-Mode`, `Sec-Fetch-Site`, `User-Agent`, `cf-brapi-request-id`,
`signature-agent`, `signature-input`), and drops validators invalidated by transformation.

The pre-built `.md` files are generated at build time by
`scripts/build_markdown_views.ts` (`vite.config.ts` / `markdownViewsPlugin`).
`MARKDOWN_ROUTES` lists the main/monthly routes. Daily routes are additionally generated
from each configured dataset, including pending days. A 200 HTML asset fallback is
not treated as Markdown. See [coverage and policy](../docs/agent-ready.md).

## A2A JSON-RPC stub — `a2a/[[path]].ts`

The A2A Agent Card advertises `https://osada.us/a2a` so the discovery
surface is well-formed (the A2A v1.0.0 spec requires a non-empty
`supportedInterfaces`). o-sumo is a static archive with no task state,
so the Function is a minimal JSON-RPC 2.0 surface:

- every A2A method (`message/send`, `tasks/get`, `tasks/cancel`, ...)
  returns `-32601 Method not found`
- malformed JSON returns `-32700 Parse error`
- non-`application/json` POSTs return `415 Unsupported Media Type`
- `GET /a2a` returns the Agent Card itself (self-discovery)

`[[path]].ts` makes the Function match any path under `/a2a/*`, so the
endpoint URL exposed in the card can evolve (e.g. `/a2a/v1`,
`/a2a/messages`) without rewriting the card.

## Web Bot Auth directory — `.well-known/http-message-signatures-directory.ts`

Per the [IETF WebBotAuth WG](https://datatracker.ietf.org/wg/webbotauth/about/),
o-sumo publishes a JWKS plus a self-signed
[`application/http-message-signatures-directory+json`](https://www.rfc-editor.org/rfc/rfc9421)
response so peers can verify outbound bot/agent requests by referring
to the public key set advertised in this directory.

The signing keypair is generated out-of-band by
`scripts/generate_web_bot_auth_keys.mjs`. The private JWK is uploaded as
the `WEB_BOT_AUTH_PRIVATE_JWK` Pages secret and is never committed; the
Function derives the published public JWK and its `kid` thumbprint from
that secret at request time, so the published key cannot drift from the
signing key. `.web-bot-auth/public.jwk.json` is kept as a reference copy
only. If the secret is unset, malformed, or its public and private
halves do not match, the Function returns `503` instead of an unsigned
directory.

```bash
node scripts/generate_web_bot_auth_keys.mjs
cat .web-bot-auth/private.jwk.json | npx wrangler pages secret put WEB_BOT_AUTH_PRIVATE_JWK --project-name o-sumo
```

Set the secret before deploying; for local `wrangler pages dev`, put
`WEB_BOT_AUTH_PRIVATE_JWK=<json>` in `.dev.vars` (gitignored).

The Function signs each response with a fresh
`created`/`expires`/`nonce` triple and returns:

- `Content-Type: application/http-message-signatures-directory+json`
- `Signature: sig1=:...:`   *(RFC 9421 base64-encoded Ed25519 signature)*
- `Signature-Input: sig1=("@authority");alg="ed25519";keyid="...";tag="http-message-signatures-directory";created=...;expires=...;nonce="..."`
- `Signature-Agent: "https://osada.us/.well-known/http-message-signatures-directory"`

`created`/`expires` are 60 seconds apart, matches the 60-second
`Cache-Control` set in `public/_headers`.

The shared RFC 9421 primitives live in
[`app/lib/web-bot-auth/rfc9421.ts`](../app/lib/web-bot-auth/rfc9421.ts)
and are exercised by the Vitest suite
(`app/lib/web-bot-auth/rfc9421.test.ts`,
`app/lib/web-bot-auth/signer.test.ts`). End-to-end verification of the
live signature uses:

```bash
TARGET_URL=http://127.0.0.1:3002 node scripts/verify_web_bot_auth_signature.mjs
```

## MCP endpoint and rate limiting — `mcp/[[path]].ts`

`POST /mcp` is the stateless Streamable HTTP MCP server (5 read-only Grand Sumo
tools). `GET /mcp/server-card` serves the SEP-2127 Server Card and `GET /mcp` /
`GET /mcp/en` with `Accept: text/html` serve the Japanese / English landing pages. `Host` and `Origin` are
validated before the handler runs, and the `403` responses carry the same CORS
headers as successful ones. See [docs/agent-ready.md](../docs/agent-ready.md)
for the allowlists and the protocol behaviour.

### Rate limiting design

`POST /mcp` is rate limited in two layers
([`lib/mcp-rate-limit.ts`](./lib/mcp-rate-limit.ts)), applied after the Host and
Origin checks. Rejected `403` requests are never counted, and `GET` /
`OPTIONS` are not counted either.

- **Per IP, per minute — Cache API.** Key
  `https://rate-limit.invalid/mcp/ip/<CF-Connecting-IP>/<minute window>`, value
  = count, `Cache-Control: max-age=120`. Default 120 requests/minute. The
  window number is part of the key, so the counter resets when the minute rolls
  over. This layer consumes no KV quota.
- **Global, per UTC day — KV.** Key `mcp:day:<YYYYMMDD>` in the
  `MCP_RATE_LIMIT` binding, with an `expirationTtl` of two days. Counts are
  buffered in the Cache API and merged into KV every 50 requests and at most
  once per minute per data center, so the 20,000 requests/day cap costs only a
  few hundred KV writes per day and cannot drain the free-tier write allowance.

Why two layers: the KV free tier allows 100,000 reads but only 1,000 writes per
day, so a limiter that wrote to KV on every request could be drained by an
attacker with 1,000 requests.

### Environment variables

All optional; junk or non-positive values fall back to the default.

| Variable | Default | Effect |
| --- | --- | --- |
| `MCP_RATE_LIMIT_ENABLED` | enabled | `false` bypasses the limiter entirely |
| `MCP_RATE_LIMIT_PER_MINUTE` | `120` | Requests per minute per IP |
| `MCP_RATE_LIMIT_DAILY` | `20000` | Requests per UTC day, all IPs |
| `MCP_RATE_LIMIT_FLUSH_EVERY` | `50` | Buffered requests before a KV write |

### The 429 response

Over the limit, the response is HTTP `429` with the shared CORS headers,
`Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`,
`X-RateLimit-Reset`, and a JSON-RPC error body:

```json
{
  "jsonrpc": "2.0",
  "id": null,
  "error": {
    "code": -32029,
    "message": "Rate limit exceeded. Retry after 42 seconds.",
    "data": { "retryAfterSeconds": 42, "scope": "ip" }
  }
}
```

`scope` is `ip` (per-IP window) or `daily` (global cap). Every KV or Cache API
failure fails open — the limiter must never turn a working endpoint into a 5xx
— and the daily cap is skipped when no KV binding is configured. The counters
are not atomic and are split per data center, so the limits are a coarse
stop-gap that keeps the order of magnitude in check, not an exact enforcement.

### Adding the `MCP_RATE_LIMIT` KV binding

The per-IP window works without any binding; the daily cap needs a KV namespace
bound as `MCP_RATE_LIMIT`.

1. Create a KV namespace in the Cloudflare dashboard if you do not have one yet.
2. Open **Workers & Pages → o-sumo → Settings → Bindings → Add**.
3. Choose **KV namespace**.
4. Set the variable name to `MCP_RATE_LIMIT` and pick the namespace.
5. Add the binding for **both Production and Preview**.
6. Redeploy the project — bindings only take effect on a new deployment.

## Local development

```bash
npm run build
npx wrangler d1 migrations apply MY_RIKISHI_DB --local
npx wrangler pages dev ./dist --port 3002 \
  --binding AUTH_ORIGIN=http://127.0.0.1:3002 \
  --binding AUTH_SESSION_SECRET=local-development-only
pwsh ./scripts/verify_my_rikishi_auth.ps1
curl -H 'Accept: text/markdown' http://127.0.0.1:3002/
curl -H 'Accept: text/markdown' http://127.0.0.1:3002/rikishi/
curl -H 'Accept: text/markdown' http://127.0.0.1:3002/20260926-yotei/

# A2A JSON-RPC stub
curl -i http://127.0.0.1:3002/a2a
curl -i http://127.0.0.1:3002/a2a/ -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":"1","method":"message/send"}'

# Web Bot Auth directory (note the +json Content-Type and Signature headers)
curl -i http://127.0.0.1:3002/.well-known/http-message-signatures-directory
```

Copy `.dev.vars.example` to `.dev.vars` for local secrets (gitignored). To
enable local AI chat, set `MINIMAX_API_KEY` in `.dev.vars` and configure the
`AI_CHAT_SEARCH` Workers AI binding with `AI_CHAT_SEARCH_MODE=cloudflare-binding`;
optional overrides are `AI_CHAT_MODEL`, `AI_CHAT_UPSTREAM_URL`,
`AI_CHAT_RATE_LIMIT_PER_MINUTE`, and `CF_AIG_TOKEN`. The default AI chat limit is
20 requests/minute per IP (the limiter fails open when the Cache API is
unavailable locally). Preview-only settings (`AI_CHAT_PREVIEW_HOST`,
`AI_CHAT_PREVIEW_ACCESS_TOKEN`, `AI_CHAT_PREVIEW_MINIMAX_KEY`) are documented in
[docs/agent-ready.md](../docs/agent-ready.md#preview-and-cutover).

The plain `npm run dev` (Vite dev server) does **not** exercise
`_middleware.ts` or `a2a/[[path]].ts` because Pages Functions only run on
the Cloudflare Pages runtime.

The checked-in `wrangler.toml` is deliberately minimal and local-only: it has no
`pages_build_output_dir`, uses a non-production placeholder ID, and declares a
`preview_database_id` for Wrangler's local D1 emulator. Do not add a real D1 ID
to source control. The verification request includes a fake session cookie so
`/api/auth/session` must execute a D1 query; a missing binding or migration fails
the check instead of producing a false pass.

## Deployment

- The `functions/` directory is detected automatically by Cloudflare
  Pages — no `wrangler.toml` or other configuration is required.
- Production deployment remains gated on the Preview checklist in
  [`docs/auth/my-rikishi-cloudflare-operations.md`](../docs/auth/my-rikishi-cloudflare-operations.md).
