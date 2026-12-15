const ARCHIVE_ORIGIN = 'https://osada.us';
const ARCHIVE_PAGE = /^\/(?:[a-z0-9][a-z0-9-]*\/)*(?:[a-z0-9][a-z0-9-]*\/?)?$/i;
const PRIVATE_PREFIX = /^\/(?:api|auth|mcp|my-rikishi|signin|login|cdn-cgi)(?:\/|$)/i;

export function archiveSourceUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 512 || /[\\\s]/.test(value)) return undefined;
  if (!value.startsWith('https://') && (!value.startsWith('/') || value.startsWith('//'))) return undefined;
  try {
    const url = new URL(value, ARCHIVE_ORIGIN);
    if (url.origin !== ARCHIVE_ORIGIN || url.username || url.password ||
        !ARCHIVE_PAGE.test(url.pathname) || PRIVATE_PREFIX.test(url.pathname)) return undefined;
    return ARCHIVE_ORIGIN + url.pathname;
  } catch {
    return undefined;
  }
}

export function archiveSourceMarkdown(documents: Array<{ url?: string }>): string {
  const urls = [...new Set(documents.map((document) => archiveSourceUrl(document.url)).filter((url): url is string => Boolean(url)))];
  if (!urls.length) return '';
  return '\n\n**参照ページ / Retrieved pages**\n' + urls
    .map((url) => '- [' + url.slice('https://'.length) + '](' + url + ')')
    .join('\n') + '\n';
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined;
}

export function appendSourcesToJson(raw: string, sources: string): string {
  if (!sources) return raw;
  try {
    const payload = record(JSON.parse(raw));
    if (!payload || payload.error || !Array.isArray(payload.choices)) return raw;
    const message = record(record(payload.choices[0])?.message);
    if (!message || typeof message.content !== 'string' || !message.content.trim()) return raw;
    message.content += sources;
    return JSON.stringify(payload);
  } catch {
    return raw;
  }
}

// The installed chat snippet consumes SSE content deltas, not native RAG chunk events.
// Keep original frames intact and add server-validated links before successful completion.
export function appendSourcesToStream(body: ReadableStream<Uint8Array>, sources: string): ReadableStream<Uint8Array> {
  if (!sources) return body;
  const extra = 'data: ' + JSON.stringify({ choices: [{ index: 0, delta: { content: sources } }] }) + '\n\n';
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  let sawAnswer = false;
  let canAppend = true;
  function emit(frame: string, controller: TransformStreamDefaultController<Uint8Array>) {
    const data = frame.split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).replace(/^ /, '')).join('\n');
    if (data === '[DONE]') {
      if (canAppend && sawAnswer) controller.enqueue(encoder.encode(extra));
      canAppend = false;
    } else if (data && canAppend) {
      try {
        const payload = record(JSON.parse(data));
        if (payload?.error) canAppend = false;
        const first = Array.isArray(payload?.choices) ? record(payload.choices[0]) : undefined;
        const content = record(first?.delta)?.content;
        sawAnswer ||= typeof content === 'string' && Boolean(content.trim());
      } catch {
        // Forward unrecognized frames as-is.
      }
    }
    controller.enqueue(encoder.encode(frame));
  }
  const forward = (chunk: string, controller: TransformStreamDefaultController<Uint8Array>) => {
    buffer += chunk;
    let separator: RegExpExecArray | null;
    while ((separator = /\r?\n\r?\n/.exec(buffer))) {
      const end = separator.index + separator[0].length;
      emit(buffer.slice(0, end), controller);
      buffer = buffer.slice(end);
    }
    if ((!canAppend && buffer) || buffer.length > 65_536) {
      canAppend = false;
      controller.enqueue(encoder.encode(buffer));
      buffer = '';
    }
  };
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      forward(decoder.decode(chunk, { stream: true }), controller);
    },
    flush(controller) {
      forward(decoder.decode(), controller);
      if (buffer) emit(buffer, controller);
    },
  }));
}
