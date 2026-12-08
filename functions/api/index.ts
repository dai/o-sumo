/**
 * Cloudflare Pages Function that serves `GET /api` (and `/api/`).
 *
 * Always answers HTTP 402 with a valid x402 v2 `Payment-Required`
 * header so agent-readiness scanners detect the protocol. Payments are
 * not verified and nothing is sold here, so the directory below is only
 * advertised as the Bazaar example output and is never served from this
 * route. The same links are public at `/.well-known/api-catalog`
 * (RFC 9727 linkset) and under `/api/v1/*.json`.
 *
 * Routing: `functions/api/index.ts` matches `/api` and `/api/`.
 * The `_middleware.ts` `NON_SPA_PREFIXES` already excludes `/api/`
 * from the SPA trailing-slash rewrite, and bare `/api` is not in
 * `SPA_ROUTE_PATTERNS`, so this handler always wins over the SPA
 * fallback.
 */

import { createX402PaymentRequiredResponse } from '../lib/x402';

const API_DIRECTORY = {
  name: 'o-sumo public API',
  version: '1.0.0',
  description:
    'Public JSON endpoints for o-sumo. See /.well-known/api-catalog for the RFC 9727 linkset.',
  endpoints: {
    v1: {
      banzuke: '/api/v1/banzuke.json',
      torikumi: '/api/v1/torikumi.json',
      rikishi: '/api/v1/rikishi.json',
      gyoji: '/api/v1/gyoji.json',
      yobidashi: '/api/v1/yobidashi.json',
    },
  },
  discovery: {
    api_catalog: '/.well-known/api-catalog',
    agent_card: '/.well-known/agent-card.json',
    agent_skills: '/.well-known/agent-skills/index.json',
    acp: '/.well-known/acp.json',
  },
};

export const onRequestGet = async (context: {
  request: Request;
  env?: Record<string, unknown>;
}): Promise<Response> => {
  return createX402PaymentRequiredResponse(
    new URL(context.request.url),
    {
      resourcePath: '/api',
      description: 'o-sumo public API endpoints directory',
      exampleOutput: API_DIRECTORY,
    },
    context.env,
  );
};

export const onRequest = onRequestGet;