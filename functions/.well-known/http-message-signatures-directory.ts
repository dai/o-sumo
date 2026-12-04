/**
 * Cloudflare Pages Function that serves
 * `/.well-known/http-message-signatures-directory`.
 *
 * Implements draft-meunier-http-message-signatures-directory-03:
 *   - Body: a JSON Web Key Set containing at least one Ed25519 public key
 *   - Content-Type: application/http-message-signatures-directory+json
 *   - Headers: dynamically computed `Signature` and `Signature-Input`
 *     proving the operator controls the private key (RFC 9421
 *     HTTP Message Signatures over `@authority`).
 *
 * The Ed25519 private JWK is read from the `WEB_BOT_AUTH_PRIVATE_JWK`
 * Pages secret (a JSON string) and never lives in the repository. The
 * public JWK and its `kid` thumbprint are derived from the secret at
 * request time, so the published key cannot drift from the signing key.
 * To rotate the key, run `scripts/generate_web_bot_auth_keys.mjs` and
 * update the secret; the `kid` in the JWKS changes, which signals key
 * rotation to verifiers.
 *
 * The RFC 9421 signature-base / parameters / base64url primitives live
 * in `app/lib/web-bot-auth/rfc9421.ts` so the SPA client signer and
 * this server function stay in lock-step.
 */

import {
  base64UrlEncode,
  buildSignatureBase,
  buildSignatureParams,
  formatSignatureHeader,
  formatSignatureInputHeader,
  jwkThumbprint,
} from '../../app/lib/web-bot-auth/rfc9421';

const DIRECTORY_CONTENT_TYPE = 'application/http-message-signatures-directory+json';
const SIGNATURE_TAG = 'http-message-signatures-directory';
const SIGNATURE_WINDOW_SECONDS = 60;

interface WebBotAuthEnv {
  WEB_BOT_AUTH_PRIVATE_JWK?: string;
}

interface Ed25519PrivateJwk {
  kty: 'OKP';
  crv: 'Ed25519';
  d: string;
  x: string;
}

interface Ed25519PublicJwk {
  kty: 'OKP';
  crv: 'Ed25519';
  alg: 'EdDSA';
  use: 'sig';
  x: string;
  kid: string;
}

function randomNonce(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

/**
 * The signing identity is unavailable (secret unset, malformed, or the
 * public and private halves do not match). Serve an explicit error
 * rather than an unsigned directory.
 */
function keyUnavailable(): Response {
  return new Response(JSON.stringify({ error: 'web-bot-auth-key-unavailable' }), {
    status: 503,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  });
}

/**
 * Parse and validate the secret. Only the members Web Crypto needs are
 * kept so stray `key_ops` / `ext` / `alg` values cannot break import.
 */
function parsePrivateJwk(raw: unknown): Ed25519PrivateJwk | null {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const jwk = parsed as Record<string, unknown>;
  if (jwk.kty !== 'OKP' || jwk.crv !== 'Ed25519') {
    return null;
  }
  if (typeof jwk.d !== 'string' || jwk.d === '') {
    return null;
  }
  if (typeof jwk.x !== 'string' || jwk.x === '') {
    return null;
  }
  return { kty: 'OKP', crv: 'Ed25519', d: jwk.d, x: jwk.x };
}

async function signEd25519(privateJwk: Ed25519PrivateJwk, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: privateJwk.kty, crv: privateJwk.crv, d: privateJwk.d, x: privateJwk.x },
    { name: 'Ed25519' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('Ed25519', key, new TextEncoder().encode(message));
}

async function verifyEd25519(
  publicJwk: Ed25519PublicJwk,
  signature: ArrayBuffer,
  message: string,
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'jwk',
    { kty: publicJwk.kty, crv: publicJwk.crv, x: publicJwk.x },
    { name: 'Ed25519' },
    false,
    ['verify'],
  );
  return crypto.subtle.verify('Ed25519', key, signature, new TextEncoder().encode(message));
}

export const onRequestGet = async (context: {
  request: Request;
  env?: WebBotAuthEnv;
}): Promise<Response> => {
  const privateJwk = parsePrivateJwk(context.env?.WEB_BOT_AUTH_PRIVATE_JWK);
  if (!privateJwk) {
    return keyUnavailable();
  }

  const url = new URL(context.request.url);
  const authority = url.host;
  const now = Math.floor(Date.now() / 1000);
  const created = now;
  const expires = now + SIGNATURE_WINDOW_SECONDS;

  const publicJwk: Ed25519PublicJwk = {
    kty: 'OKP',
    crv: 'Ed25519',
    alg: 'EdDSA',
    use: 'sig',
    x: privateJwk.x,
    kid: await jwkThumbprint({ kty: 'OKP', crv: 'Ed25519', x: privateJwk.x }),
  };

  const nonce = randomNonce(32);
  const signatureParams = buildSignatureParams({
    coveredComponents: ['@authority'],
    keyId: publicJwk.kid,
    created,
    expires,
    nonce,
    tag: SIGNATURE_TAG,
  });

  const signatureBase = buildSignatureBase({ authority, signatureParams });
  let signatureBytes: ArrayBuffer;
  let signatureVerifies: boolean;
  try {
    signatureBytes = await signEd25519(privateJwk, signatureBase);
    // Only publish a key that actually verifies the signature we are
    // about to send, so a mismatched `x` / `d` pair fails loudly.
    signatureVerifies = await verifyEd25519(publicJwk, signatureBytes, signatureBase);
  } catch {
    return keyUnavailable();
  }
  if (!signatureVerifies) {
    return keyUnavailable();
  }

  const signatureValue = base64UrlEncode(signatureBytes);
  const body = JSON.stringify({ keys: [publicJwk] });
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': DIRECTORY_CONTENT_TYPE,
      'Cache-Control': 'public, max-age=60',
      'Signature': formatSignatureHeader(signatureValue),
      'Signature-Input': formatSignatureInputHeader(signatureParams),
    },
  });
};

export const onRequest = onRequestGet;
