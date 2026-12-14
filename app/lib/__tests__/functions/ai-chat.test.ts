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

function makeStreamedRequest(chunks: Uint8Array[]): Request {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(chunk);
      controller.close();
    },
  });
  const init = { method: 'POST', body, duplex: 'half' };
  return new Request(ENDPOINT_URL, init);
}

function searchResult(chunks: unknown[] = []): Response {
  return Response.json({ success: true, result: { chunks } });
}

const defaultEnv: AiChatEnv = { MINIMAX_API_KEY: 'test-key' };
const privateEnv: AiChatEnv = {
  ...defaultEnv,
  AI_CHAT_SEARCH_MODE: 'cloudflare-binding',
  AI_CHAT_SEARCH: { autorag: () => ({ search: async () => ({ data: [] }) }) },
};

function bindingResult(text: string) {
  return { data: [{ filename: 'https://osada.us/rikishi/4227/', content: [{ type: 'text', text }] }] };
}

const previewHost = 'feat-chat-search-private-cutover.o-sumo.pages.dev';
const previewToken = 'test-only-user-token-01234567890123456789';
const lockedPreviewEnv: AiChatEnv = {
  ...privateEnv,
  AI_CHAT_PREVIEW_HOST: previewHost,
  AI_CHAT_PREVIEW_ACCESS_TOKEN: previewToken,
  AI_CHAT_PREVIEW_MINIMAX_KEY: 'preview-generation-test-key',
};

