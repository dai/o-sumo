import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildMarkdownPages } from '../../scripts/build_markdown_views';

const redirectsPath = resolve(process.cwd(), 'public', '_redirects');
const SUPPORTED_MONTH_KEYS = ['202603', '202605', '202607', '202609', '202611', '202701'] as const;

interface RedirectRule {
  source: string;
  destination: string;
  status: number;
}

function redirectRules(): RedirectRule[] {
  return readFileSync(redirectsPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const [source, destination, status] = line.split(/\s+/);
      return { source, destination, status: Number(status) };
    });
}

function matchRule(rule: RedirectRule, pathname: string): RedirectRule | undefined {
  const parameterNames: string[] = [];
  const pattern = rule.source
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/:([A-Za-z][A-Za-z0-9_]*)/g, (_match, name: string) => {
      parameterNames.push(name);
      return '([^/]+)';
    })
    .replace(/\*/g, '.*');
  const match = pathname.match(new RegExp(`^${pattern}$`));
  if (!match) return undefined;

  const params = Object.fromEntries(parameterNames.map((name, index) => [name, match[index + 1]]));
  const destination = rule.destination.replace(/:([A-Za-z][A-Za-z0-9_]*)/g, (_match, name: string) => params[name] ?? _match);
  return { ...rule, destination };
}

function evaluateRedirect(pathname: string): RedirectRule | undefined {
  return redirectRules().map((rule) => matchRule(rule, pathname)).find(Boolean);
}

describe('Cloudflare banzuke redirect rules', () => {
  it('canonicalizes My Rikishi before serving its SPA fallback', () => {
    expect(evaluateRedirect('/my-rikishi')).toEqual({
      source: '/my-rikishi',
      destination: '/my-rikishi/',
      status: 200,
    });
    expect(evaluateRedirect('/my-rikishi/')).toEqual({
      source: '/my-rikishi/',
      destination: '/',
      status: 200,
    });
  });

  it('canonicalizes compare before serving its SPA fallback', () => {
    expect(evaluateRedirect('/compare')).toEqual({
      source: '/compare',
      destination: '/compare/',
      status: 200,
    });
    expect(evaluateRedirect('/compare/')).toEqual({
      source: '/compare/',
      destination: '/',
      status: 200,
    });
  });

  it('canonicalizes a rikishi profile before serving the SPA fallback', () => {
    expect(evaluateRedirect('/rikishi/1')).toEqual({
      source: '/rikishi/:id',
      destination: '/rikishi/1/',
      status: 200,
    });
    expect(evaluateRedirect('/rikishi/1/')).toEqual({
      source: '/rikishi/*',
      destination: '/',
      status: 200,
    });
  });

  it.each(['gyoji', 'yobidashi'])('canonicalizes the %s list and numeric profiles before SPA fallbacks', (kind) => {
    expect(evaluateRedirect(`/${kind}`)).toEqual({
      source: `/${kind}`,
      destination: `/${kind}/`,
      status: 200,
    });
    expect(evaluateRedirect(`/${kind}/`)).toEqual({
      source: `/${kind}/`,
      destination: '/',
      status: 200,
    });
    expect(evaluateRedirect(`/${kind}/1986`)).toEqual({
      source: `/${kind}/:id`,
      destination: `/${kind}/1986/`,
      status: 200,
    });
    expect(evaluateRedirect(`/${kind}/1986/`)).toEqual({
      source: `/${kind}/*`,
      destination: '/',
      status: 200,
    });
  });

  it.each(SUPPORTED_MONTH_KEYS)('defines the complete canonical and compatibility behavior for %s', (monthKey) => {
    const canonicalPath = `/${monthKey}-banzuke/`;

    expect(evaluateRedirect(`/${monthKey}-banzuke`)).toEqual({
      source: `/${monthKey}-banzuke`,
      destination: canonicalPath,
      status: 200,
    });
    expect(evaluateRedirect(canonicalPath)).toEqual({
      source: canonicalPath,
      destination: '/',
      status: 200,
    });
    expect(evaluateRedirect(`/${monthKey}-banduke`)?.destination).toBe(canonicalPath);
    expect(evaluateRedirect(`/${monthKey}-banduke/`)?.destination).toBe(canonicalPath);
    expect(evaluateRedirect(`/${monthKey}-o-sumo`)?.destination).toBe(canonicalPath);
    expect(evaluateRedirect(`/${monthKey}-o-sumo/`)?.destination).toBe(canonicalPath);
    expect([
      `/${monthKey}-banduke`,
      `/${monthKey}-banduke/`,
      `/${monthKey}-o-sumo`,
      `/${monthKey}-o-sumo/`,
    ].map((path) => evaluateRedirect(path)?.status)).toEqual([200, 200, 200, 200]);
  });

  it.each(['/garbage-banduke', '/999999-banduke', '/999999-banzuke'])('keeps unsupported route %s unmatched', (pathname) => {
    expect(evaluateRedirect(pathname)).toBeUndefined();
  });

  it('does not invent a fragment in any banzuke redirect destination', () => {
    const banzukeRules = redirectRules().filter((rule) => rule.source.includes('banzuke') || rule.source.includes('banduke') || rule.source.includes('o-sumo'));

    expect(banzukeRules.length).toBe(36);
    expect(banzukeRules.every((rule) => !rule.destination.includes('#'))).toBe(true);
  });

  it('canonicalizes fixed pages before SPA fallbacks', () => {
    expect(evaluateRedirect('/about')).toEqual({
      source: '/about',
      destination: '/about/',
      status: 200,
    });
    expect(evaluateRedirect('/about/')).toEqual({
      source: '/about/',
      destination: '/',
      status: 200,
    });
    expect(evaluateRedirect('/privacy')).toEqual({
      source: '/privacy',
      destination: '/privacy/',
      status: 200,
    });
    expect(evaluateRedirect('/privacy/')).toEqual({
      source: '/privacy/',
      destination: '/',
      status: 200,
    });
  });

  it.each(['yotei', 'torikumi'])('serves monthly and daily %s routes through the SPA', (kind) => {
    for (const slug of ['202609', '20260913']) {
      const canonicalPath = `/${slug}-${kind}/`;

      expect(evaluateRedirect(`/${slug}-${kind}`)).toEqual({
        source: `/:slug-${kind}`,
        destination: canonicalPath,
        status: 200,
      });
      expect(evaluateRedirect(canonicalPath)).toEqual({
        source: `/:slug-${kind}/`,
        destination: '/',
        status: 200,
      });
    }
  });

  it('uses 200 rewrites throughout to avoid Googlebot indexing 301 chains', () => {
    const rules = redirectRules();

    expect(rules.every((rule) => rule.status === 200)).toBe(true);

    const rootFallbacks = rules.filter((rule) => rule.destination === '/');
    expect(rootFallbacks.length).toBeGreaterThan(0);
  });

  it('never lets a dynamic rule shadow a Markdown view asset', () => {
    // Cloudflare applies the first matching rule even when a static asset
    // exists at the same path, so a Markdown view such as /rikishi/index.md
    // would 404 if a `/rikishi/:id` or `/rikishi/*` rule matched it first.
    const pages = buildMarkdownPages(resolve(process.cwd(), 'public'), 'unused');
    expect(pages.length).toBeGreaterThan(0);

    for (const page of pages) {
      const assetPath = `/${page.outDir}index.md`;
      const rule = evaluateRedirect(assetPath);

      expect(rule?.destination ?? assetPath, `${assetPath} must stay a static asset`).toBe(assetPath);
    }
  });
});
