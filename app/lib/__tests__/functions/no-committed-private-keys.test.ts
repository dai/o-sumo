import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Regression guard: the Web Bot Auth signing key must only ever live in
 * the `WEB_BOT_AUTH_PRIVATE_JWK` Pages secret. An OKP private JWK member
 * (`"d"`) committed under these directories would leak the signing
 * identity again.
 */
const SCANNED_DIRECTORIES = ['functions', 'app', 'scripts', 'public', '.web-bot-auth'];
const SCANNED_EXTENSIONS = ['.ts', '.tsx', '.js', '.mjs', '.json', '.md'];
const PRIVATE_JWK_MEMBER = /"d"\s*:\s*"[A-Za-z0-9_-]{40,}"/u;

describe('no committed private keys', () => {
  it('tracked files contain no OKP private JWK member', () => {
    const repoRoot = process.cwd();
    let tracked: string[];
    try {
      tracked = execFileSync('git', ['ls-files', '--', ...SCANNED_DIRECTORIES], {
        cwd: repoRoot,
        encoding: 'utf8',
      })
        .split('\n')
        .filter((path) => SCANNED_EXTENSIONS.some((extension) => path.endsWith(extension)));
    } catch {
      // No git available (e.g. a source archive): nothing to scan.
      return;
    }

    const offenders = tracked.filter((path) =>
      PRIVATE_JWK_MEMBER.test(readFileSync(join(repoRoot, path), 'utf8')),
    );
    expect(offenders).toEqual([]);
  });
});
