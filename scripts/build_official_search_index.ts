import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type OfficialKind = 'gyoji' | 'yobidashi';

export interface OfficialNameHistoryIndex {
  gyoji: Record<string, string[]>;
  yobidashi: Record<string, string[]>;
}

const OFFICIAL_KINDS: OfficialKind[] = ['gyoji', 'yobidashi'];

/**
 * Builds a compact official `nameHistory` lookup map from the published
 * `/api/v1/{kind}.json` index and `/api/v1/{kind}/{id}.json` profile files.
 *
 * Only non-empty `nameHistory` arrays present in the official profile JSONs
 * are included; nothing is guessed or manually backfilled.
 */
export function buildOfficialNameHistoryIndex(publicDir: string): OfficialNameHistoryIndex {
  const result: OfficialNameHistoryIndex = { gyoji: {}, yobidashi: {} };

  for (const kind of OFFICIAL_KINDS) {
    const indexPath = resolve(publicDir, `api/v1/${kind}.json`);
    if (!existsSync(indexPath)) continue;

    const index = JSON.parse(readFileSync(indexPath, 'utf8')) as {
      officials?: Array<{ id: number }>;
    };
    const ids = (Array.isArray(index.officials) ? index.officials : [])
      .map((entry) => entry.id)
      .filter((id): id is number => typeof id === 'number' && Number.isInteger(id) && id > 0)
      .sort((a, b) => a - b);

    for (const id of ids) {
      const profilePath = resolve(publicDir, `api/v1/${kind}/${id}.json`);
      if (!existsSync(profilePath)) continue;
      const profile = JSON.parse(readFileSync(profilePath, 'utf8')) as {
        nameHistory?: unknown;
      };
      if (!Array.isArray(profile.nameHistory)) continue;
      const history = profile.nameHistory
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((item) => item.trim());
      if (history.length > 0) {
        result[kind][String(id)] = history;
      }
    }
  }

  return result;
}

export function writeOfficialNameHistoryIndex(publicDir: string): string {
  const apiDir = resolve(publicDir, 'api/v1');
  mkdirSync(apiDir, { recursive: true });
  const outputPath = resolve(apiDir, 'officials-name-history.json');
  const nextContent = `${JSON.stringify(buildOfficialNameHistoryIndex(publicDir), null, 2)}\n`;
  if (!existsSync(outputPath) || readFileSync(outputPath, 'utf8') !== nextContent) {
    writeFileSync(outputPath, nextContent, 'utf8');
  }
  return outputPath;
}

const isDirectRun = process.argv[1]?.endsWith('build_official_search_index.ts') === true;

if (isDirectRun) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  writeOfficialNameHistoryIndex(resolve(root, 'public'));
}
