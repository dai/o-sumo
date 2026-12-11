import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  onRequest,
  onRequestPost,
  type AiChatEnv,
} from '../../../../functions/api/ai-chat/chat/completions';

const ENDPOINT_URL = 'https://osada.us/api/ai-chat/chat/completions';

type ChatContext = Parameters<typeof onRequestPost>[0];

function contextFor(request: Request, env: AiChatEnv): ChatContext {
  return { request, env } as unknown as ChatContext;
}

function makePostRequest(body: unknown): Request {
  return new Request(ENDPOINT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ai-chat completions function', () => {
  it('returns 503 when MINIMAX_API_KEY is missing', async () => {
    const response = await onRequestPost(
      contextFor(makePostRequest({ messages: [{ role: 'user', content: '大の里は？' }] }), {}),
    );
    expect(response.status).toBe(503);
    const json = (await response.json()) as { error?: { message?: string } };
    expect(json.error?.message).toContain('MINIMAX_API_KEY');
  });

  it('returns 400 for invalid JSON or missing user message', async () => {
    const env: AiChatEnv = { MINIMAX_API_KEY: 'test-key' };

    const invalidJson = await onRequestPost(contextFor(makePostRequest('{bad-json'), env));
    expect(invalidJson.status).toBe(400);

    const noUser = await onRequestPost(
      contextFor(makePostRequest({ messages: [{ role: 'assistant', content: 'hi' }] }), env),
    );
    expect(noUser.status).toBe(400);
  });

  it('handles OPTIONS with 204 and rejects GET with 405', async () => {
    const optionsRes = await onRequest(
      contextFor(new Request(ENDPOINT_URL, { method: 'OPTIONS' }), {}),
    );
    expect(optionsRes.status).toBe(204);
    expect(optionsRes.headers.get('Access-Control-Allow-Methods')).toContain('POST');

    const getRes = await onRequest(
      contextFor(new Request(ENDPOINT_URL, { method: 'GET' }), {}),
    );
    expect(getRes.status).toBe(405);
    expect(getRes.headers.get('Allow')).toContain('POST');
  });

  it('retrieves search chunks and forwards non-streaming completion to MiniMax-M4', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://ask.osada.us/search') {
        return new Response(
          JSON.stringify({
            success: true,
            result: {
              chunks: [
                {
                  text: '出身地\n石川県河北郡津幡町',
                  item: {
                    key: 'https://osada.us/rikishi/4227/',
                    metadata: { title: '大の里 | 力士プロフィール | o-sumo' },
                  },
                },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      expect(url).toBe('https://api.minimax.io/v1/chat/completions');
      const headers = init?.headers as Record<string, string>;
      expect(headers.Authorization).toBe('Bearer minimax-secret');
      const sentBody = JSON.parse(String(init?.body)) as {
        model: string;
        stream: boolean;
        messages: Array<{ role: string; content: string }>;
      };
      expect(sentBody.model).toBe('MiniMax-M4');
      expect(sentBody.stream).toBe(false);
      expect(sentBody.messages.some((m) => m.content.includes('石川県河北郡津幡町'))).toBe(true);

      return new Response(
        JSON.stringify({
          id: 'chatcmpl-1',
          choices: [{ index: 0, message: { role: 'assistant', content: '石川県河北郡津幡町です。' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestPost(
      contextFor(
        makePostRequest({
          messages: [{ role: 'user', content: '大の里の出身地は？' }],
          stream: false,
        }),
        { MINIMAX_API_KEY: 'minimax-secret' },
      ),
    );

    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    expect(payload.choices[0]?.message.content).toBe('石川県河北郡津幡町です。');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('streams SSE and sends cf-aig-authorization when custom AI Gateway URL is configured', async () => {
    const gatewayUrl =
      'https://gateway.ai.cloudflare.com/v1/acc/default/custom-MiniMax-M4/v1/chat/completions';
    const encoder = new TextEncoder();

    const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://ask.osada.us/search') {
        // Simulate search failure; chat should still continue gracefully.
        return new Response('search unavailable', { status: 503 });
      }

      expect(url).toBe(gatewayUrl);
      const headers = init?.headers as Record<string, string>;
      expect(headers['cf-aig-authorization']).toBe('Bearer aig-token');

      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode('data: {"choices":[{"delta":{"content":"こんにちは"}}]}\n\n'),
          );
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestPost(
      contextFor(
        makePostRequest({
          messages: [{ role: 'user', content: 'こんにちは' }],
          stream: true,
        }),
        {
          MINIMAX_API_KEY: 'minimax-secret',
          AI_CHAT_UPSTREAM_URL: gatewayUrl,
          CF_AIG_TOKEN: 'aig-token',
        },
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('text/event-stream');
    const bodyText = await response.text();
    expect(bodyText).toContain('こんにちは');
    expect(bodyText).toContain('[DONE]');
  });

  it('returns 502 when upstream provider returns an error status', async () => {
    const fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url === 'https://ask.osada.us/search') {
        return new Response(JSON.stringify({ success: true, result: { chunks: [] } }), {
          status: 200,
        });
      }
      return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestPost(
      contextFor(
        makePostRequest({
          messages: [{ role: 'user', content: 'test' }],
          stream: false,
        }),
        { MINIMAX_API_KEY: 'bad-key' },
      ),
    );

    expect(response.status).toBe(502);
    const json = (await response.json()) as { error?: { message?: string } };
    expect(json.error?.message).toContain('401');
  });
});
