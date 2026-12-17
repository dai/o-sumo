import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { resolveRepoRoot } from './build_archive_json';

describe('build_archive_json direct run', () => {
  it('resolves the repository root from the script URL on this platform', () => {
    const scriptUrl = pathToFileURL(resolve(process.cwd(), 'scripts/build_archive_json.ts')).href;

    expect(resolve(resolveRepoRoot(scriptUrl))).toBe(resolve(process.cwd()));
  });
});
