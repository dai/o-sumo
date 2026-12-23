import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildOfficialNameHistoryIndex,
  writeOfficialNameHistoryIndex,
} from './build_official_search_index';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('build_official_search_index', () => {
  it('builds a deterministic nameHistory index only from existing official profiles', () => {
    const root = mkdtempSync(join(tmpdir(), 'official-index-'));
    tempDirs.push(root);
    mkdirSync(join(root, 'api/v1/gyoji'), { recursive: true });
    mkdirSync(join(root, 'api/v1/yobidashi'), { recursive: true });

    writeFileSync(
      join(root, 'api/v1/gyoji.json'),
      JSON.stringify({ officials: [{ id: 2329 }, { id: 1987 }] }),
    );
    writeFileSync(
      join(root, 'api/v1/yobidashi.json'),
      JSON.stringify({ officials: [{ id: 1949 }] }),
    );
    writeFileSync(
      join(root, 'api/v1/gyoji/2329.json'),
      JSON.stringify({ id: 2329, nameHistory: ['木村 悟志', '木村 城之介'] }),
    );
    writeFileSync(
      join(root, 'api/v1/gyoji/1987.json'),
      JSON.stringify({ id: 1987, nameHistory: ['木村 春男', '木村 庄之助'] }),
    );
    writeFileSync(
      join(root, 'api/v1/yobidashi/1949.json'),
      JSON.stringify({ id: 1949 }),
    );

    const index = buildOfficialNameHistoryIndex(root);
    expect(index).toEqual({
      gyoji: {
        1987: ['木村 春男', '木村 庄之助'],
        2329: ['木村 悟志', '木村 城之介'],
      },
      yobidashi: {},
    });

    const outPath = writeOfficialNameHistoryIndex(root);
    expect(JSON.parse(readFileSync(outPath, 'utf8'))).toEqual(index);
  });

  it('keeps public/api/v1/officials-name-history.json in sync with public official profiles', () => {
    const publicDir = resolve(process.cwd(), 'public');
    const generated = buildOfficialNameHistoryIndex(publicDir);
    const committed = JSON.parse(
      readFileSync(resolve(publicDir, 'api/v1/officials-name-history.json'), 'utf8'),
    ) as unknown;

    expect(committed).toEqual(generated);
    expect(generated.gyoji['2329']).toEqual(['木村 悟志', '木村 城之介']);
    expect(generated.yobidashi['1949']).toBeUndefined();
  });
});
