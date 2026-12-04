/**
 * Cloudflare Pages Function that serves `GET /api/v1` (and `/api/v1/`).
 *
 * Always answers HTTP 402 with a valid x402 v2 `Payment-Required`
 * header so agent-readiness scanners detect the protocol. Payments are
 * not verified and nothing is sold here, so the directory below is only
 * advertised as the Bazaar example output and is never served from this
 * route. The actual v1 JSON resources are public static files under
 * `public/api/v1/*.json`.
 *
 * Routing: `functions/api/v1/index.ts` matches `/api/v1` and
 * `/api/v1/`. The `_middleware.ts` `NON_SPA_PREFIXES` already excludes
 * `/api/` from the SPA trailing-slash rewrite, and bare `/api/v1` is
 * not in `SPA_ROUTE_PATTERNS`, so this handler always wins over the
 * SPA fallback.
 */

import { createX402PaymentRequiredResponse } from '../../lib/x402';

const V1_DIRECTORY = {
  name: 'o-sumo public API v1',
  version: '1.0.0',
  description:
    'v1 JSON endpoints for o-sumo. Each resource is served as a static .json file.',
  resources: [
    { path: '/api/v1/banzuke.json', description: 'Banzuke data (current and historical)' },
    { path: '/api/v1/torikumi.json', description: 'Torikumi data (current and historical)' },
    { path: '/api/v1/rikishi.json', description: 'Rikishi profile index' },
    { path: '/api/v1/gyoji.json', description: 'Gyoji (referee) profile index' },
    { path: '/api/v1/yobidashi.json', description: 'Yobidashi (announcer) profile index' },
  ],
};

export const onRequestGet = async (context: {
  request: Request;
  env?: Record<string, unknown>;
}): Promise<Response> => {
  return createX402PaymentRequiredResponse(
    new URL(context.request.url),
    {
      resourcePath: '/api/v1',
      description: 'o-sumo v1 public API endpoints directory',
      exampleOutput: V1_DIRECTORY,
    },
    context.env,
  );
};

export const onRequest = onRequestGet;