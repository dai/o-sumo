import { describe, expect, it } from 'vitest';
import {
  appendSourcesToJson,
  appendSourcesToStream,
  archiveSourceMarkdown,
  archiveSourceUrl,
} from '../../../../functions/lib/ai-chat-sources';

const profile = 'https://osada.us/rikishi/4227/';
const links = archiveSourceMarkdown([{ url: profile }]);

function splitUtf8(text: string) {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
}

describe('chat source links', () => {
  it('builds one canonical link per retrieved o-sumo page and strips query strings', () => {
    expect(archiveSourceMarkdown([
      { url: profile + '?utm_source=test#top' },
      { url: '/rikishi/4227/' },
      { url: 'https://somewhere.example/rikishi/4227/' },
    ])).toBe(links);
    expect(links).toContain('[osada.us/rikishi/4227/](https://osada.us/rikishi/4227/)');
  });

  it.each([
    'javascript:alert(1)',
    '//osada.us.example/rikishi/4227/',
    'https://osada.us.example/rikishi/4227/',
    'https://osada.us@evil.example/rikishi/4227/',
    'https://secret@osada.us/rikishi/4227/',
    'https://osada.us:444/rikishi/4227/',
    'https://osada.us/my-rikishi/',
    'https://osada.us/api/private',
    '/rikishi/42%29',
  ])('rejects unsafe or non-archive source paths: %s', (url) => {
    expect(archiveSourceUrl(url)).toBeUndefined();
  });

  it('uses the same links for JSON replies but not errors or empty completions', () => {
    const raw = JSON.stringify({ choices: [{ message: { content: '回答です。' } }] });
    expect(JSON.parse(appendSourcesToJson(raw, links)).choices[0].message.content).toBe('回答です。' + links);
    const noAnswer = JSON.stringify({ choices: [{ message: { content: '  ' } }] });
    expect(appendSourcesToJson(noAnswer, links)).toBe(noAnswer);
  });

  it('inserts exactly one link delta before DONE, even when UTF-8 and CRLF split across chunks', async () => {
    const content = 'data: {"choices":[{"delta":{"content":"回答です。"}}]}\r\n\r\n';
    const done = 'data: [DONE]\r\n\r\n';
    const result = await new Response(appendSourcesToStream(splitUtf8(content + done), links)).text();
    expect(result.startsWith(content)).toBe(true);
    expect(result.endsWith(done)).toBe(true);
    expect(result.split(profile)).toHaveLength(2);
    expect(result.indexOf(profile)).toBeLessThan(result.indexOf('[DONE]'));
  });

  it('does not claim sources when the provider sends no answer or an error', async () => {
    for (const raw of [
      'data: [DONE]\n\n',
      'data: {"choices":[{"delta":{"content":"A partial answer"}}]}\n\ndata: {"error":"generation failed"}\n\ndata: [DONE]\n\n',
    ]) {
      const result = await new Response(appendSourcesToStream(splitUtf8(raw), links)).text();
      expect(result).toBe(raw);
    }
  });
});
