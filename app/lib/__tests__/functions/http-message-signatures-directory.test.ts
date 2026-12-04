import { beforeAll, describe, expect, it } from 'vitest';
import { onRequestGet } from '../../../../functions/.well-known/http-message-signatures-directory';
import { jwkThumbprint } from '../../../lib/web-bot-auth/rfc9421';

const DIRECTORY_URL = 'https://osada.us/.well-known/http-message-signatures-directory';
const AUTHORITY = 'osada.us';

interface ExportedKeypair {
  privateJwk: JsonWebKey;
  publicJwk: JsonWebKey;
}

async function generateKeypair(): Promise<ExportedKeypair> {
  // The DOM lib types Ed25519 as an algorithm without a key-pair overload.
  const keypair = (await crypto.subtle.generateKey(
    { name: 'Ed25519' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  return {
    privateJwk: (await crypto.subtle.exportKey('jwk', keypair.privateKey)) as JsonWebKey,
    publicJwk: (await crypto.subtle.exportKey('jwk', keypair.publicKey)) as JsonWebKey,
  };
}

function callDirectory(env: Record<string, unknown>): Promise<Response> {
  return onRequestGet({ request: new Request(DIRECTORY_URL), env });
}

async function verifyDirectorySignature(response: Response, publicX: string): Promise<boolean> {
  const signatureInput = response.headers.get('Signature-Input');
  const signature = response.headers.get('Signature');
  expect(signatureInput).toBeTruthy();
  expect(signature).toBeTruthy();
  const signatureParams = (signatureInput as string).replace(/^sig1=/u, '');
  const signatureValue = (signature as string).match(/^sig1=:([A-Za-z0-9_-]+):$/u)?.[1];
  expect(signatureValue).toBeTruthy();

  const signatureBase = [
    `"@authority": ${AUTHORITY}`,
    `"@signature-params": ${signatureParams}`,
  ].join('\n');
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: 'OKP', crv: 'Ed25519', x: publicX },
    { name: 'Ed25519' },
    false,
    ['verify'],
  );
  return crypto.subtle.verify(
    'Ed25519',
    key,
    Buffer.from(signatureValue as string, 'base64url'),
    new TextEncoder().encode(signatureBase),
  );
}

describe('http-message-signatures-directory function', () => {
  let keypair: ExportedKeypair;
  let otherKeypair: ExportedKeypair;

  beforeAll(async () => {
    keypair = await generateKeypair();
    otherKeypair = await generateKeypair();
  });

  it('returns 200 with the http-message-signatures-directory content type', async () => {
    const response = await callDirectory({ WEB_BOT_AUTH_PRIVATE_JWK: JSON.stringify(keypair.privateJwk) });
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe(
      'application/http-message-signatures-directory+json',
    );
  });

  it('includes Signature and Signature-Input headers (RFC 9421)', async () => {
    const response = await callDirectory({ WEB_BOT_AUTH_PRIVATE_JWK: JSON.stringify(keypair.privateJwk) });
    const signatureInput = response.headers.get('Signature-Input');
    expect(response.headers.get('Signature')).toBeTruthy();
    expect(signatureInput).toBeTruthy();
    // Signature-Input should reference the http-message-signatures-directory tag.
    expect(signatureInput).toContain('http-message-signatures-directory');
  });

  it('publishes the public half of the secret with a matching kid thumbprint', async () => {
    const response = await callDirectory({ WEB_BOT_AUTH_PRIVATE_JWK: JSON.stringify(keypair.privateJwk) });
    const body = (await response.json()) as { keys: Array<{ kty: string; crv: string; kid?: string; x?: string }> };
    expect(body.keys).toHaveLength(1);
    const [published] = body.keys;
    expect(published.kty).toBe('OKP');
    expect(published.crv).toBe('Ed25519');
    expect(published.x).toBe(keypair.privateJwk.x);
    expect(published.kid).toBe(
      await jwkThumbprint({ kty: 'OKP', crv: 'Ed25519', x: keypair.privateJwk.x as string }),
    );
    // The signature must be advertised under the published kid.
    expect(response.headers.get('Signature-Input')).toContain(`keyid="${published.kid}"`);
  });

  it('never exposes the private key in the body or headers', async () => {
    const response = await callDirectory({ WEB_BOT_AUTH_PRIVATE_JWK: JSON.stringify(keypair.privateJwk) });
    const body = await response.text();
    expect(body).not.toContain(keypair.privateJwk.d as string);
    for (const [, value] of response.headers) {
      expect(value).not.toContain(keypair.privateJwk.d as string);
    }
  });

  it('signs the response so that it verifies against the published key', async () => {
    const response = await callDirectory({ WEB_BOT_AUTH_PRIVATE_JWK: JSON.stringify(keypair.privateJwk) });
    expect(await verifyDirectorySignature(response, keypair.privateJwk.x as string)).toBe(true);
  });

  it('returns 503 when the secret is not configured', async () => {
    const response = await callDirectory({});
    expect(response.status).toBe(503);
    expect(response.headers.get('Signature')).toBeNull();
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 503 when the secret is not valid JSON', async () => {
    const response = await callDirectory({ WEB_BOT_AUTH_PRIVATE_JWK: 'not-json' });
    expect(response.status).toBe(503);
  });

  it('returns 503 when the secret is not an Ed25519 private JWK', async () => {
    const response = await callDirectory({
      WEB_BOT_AUTH_PRIVATE_JWK: JSON.stringify({ kty: 'RSA', n: 'abc', e: 'AQAB' }),
    });
    expect(response.status).toBe(503);
  });

  it('returns 503 when the public and private halves do not match', async () => {
    const mismatched = { ...keypair.privateJwk, x: otherKeypair.privateJwk.x };
    const response = await callDirectory({ WEB_BOT_AUTH_PRIVATE_JWK: JSON.stringify(mismatched) });
    expect(response.status).toBe(503);
    expect(response.headers.get('Signature')).toBeNull();
  });
});