function makePreviewRequest(host: string, accessToken?: string): Request {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  return new Request(`https://${host}/api/ai-chat/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ messages: [{ role: 'user', content: '大の里の出身地は？' }] }),
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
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

    for (const invalid of ['{bad-json', null, 23, []]) {
      expect((await onRequestPost(contextFor(makePostRequest(invalid), env))).status).toBe(400);
    }

    const noUser = await onRequestPost(
      contextFor(makePostRequest({ messages: [{ role: 'assistant', content: 'hi' }] }), env),
    );
    expect(noUser.status).toBe(400);
  });

  it('rejects oversized bodies by declared length or actual bytes before any upstream call', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request(ENDPOINT_URL, {
      method: 'POST',
      headers: { 'Content-Length': '262145' },
      body: '{}',
    });
    expect((await onRequestPost(contextFor(request, defaultEnv))).status).toBe(413);
    const encoder = new TextEncoder();
    const text = 'あ'.repeat(44_000);
    const streamed = makeStreamedRequest([encoder.encode(text), encoder.encode(text)]);
    expect(streamed.headers.has('Content-Length')).toBe(false);
    expect((await onRequestPost(contextFor(streamed, defaultEnv))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a question over 2,000 characters without retrieving or generating', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const request = makePostRequest({ messages: [{ role: 'user', content: '𠮷'.repeat(2001) }] });
    const response = await onRequestPost(contextFor(request, defaultEnv));
    expect(response.status).toBe(400);
    expect(await response.text()).toContain('2,000');
    expect(fetchMock).not.toHaveBeenCalled();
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
        max_completion_tokens: number;
        reasoning_effort: string;
        stream: boolean;
        messages: Array<{ role: string; content: string }>;
      };
      expect(sentBody.model).toBe('MiniMax-M4');
      expect(sentBody.max_completion_tokens).toBe(2048);
      expect(sentBody.reasoning_effort).toBe('low');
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

  it('pins token-free retrieval to default/rebuilt and sends only the latest question', async () => {
    const source = 'Oonosato birthplace: Tsubata, Ishikawa.';
    const search = vi.fn(async () => bindingResult(source));
    const autorag = vi.fn(() => ({ search }));
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(makePostRequest({
      messages: [
        { role: 'user', content: 'Previous question' },
        { role: 'assistant', content: 'Previous reply' },
        { role: 'user', content: 'Where is Oonosato from?' },
      ],
      stream: false,
    }), {
      ...privateEnv,
      AI_CHAT_SEARCH: { autorag },
      AI_CHAT_SEARCH_URL: 'https://example.invalid/search',
    }));

    expect(response.status).toBe(200);
    expect(autorag).toHaveBeenCalledExactlyOnceWith('rebuilt');
    expect(search).toHaveBeenCalledExactlyOnceWith({
      query: 'Where is Oonosato from?', max_num_results: 5, rewrite_query: false, reranking: { enabled: false },
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [minimaxUrl, minimaxOptions] = fetchMock.mock.calls[0]!;
    expect(minimaxUrl).toBe('https://api.minimax.io/v1/chat/completions');
    expect(new Headers(minimaxOptions?.headers).get('authorization')).toBe('Bearer test-key');
    expect(minimaxOptions?.body).toContain(source);
  });

  it('limits the bound search query, excerpt count and excerpt length', async () => {
    const query = '𠮷'.repeat(520);
    const data = Array.from({ length: 6 }, (_, i) => ({
      filename: `record-${i + 1}`,
      content: [{ type: 'text', text: '相'.repeat(2400) + 'too long' }],
    }));
    const search = vi.fn(async () => ({ data }));
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(makePostRequest({
      messages: [{ role: 'user', content: query }],
      stream: false,
    }), { ...privateEnv, AI_CHAT_SEARCH: { autorag: () => ({ search }) } }));

    expect(response.status).toBe(200);
    expect(search).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ query: '𠮷'.repeat(500) }));
    const prompt = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)).messages[1].content;
    expect(prompt).toContain('record-5');
    expect(prompt).not.toContain('record-6');
    expect(prompt).not.toContain('too long');
  });

  it.each([
    { AI_CHAT_SEARCH: undefined },
    { AI_CHAT_SEARCH_MODE: 'cloudflare-rest' },
    { AI_CHAT_SEARCH_MODE: 'misspelled-mode' },
  ])('does not call either provider with invalid private search config: %j', async (override) => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(
      makePostRequest({ messages: [{ role: 'user', content: '大の里は？' }] }),
      { ...privateEnv, ...override },
    ));
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ['invalid response', () => ({ data: {} })],
    ['empty response', () => ({ data: [{ content: [{ type: 'text', text: '  ' }] }] })],
    ['missing results', () => ({ data: [] })],
    ['binding error', () => { throw new Error('private search error detail'); }],
  ] as const)('does not fall back to public search or call MiniMax after a private search %s', async (_, failure) => {
    const search = vi.fn(async () => failure());
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(
      makePostRequest({ messages: [{ role: 'user', content: '大の里は？' }] }),
      { ...privateEnv, AI_CHAT_SEARCH: { autorag: () => ({ search }) } },
    ));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('private search error detail');
    expect(search).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the public override available for rollback without forwarding a token', async () => {
    const publicSearchUrl = 'https://example.invalid/rollback-search';
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => searchResult())
      .mockImplementationOnce(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(
      makePostRequest({ messages: [{ role: 'user', content: '大の里は？' }], stream: false }),
      { ...privateEnv, AI_CHAT_SEARCH_MODE: 'public', AI_CHAT_SEARCH_URL: publicSearchUrl },
    ));
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[0]?.[0]).toBe(publicSearchUrl);
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).has('authorization')).toBe(false);
  });

  it.each([undefined, 'unauthorized-user-token-1234567890123456'])(
    'rejects an unauthorized visitor to the shared Preview before any billable calls',
    async (token) => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);
      const autorag = vi.fn(() => ({ search: async () => bindingResult('Never used') }));
      const response = await onRequestPost(contextFor(makePreviewRequest(previewHost, token), {
        ...lockedPreviewEnv, AI_CHAT_SEARCH: { autorag },
      }));
      expect(response.status).toBe(401);
      expect(response.headers.get('WWW-Authenticate')).toContain('Bearer');
      expect(autorag).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it.each([privateEnv, { ...lockedPreviewEnv, AI_CHAT_SEARCH_MODE: 'public' }])(
    'fails closed when Preview auth is incomplete or the search backend is wrong',
    async (env) => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal('fetch', fetchMock);
      const response = await onRequestPost(contextFor(makePreviewRequest(previewHost, previewToken), env));
      expect(response.status).toBe(503);
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it('does not use the Preview token or generation key on a different Preview URL', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(
      makePreviewRequest('aabbccdd.o-sumo.pages.dev', previewToken),
      lockedPreviewEnv,
    ));
    expect(response.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('streams an authorized Preview answer using only the Preview generation credential', async () => {
    const answer = 'data: {"choices":[{"index":0,"delta":{"content":"石川県津幡町です。"}}]}\n\ndata: [DONE]\n\n';
    const search = vi.fn(async () => bindingResult('出身地：石川県津幡町'));
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => new Response(answer, { headers: { 'Content-Type': 'text/event-stream' } }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(makePreviewRequest(previewHost, previewToken), {
      ...lockedPreviewEnv, AI_CHAT_SEARCH: { autorag: () => ({ search }) },
    }));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe(answer);
    expect(search).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe('Bearer preview-generation-test-key');
    expect(fetchMock.mock.calls[0]?.[1]?.body).toContain('出身地：石川県津幡町');
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain(previewToken);
  });

  it('does not expose diagnostics from the generation provider', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => new Response('provider diagnostic', { status: 403 })));
    const response = await onRequestPost(contextFor(makePreviewRequest(previewHost, previewToken), {
      ...lockedPreviewEnv, AI_CHAT_SEARCH: { autorag: () => ({ search: async () => bindingResult('出身地：石川県津幡町') }) },
    }));
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('provider diagnostic');
  });

  it('reports only the retrieval stage to the authorized Preview tester', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    const search = vi.fn(async () => { throw new Error('private provider body should not escape'); });
    const AI_CHAT_SEARCH = { autorag: () => ({ search }) };
    const preview = await onRequestPost(contextFor(makePreviewRequest(previewHost, previewToken), {
      ...lockedPreviewEnv, AI_CHAT_SEARCH,
    }));
    expect(preview.status).toBe(502);
    expect(await preview.json()).toEqual({
      error: {
        message: 'Archive search is temporarily unavailable.',
        retrieval: { stage: 'binding' },
      },
    });
    const production = await onRequestPost(contextFor(makePostRequest({
      messages: [{ role: 'user', content: '大の里は？' }],
    }), { ...privateEnv, AI_CHAT_SEARCH }));
    expect(production.status).toBe(502);
    expect(await production.json()).toEqual({ error: { message: 'Archive search is temporarily unavailable.' } });
    expect(search).toHaveBeenCalledTimes(2);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps production on its existing generation key without requiring Preview auth', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => searchResult())
      .mockImplementationOnce(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestPost(contextFor(makePostRequest({
      messages: [{ role: 'user', content: '大の里は？' }], stream: false,
    }), { ...lockedPreviewEnv, AI_CHAT_SEARCH_MODE: 'public' }));
    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('https://ask.osada.us/search');
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).get('Authorization')).toBe('Bearer test-key');
  });

  it('only searches the latest question and only forwards the first five capped documents', async () => {
    const question = '𠮷'.repeat(2000);
    const chunks = Array.from({ length: 10 }, (_, index) => ({
      text: index === 0 ? '𠮷'.repeat(2400) + 'trimmed excerpt' : 'Public source ' + (index + 1),
      item: { metadata: { title: index === 0 ? '本'.repeat(160) + 'trimmed title' : 'Title ' + (index + 1) } },
    }));
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => searchResult(chunks))
      .mockImplementationOnce(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);

    const raw = new TextEncoder().encode(JSON.stringify({
      messages: [
        { role: 'user', content: 'Older question, not a search term' },
        { role: 'assistant', content: 'Earlier reply' },
        { role: 'user', content: question },
      ],
      stream: false,
    }));
    const firstWideByte = raw.indexOf(0xf0);
    expect(firstWideByte).toBeGreaterThan(0);
    // Split within a UTF-8 character to exercise incremental decoding.
    const request = makeStreamedRequest([raw.slice(0, firstWideByte + 1), raw.slice(firstWideByte + 1)]);
    const response = await onRequestPost(contextFor(request, defaultEnv));
    expect(response.status).toBe(200);

    const [search, upstream] = fetchMock.mock.calls;
    expect(JSON.parse(String(search[1]?.body))).toEqual({
      query: '𠮷'.repeat(500),
      ai_search_options: { retrieval: { retrieval_type: 'hybrid', max_num_results: 5 } },
    });
    const sent = JSON.parse(String(upstream[1]?.body));
    expect(sent.messages[1].content).toContain('5 relevant documents');
    expect(sent.messages[1].content.match(/<document name=/g)).toHaveLength(5);
    expect(sent.messages[1].content).toContain('Public source 5');
    expect(sent.messages[1].content).not.toContain('Public source 6');
    expect(sent.messages[1].content).not.toContain('trimmed');
    expect(sent.messages[2].content).toBe('Older question, not a search term');
    expect(sent.messages.at(-1).content).toBe(question);
  });

  it('keeps at most ten relevant messages in chronological order', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => searchResult())
      .mockImplementationOnce(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const messages = Array.from({ length: 11 }, (_, i) => ({
      role: i % 2 ? 'assistant' : 'user',
      content: 'Message ' + i,
    }));
    messages.push({ role: 'system', content: 'Not a conversation message' });
    expect((await onRequestPost(contextFor(makePostRequest({ messages, stream: false }), defaultEnv))).status).toBe(200);
    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(body.messages.slice(2)).toEqual(messages.slice(1, 11));
  });

  it('trims past messages to the conversation budget without dropping the latest question', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => searchResult())
      .mockImplementationOnce(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const messages = [
      { role: 'user', content: 'Outside the remaining budget' },
      { role: 'assistant', content: 'A'.repeat(4500) },
      { role: 'user', content: 'B'.repeat(4500) },
      { role: 'assistant', content: 'C'.repeat(4500) },
      { role: 'user', content: 'D'.repeat(2000) },
    ];
    const response = await onRequestPost(contextFor(makePostRequest({ messages, stream: false }), defaultEnv));
    expect(response.status).toBe(200);

    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(body.messages.slice(2)).toEqual([
      { role: 'assistant', content: 'A'.repeat(2000) },
      { role: 'user', content: 'B'.repeat(4000) },
      { role: 'assistant', content: 'C'.repeat(4000) },
      messages.at(-1),
    ]);
  });

  it.each([
    [{ max_tokens: 20_000 }, 2048],
    [{ max_completion_tokens: 20_000, max_tokens: 500 }, 500],
    [{ max_completion_tokens: 600 }, 600],
    [{ max_completion_tokens: 0, max_tokens: 1.5 }, 2048],
  ])('enforces the generation limit for %j', async (limits, expected) => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => searchResult())
      .mockImplementationOnce(async () => Response.json({ choices: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const request = makePostRequest({ messages: [{ role: 'user', content: '質問' }], stream: false, ...limits });
    expect((await onRequestPost(contextFor(request, defaultEnv))).status).toBe(200);
    const body = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body));
    expect(body.max_completion_tokens).toBe(expected);
    expect(body).not.toHaveProperty('max_tokens');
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
      const sentBody = JSON.parse(String(init?.body));
      expect(sentBody.max_completion_tokens).toBe(2048);
      expect(sentBody.messages[1].content).toContain('archive search is unavailable');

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
