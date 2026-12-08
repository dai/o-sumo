import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  collectPublicHtmlRoutes,
  injectStaticPageHtml,
  writeStaticHtmlViews,
} from '../../scripts/build_static_html';

describe('buildStaticHtmlViews', () => {
  const publicDir = resolve(process.cwd(), 'public');

  it('collects all public content routes and excludes /my-rikishi/', async () => {
    const routes = await collectPublicHtmlRoutes(publicDir);
    expect(routes).toContain('/');
    expect(routes).toContain('/archives/');
    expect(routes).toContain('/rikishi/');
    expect(routes).toContain('/gyoji/');
    expect(routes).toContain('/yobidashi/');
    expect(routes).toContain('/kimarite/');
    expect(routes).toContain('/analytics/');
    expect(routes).toContain('/compare/');
    expect(routes).toContain('/about/');
    expect(routes).toContain('/privacy/');
    expect(routes).toContain('/terms/');
    expect(routes).toContain('/202611-banzuke/');
    expect(routes).toContain('/rikishi/4227/');
    expect(routes).toContain('/gyoji/1987/');
    expect(routes).toContain('/yobidashi/1935/');
    expect(routes).not.toContain('/my-rikishi/');
  });

  it('injects metadata and static container idempotently even with nested divs', () => {
    const template = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const metadata = {
      title: '大の里 | 力士プロフィール | o-sumo',
      description: '大の里の大相撲力士プロフィール。',
      canonicalUrl: 'https://osada.us/rikishi/4227/',
      imageUrl: 'https://osada.us/images/og-rikishi-default.jpg?v=20260913',
      imageWidth: 1200,
      imageHeight: 630,
      imageAlt: 'o-sumo 力士プロフィールページのOGP画像',
    };
    const staticHtml = '<div id="seo-static-content" data-o-sumo-seo="static"><div><dt>出身地</dt><dd>石川県</dd></div></div>';
    const first = injectStaticPageHtml(template, metadata, staticHtml);
    const second = injectStaticPageHtml(first, metadata, staticHtml);

    expect(second).toBe(first);
    expect(second).toContain('<title>大の里 | 力士プロフィール | o-sumo</title>');
    expect(second).toContain('<link rel="canonical" href="https://osada.us/rikishi/4227/" data-o-sumo-seo="canonical" />');
    expect(second.match(/data-o-sumo-seo="static"/g)).toHaveLength(1);
  });

  it('writes static HTML files with body text for public routes and skips /my-rikishi/', async () => {
    const tempOut = mkdtempSync(join(tmpdir(), 'o-sumo-static-html-'));
    try {
      const template = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
      writeFileSync(join(tempOut, 'index.html'), template, 'utf8');

      const { written } = await writeStaticHtmlViews(publicDir, tempOut);
      expect(written.length).toBeGreaterThan(200);
      expect(existsSync(join(tempOut, 'my-rikishi/index.html'))).toBe(false);

      const rikishiHtml = readFileSync(join(tempOut, 'rikishi/4227/index.html'), 'utf8');
      expect(rikishiHtml).toContain('<title>大の里 | 力士プロフィール | o-sumo</title>');
      expect(rikishiHtml).toContain('<link rel="canonical" href="https://osada.us/rikishi/4227/"');
      expect(rikishiHtml).toContain('id="seo-static-content"');
      expect(rikishiHtml).toContain('data-o-sumo-seo="static"');
      expect(rikishiHtml).not.toContain('class="sr-only"');
      expect(rikishiHtml).toContain('石川県河北郡津幡町');
      expect(rikishiHtml).toContain('令和五年五月場所');
      expect(rikishiHtml).toContain('201勝 72敗 26休');
      expect(rikishiHtml).not.toContain('<noscript');

      const banzukeHtml = readFileSync(join(tempOut, '202611-banzuke/index.html'), 'utf8');
      expect(banzukeHtml).toContain('十一月場所');
      expect(banzukeHtml).toContain('大の里');

      const gyojiHtml = readFileSync(join(tempOut, 'gyoji/1987/index.html'), 'utf8');
      expect(gyojiHtml).toContain('木村 庄之助');
      expect(gyojiHtml).toContain('春日野');

      // Root index.html stays clean as the PWA/SPA fallback shell; _middleware.ts
      // injects `/` static body text for crawlers dynamically.
      const homeHtml = readFileSync(join(tempOut, 'index.html'), 'utf8');
      expect(homeHtml).not.toContain('data-o-sumo-seo="static"');
    } finally {
      rmSync(tempOut, { recursive: true, force: true });
    }
  });
});
