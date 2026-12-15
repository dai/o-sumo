import {
  createMcpHandler,
  hostHeaderValidationResponse,
  originValidationResponse,
} from '@modelcontextprotocol/server';
import { createSumoMcpServer, type SumoServerContext } from '../lib/mcp/server';
import { checkRateLimit, rateLimitExceededResponse, type RateLimitEnv } from '../lib/mcp-rate-limit';
import { MCP_SERVER_CARD } from '../lib/mcp/server-card';
import { renderMcpLandingHtml } from '../lib/mcp/landing';
import { applySecurityHeaders } from '../lib/security-headers';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Accept, MCP-Protocol-Version, Mcp-Method, Mcp-Name, If-None-Match, Mcp-Session-Id, Last-Event-ID, Authorization',
  'Access-Control-Expose-Headers':
    'ETag, Mcp-Session-Id, Last-Event-ID, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset',
  'Access-Control-Max-Age': '86400',
};

/** Hostnames accepted in the `Host` header (DNS rebinding protection). */
export function getAllowedHostnames(request: Request): string[] {
  const host = new URL(request.url).hostname;
  const defaults = ['osada.us', 'localhost', '127.0.0.1'];
  if (host.endsWith('.pages.dev') || host.endsWith('.workers.dev')) {
    return [...defaults, host];
  }
  return defaults;
}

/**
 * Hostnames accepted in the `Origin` header.
 *
 * Wider than {@link getAllowedHostnames} because browser-based MCP clients
 * (claude.ai, ChatGPT) send their own origin. The data is public, unauthenticated
 * and read-only, so allowing those origins exposes nothing that the JSON API
 * does not already serve with `Access-Control-Allow-Origin: *`.
 */
export function getAllowedOriginHostnames(request: Request): string[] {
  const host = new URL(request.url).hostname;
  const defaults = [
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
  ];
  if (host.endsWith('.pages.dev') || host.endsWith('.workers.dev')) {
    return [...defaults, host];
  }
  return defaults;
}

/**
 * Copies the shared CORS headers onto a response.
 *
 * Used for the Host/Origin rejection responses so a browser client can read the
 * 403 body instead of failing with an opaque CORS error.
 */
function withCorsHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(corsHeaders)) {
    headers.set(key, value);
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

interface McpPagesContext {
  request: Request;
  env?: { ASSETS?: { fetch: typeof fetch } } & RateLimitEnv;
  params?: { path?: string | string[] };
}

export const onRequestOptions = async (): Promise<Response> => {
  return new Response(null, { status: 204, headers: corsHeaders });
};

export const onRequestGet = async (context: McpPagesContext): Promise<Response> => {
  const request = context.request;
  const requestUrl = new URL(request.url);
  const pathParam = Array.isArray(context.params?.path)
    ? context.params.path.join('/')
    : String(context.params?.path ?? '');

  // Serve Server Card at /mcp/server-card (canonical SEP-2127 location)
  if (pathParam === 'server-card' || requestUrl.pathname.endsWith('/server-card')) {
    const card = MCP_SERVER_CARD;
    const body = JSON.stringify(card, null, 2);
    const etag = `"sc-${card.version}"`;
    const ifNoneMatch = request.headers.get('If-None-Match');
    if (ifNoneMatch === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ...corsHeaders,
          ETag: etag,
          'Cache-Control': 'public, max-age=3600',
        },
      });
    }
    const headers = new Headers(corsHeaders);
    headers.set('Content-Type', 'application/mcp-server-card+json; charset=utf-8');
    headers.set('Cache-Control', 'public, max-age=3600');
    headers.set('ETag', etag);
    return new Response(body, { status: 200, headers });
  }

  // Only human-readable GETs have language routes. MCP clients keep using /mcp.
  const acceptHeader = request.headers.get('Accept') || '';
  const landingPath = requestUrl.pathname.replace(/\/$/, '');
  const landingLanguage = landingPath === '/mcp' ? 'ja' : landingPath === '/mcp/en' ? 'en' : null;
  if (acceptHeader.includes('text/html') && landingLanguage) {
    const html = renderMcpLandingHtml(landingLanguage);
    const headers = applySecurityHeaders(new Headers(corsHeaders));
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Content-Language', landingLanguage);
    headers.set('Vary', 'Accept');
    headers.set('Cache-Control', 'public, max-age=3600');
    return new Response(html, { status: 200, headers });
  }

  // GET /mcp is handled by the MCP handler (returns 405 Method Not Allowed per MCP spec)
  const ctx: SumoServerContext = { env: context.env, request };
  const handler = createMcpHandler(() => createSumoMcpServer(ctx));
  const res = await handler.fetch(request);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(corsHeaders)) {
    headers.set(k, v);
  }
  return new Response(res.body, { status: res.status, headers });
};

export const onRequestHead = async (context: McpPagesContext): Promise<Response> => {
  const response = await onRequestGet(context);
  return new Response(null, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
};

export const onRequestPost = async (context: McpPagesContext): Promise<Response> => {
  const request = context.request;
  const allowedHosts = getAllowedHostnames(request);

  const hostValidation = hostHeaderValidationResponse(request, allowedHosts);
  if (hostValidation) return withCorsHeaders(hostValidation);

  const originValidation = originValidationResponse(request, getAllowedOriginHostnames(request));
  if (originValidation) return withCorsHeaders(originValidation);

  // Rejected Host/Origin requests never reach the limiter; only valid POSTs are counted.
  const rateLimit = await checkRateLimit(request, context.env);
  if (!rateLimit.allowed) return withCorsHeaders(rateLimitExceededResponse(rateLimit));

  const ctx: SumoServerContext = { env: context.env, request };
  const handler = createMcpHandler(() => createSumoMcpServer(ctx));
  const res = await handler.fetch(request);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(corsHeaders)) {
    headers.set(k, v);
  }
  return new Response(res.body, { status: res.status, headers });
};
