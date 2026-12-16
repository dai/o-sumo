import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../../../../scripts/compare-ogp-matchups-manifest.json';
import { onRequestGet, onRequestHead } from '../../../../functions/api/og-compare/[[ids]]';

function context(ids: string | string[], env: Record<string, unknown> = {}) {
  return { params: { ids }, env } as unknown as Parameters<typeof onRequestGet>[0];
}

const canary = manifest.entries.find((entry) => entry.ids === '4055,4227')!;

describe('compare OGP endpoint', () => {
  it.each([{ ids: '4055,4227' }, { ids: '4227,4055' }, { ids: ['4055,4227'] }])(
    'returns the versioned static card for %j without a KV binding',
    async ({ ids }) => {
      const res = await onRequestGet(context(ids));
      expect(res.status).toBe(302);
      expect(res.headers.get('Location')).toBe(`${canary.imagePath}?v=${canary.contentHash}`);
      expect(res.headers.get('Cache-Control')).toBe('no-store');
    },
  );

  it.each(['', '4055', '4055,4055', '0,4227', '-1,4227', '9007199254740993,4227'])(
    'rejects invalid IDs: %j',
    async (ids) => {
      const res = await onRequestGet(context(ids));
      expect(res.status).toBe(302);
      expect(res.headers.get('X-Compare-Og-Reason')).toBe('invalid-ids');
    },
  );

  it('falls back for a pair without a deployed card', async () => {
    const res = await onRequestGet(context('1,2'));
    expect(res.headers.get('Location')).toContain('og-compare-default.jpg');
    expect(res.headers.get('X-Compare-Og-Reason')).toBe('card-not-generated');
  });

  it('keeps the emergency off switch and HEAD support', async () => {
    const off = await onRequestGet(context('4055,4227', { COMPARE_OG_ENABLED: 'false' }));
    expect(off.headers.get('X-Compare-Og-Reason')).toBe('feature-disabled');

    const head = await onRequestHead(context('4055,4227'));
    expect(head.headers.get('Location')).toBe(`${canary.imagePath}?v=${canary.contentHash}`);
  });

  it('ships exactly the manifest PNGs and versions them with the actual file content', () => {
    const files = readdirSync('public/images/matchups').filter((name) => /^[a-f0-9]{16}\.png$/.test(name));
    expect(files.sort()).toEqual(manifest.entries.map(({ key }) => `${key}.png`).sort());
    for (const { imagePath, contentHash } of manifest.entries) {
      const png = readFileSync(`public${imagePath}`);
      expect(createHash('sha256').update(png).digest('hex').slice(0, 16)).toBe(contentHash);
    }
  });
});
