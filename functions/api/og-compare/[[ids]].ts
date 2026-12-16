/** Redirect to a static matchup card from the same deploy, without a separate KV update. */
import type { PagesFunction } from '@cloudflare/workers-types';
import { compareImageKey } from '../../../app/lib/og-share';
import manifest from '../../../scripts/compare-ogp-matchups-manifest.json';

interface CompareOgEnv {
  COMPARE_OG_ENABLED?: string;
}

const cards = new Map(manifest.entries.map((entry) => [entry.key, entry.contentHash]));

function parseIdsParam(raw: string | string[] | undefined): [number, number] | null {
  const serialized = Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
  const match = serialized.match(/^(\d+),(\d+)$/);
  if (!match) return null;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a <= 0 || b <= 0 || a === b) {
    return null;
  }
  return [a, b];
}

function staticFallback(reason: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      Location: '/images/og-compare-default.jpg?v=2',
      'X-Compare-Og-Reason': reason,
      'Cache-Control': 'no-store',
    },
  });
}

export const onRequestGet: PagesFunction<CompareOgEnv> = async ({ env, params }) => {
  if (env?.COMPARE_OG_ENABLED === 'false') return staticFallback('feature-disabled');

  const ids = parseIdsParam(params.ids);
  if (!ids) return staticFallback('invalid-ids');

  const key = await compareImageKey(ids);
  const hash = cards.get(key);
  if (!hash) return staticFallback('card-not-generated');

  const imagePath = `/images/matchups/${key}.png`;
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${imagePath}?v=${hash}`,
      'X-Compare-Og-Cache': 'HIT',
      'X-Compare-Og-Path': imagePath,
      // Cache the versioned PNG, not the redirect to it.
      'Cache-Control': 'no-store',
    },
  });
};

export const onRequestHead = onRequestGet;
