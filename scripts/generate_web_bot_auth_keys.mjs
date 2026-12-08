/**
 * generate_web_bot_auth_keys.mjs
 *
 * Generates the Ed25519 keypair that backs the Web Bot Auth signing
 * directory at /.well-known/http-message-signatures-directory.
 *
 * The directory response is signed with this key on every request from
 * `functions/.well-known/http-message-signatures-directory.ts`, which
 * reads the private JWK from the `WEB_BOT_AUTH_PRIVATE_JWK` Pages
 * secret and derives the published public JWK and `kid` from it.
 *
 * Threat model: the private key is a signing identity that anyone
 * holding it can use to impersonate the site to Web Bot Auth verifiers,
 * so it is treated as a secret. It is never committed: this script
 * writes it to `.web-bot-auth/private.jwk.json`, which is gitignored,
 * and the operator uploads it with `wrangler pages secret put`.
 *
 * Usage:
 *   node scripts/generate_web_bot_auth_keys.mjs            # generate a new keypair
 *   node scripts/generate_web_bot_auth_keys.mjs --check   # only verify the existing keypair is well-formed
 *
 * Files written:
 *   .web-bot-auth/public.jwk.json   — public JWK (reference only; the Function derives it from the secret)
 *   .web-bot-auth/private.jwk.json  — private JWK (gitignored; upload as WEB_BOT_AUTH_PRIVATE_JWK)
 */

import { generateKeyPair, exportJWK, calculateJwkThumbprint } from 'jose';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');
const outDir = resolve(repoRoot, '.web-bot-auth');
const publicPath = resolve(outDir, 'public.jwk.json');
const privatePath = resolve(outDir, 'private.jwk.json');

const PAGES_PROJECT = process.env.PAGES_PROJECT_NAME ?? 'o-sumo';

async function generate() {
  mkdirSync(outDir, { recursive: true });
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  const publicJwk = await exportJWK(publicKey);
  const privateJwk = await exportJWK(privateKey);
  publicJwk.alg = 'EdDSA';
  publicJwk.use = 'sig';
  publicJwk.kid = await calculateJwkThumbprint(publicJwk, 'sha256');
  privateJwk.alg = 'EdDSA';
  privateJwk.use = 'sig';
  privateJwk.kid = publicJwk.kid;
  writeFileSync(publicPath, `${JSON.stringify(publicJwk, null, 2)}\n`, 'utf8');
  writeFileSync(privatePath, `${JSON.stringify(privateJwk, null, 2)}\n`, 'utf8');
  console.log(`Generated new Ed25519 keypair:`);
  console.log(`  kid:      ${publicJwk.kid}`);
  console.log(`  public:   ${publicPath}`);
  console.log(`  priv:     ${privatePath}  (gitignored)`);
  console.log('');
  console.log(`Upload the private JWK as a Pages secret BEFORE deploying:`);
  console.log(`  cat .web-bot-auth/private.jwk.json | npx wrangler pages secret put WEB_BOT_AUTH_PRIVATE_JWK --project-name ${PAGES_PROJECT}`);
}

async function check() {
  if (!existsSync(publicPath) || !existsSync(privatePath)) {
    console.error(`Missing key files. Run without --check to generate.`);
    process.exit(1);
  }
  const publicJwk = JSON.parse(readFileSync(publicPath, 'utf8'));
  const privateJwk = JSON.parse(readFileSync(privatePath, 'utf8'));
  if (!publicJwk.kid || !privateJwk.kid || publicJwk.kid !== privateJwk.kid) {
    console.error(`kid mismatch between public and private JWKs.`);
    process.exit(1);
  }
  if (publicJwk.crv !== 'Ed25519' || publicJwk.kty !== 'OKP') {
    console.error(`Public JWK is not an OKP Ed25519 key.`);
    process.exit(1);
  }
  if (publicJwk.x !== privateJwk.x) {
    console.error(`Public and private JWKs do not belong to the same keypair.`);
    process.exit(1);
  }
  console.log(`Existing key OK (kid=${publicJwk.kid}).`);
}

const mode = process.argv.includes('--check') ? 'check' : 'generate';
if (mode === 'check') {
  await check();
} else {
  await generate();
}
