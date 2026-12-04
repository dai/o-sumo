import { describe, expect, it } from 'vitest';
import { onRequest, onRequestGet } from '../../../../functions/api/v1';

describe('/api/v1 GET function', () => {
  it('returns 402 Payment Required with a valid x402 v2 payload', async () => {
    const request = new Request('https://osada.us/api/v1');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const context: any = { request, env: {} };
    const response = await onRequestGet(context);
    expect(response.status).toBe(402);
    expect(response.statusText).toBe('Payment Required');
    const contentType = response.headers.get('Content-Type') ?? '';
    expect(contentType).toContain('application/json');

    const paymentRequiredHeader = response.headers.get('Payment-Required');
    expect(paymentRequiredHeader).toBeTruthy();

    const body = (await response.json()) as any;
    expect(body.x402Version).toBe(2);
    expect(body.error).toBe('Payment required');
    expect(body.resource.url).toBe('https://osada.us/api/v1');
    expect(Array.isArray(body.accepts)).toBe(true);
    expect(body.accepts[0].scheme).toBe('exact');
    expect(body.accepts[0].network).toBe('eip155:8453');
    expect(body.extensions.bazaar).toBeDefined();
    expect(body.extensions.bazaar.info.input.method).toBe('GET');
  });

  it('still returns 402 when a payment header is present, because payments are not verified', async () => {
    const request = new Request('https://osada.us/api/v1', {
      headers: {
        'PAYMENT-SIGNATURE': 'dummy-signature',
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const context: any = { request, env: {} };
    const response = await onRequestGet(context);
    expect(response.status).toBe(402);
    const body = (await response.json()) as { x402Version: number; error: string };
    expect(body.x402Version).toBe(2);
    expect(body.error).toBe('Payment required');
  });

  it('advertises the v1 directory as Bazaar example output only', async () => {
    const request = new Request('https://osada.us/api/v1');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const context: any = { request, env: {} };
    const response = await onRequestGet(context);
    const body = (await response.json()) as {
      extensions: { bazaar: { info: { output: { example: { name: string; resources: Array<{ path: string }> } } } } };
    };
    const example = body.extensions.bazaar.info.output.example;
    expect(example.name).toBe('o-sumo public API v1');
    const paths = example.resources.map((resource) => resource.path);
    expect(paths).toContain('/api/v1/banzuke.json');
    expect(paths).toContain('/api/v1/torikumi.json');
    expect(paths).toContain('/api/v1/rikishi.json');
    expect(paths).toContain('/api/v1/gyoji.json');
    expect(paths).toContain('/api/v1/yobidashi.json');
  });

  it('onRequest is identical to onRequestGet', () => {
    expect(onRequest).toBe(onRequestGet);
  });
});