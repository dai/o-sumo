import { describe, expect, it } from 'vitest';
import {
  onRequest,
  onRequestGet,
  type OpenAiAppsChallengeEnv,
} from '../../../../functions/.well-known/openai-apps-challenge';

const CHALLENGE_URL = 'https://osada.us/.well-known/openai-apps-challenge';
const TOKEN = 'openai-apps-challenge-9f2c1b7e4a6d8035';

type ChallengeContext = Parameters<typeof onRequest>[0];

function contextFor(request: Request, env: OpenAiAppsChallengeEnv): ChallengeContext {
  return { request, env } as unknown as ChallengeContext;
}

async function callGet(env: OpenAiAppsChallengeEnv): Promise<Response> {
  return await onRequestGet(contextFor(new Request(CHALLENGE_URL), env));
}

async function callMethod(method: string, env: OpenAiAppsChallengeEnv): Promise<Response> {
  return await onRequest(contextFor(new Request(CHALLENGE_URL, { method }), env));
}

describe('openai-apps-challenge function', () => {
  it('returns the secret token verbatim as text/plain', async () => {
    const response = await callGet({ OPENAI_APPS_CHALLENGE: TOKEN });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    await expect(response.text()).resolves.toBe(TOKEN);
  });

  it('never lets the token be cached', async () => {
    const response = await callGet({ OPENAI_APPS_CHALLENGE: TOKEN });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 404 when the secret is not configured', async () => {
    const response = await callGet({});
    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    await expect(response.text()).resolves.not.toContain(TOKEN);
  });

  it('returns 404 when the secret is blank', async () => {
    const response = await callGet({ OPENAI_APPS_CHALLENGE: '   ' });
    expect(response.status).toBe(404);
  });

  it('rejects POST with 405 and an Allow header', async () => {
    const response = await callMethod('POST', { OPENAI_APPS_CHALLENGE: TOKEN });
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toContain('GET');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('rejects PUT with 405 even when the secret is configured', async () => {
    const response = await callMethod('PUT', { OPENAI_APPS_CHALLENGE: TOKEN });
    expect(response.status).toBe(405);
  });

  it('serves GET through the catch-all handler too', async () => {
    const response = await callMethod('GET', { OPENAI_APPS_CHALLENGE: TOKEN });
    expect(response.status).toBe(200);
    await expect(response.text()).resolves.toBe(TOKEN);
  });
});
