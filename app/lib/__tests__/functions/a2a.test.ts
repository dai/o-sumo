import { describe, expect, it } from 'vitest';
import { onRequestPost } from '../../../../functions/a2a/[[path]]';

function postRequest(body: string): Request {
  return new Request('https://osada.us/a2a', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
}

describe('A2A JSON-RPC endpoint', () => {
  it('rejects a request body larger than the limit with 413', async () => {
    const response = await onRequestPost({
      request: postRequest('x'.repeat(64 * 1024 + 1)),
    });

    expect(response.status).toBe(413);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    const payload = await response.json() as { error?: { code?: number; message?: string } };
    expect(payload.error?.code).toBe(-32600);
    expect(payload.error?.message).toBe('Request body too large');
  });

  it('keeps returning Method not found for valid JSON-RPC requests', async () => {
    const response = await onRequestPost({
      request: postRequest(JSON.stringify({
        jsonrpc: '2.0',
        id: 'test',
        method: 'unsupported',
      })),
    });

    expect(response.status).toBe(200);
    const payload = await response.json() as { id?: string; error?: { code?: number } };
    expect(payload.id).toBe('test');
    expect(payload.error?.code).toBe(-32601);
  });
});
