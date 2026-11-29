/**
 * Build-time static HTML generator for public o-sumo routes.
 *
 * Invoked by `vite.config.ts` (`staticHtmlPlugin`) during `vite build` before
 * VitePWA generates the service worker precache manifest. For each public
 * sub-route (excluding `/` and `/my-rikishi/`), this writes `<route>/index.html`
 * with per-page metadata and a `<div id="seo-static-content" data-o-sumo-seo="static">`
 * container so static HTML extractors and crawlers receive full body text.
 * Root `index.html` stays clean as the PWA/SPA fallback shell while `_middleware.ts`
 * injects `/` body text dynamically for crawlers.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CURRENT_BASHO_ID } from '../app/lib/current-basho';
import { resolvePageMeta } from '../app/lib/page-meta';
import { buildSeoStaticContainerHtml, type SeoNoscriptContext } from '../app/lib/seo-noscript';
import { resolveShareMetadataForPayload, shareCollectionForPath } from '../app/lib/share-meta-response';
import { SITE_ORIGIN } from '../app/lib/site-url';
import type { TorikumiDataSet } from '../app/lib/torikumi-data';
import { getAllArchiveRouteConfigs, getDayPath } from '../app/lib/torikumi-routes';

const FIXED_PUBLIC_PATHS = [
  '/',
  '/archives/',
  '/rikishi/',
  '/gyoji/',
  '/yobidashi/',
  '/kimarite/',
  '/analytics/',
  '/compare/',
  '/about/',
  '/privacy/',
  '/terms/',
] as const;

interface HtmlMetadata {
  title: string;
  description: string;
  canonicalUrl: string;
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
}

function escapeHtmlAttribute(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return char;
    }
  });
}

function escapeHtmlText(value: string): string {
  return value.replace(/[&<>]/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      default:
        return char;
    }
  });
}

function replaceMetaContent(html: string, attrName: 'name' | 'property', attrValue: string, content: string): string {
  const escaped = escapeHtmlAttribute(content);
  const pattern = new RegExp(
    `(<meta\\b[^>]*\\b${attrName}="${attrValue}"[^>]*\\bcontent=")[^"]*("[^>]*>)`,
    'i',
  );
  if (pattern.test(html)) {
    return html.replace(pattern, (_m, prefix: string, suffix: string) => `${prefix}${escaped}${suffix}`);
  }
  return html;
}

export function injectStaticPageHtml(templateHtml: string, metadata: HtmlMetadata, staticContainerHtml: string): string {
  let html = templateHtml.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHtmlText(metadata.title)}</title>`,
  );
  html = replaceMetaContent(html, 'name', 'description', metadata.description);
  html = replaceMetaContent(html, 'property', 'og:title', metadata.title);
  html = replaceMetaContent(html, 'property', 'og:description', metadata.description);
  html = replaceMetaContent(html, 'property', 'og:url', metadata.canonicalUrl);
  html = replaceMetaContent(html, 'property', 'og:image', metadata.imageUrl);
  html = replaceMetaContent(html, 'property', 'og:image:secure_url', metadata.imageUrl);
  html = replaceMetaContent(html, 'property', 'og:image:width', String(metadata.imageWidth));
  html = replaceMetaContent(html, 'property', 'og:image:height', String(metadata.imageHeight));
  html = replaceMetaContent(html, 'property', 'og:image:alt', metadata.imageAlt);
  html = replaceMetaContent(html, 'name', 'twitter:title', metadata.title);
  html = replaceMetaContent(html, 'name', 'twitter:description', metadata.description);
  html = replaceMetaContent(html, 'name', 'twitter:image', metadata.imageUrl);
  html = replaceMetaContent(html, 'name', 'twitter:image:alt', metadata.imageAlt);

  const canonicalTag = `<link rel="canonical" href="${escapeHtmlAttribute(metadata.canonicalUrl)}" data-o-sumo-seo="canonical" />`;
  if (/<link\b[^>]*\brel="canonical"[^>]*>/i.test(html)) {
    html = html.replace(/<link\b[^>]*\brel="canonical"[^>]*>/i, () => canonicalTag);
  } else {
    html = html.replace(/<\/head>/i, () => `    ${canonicalTag}\n  </head>`);
  }

  const markedStaticHtml = `<!-- o-sumo-seo-static-start -->${staticContainerHtml}<!-- o-sumo-seo-static-end -->`;

  // Strip any previously injected static container so re-runs stay idempotent.
  html = html.replace(/<!-- o-sumo-seo-static-start -->[\s\S]*?<!-- o-sumo-seo-static-end -->\s*/i, '');

  if (/<div id="root"><\/div>/i.test(html)) {
    html = html.replace(/<div id="root"><\/div>/i, () => `<div id="root"></div>\n    ${markedStaticHtml}`);
  } else {
    html = html.replace(/<\/body>/i, () => `    ${markedStaticHtml}\n  </body>`);
  }

  return html;
}

function createPublicJsonContext(publicDir: string): SeoNoscriptContext {
  const cache = new Map<string, unknown>();
  return {
    fetchJson: async (requestPath: string) => {
      if (cache.has(requestPath)) return cache.get(requestPath);
      const cleanPath = requestPath.replace(/^\/+/, '');
      const fullPath = resolve(publicDir, cleanPath);
      if (!fullPath.startsWith(resolve(publicDir)) || !existsSync(fullPath)) {
        cache.set(requestPath, null);
        return null;
      }
      try {
        const parsed = JSON.parse(readFileSync(fullPath, 'utf8'));
        cache.set(requestPath, parsed);
        return parsed;
      } catch {
        cache.set(requestPath, null);
        return null;
      }
    },
  };
}

function collectIds(payload: unknown, key: 'rikishi' | 'officials'): number[] {
  if (!payload || typeof payload !== 'object') return [];
  const items = (payload as Record<string, unknown>)[key];
  if (!Array.isArray(items)) return [];
  const ids: number[] = [];
  for (const item of items) {
    if (item && typeof item === 'object') {
      const id = (item as { id?: unknown }).id;
      if (typeof id === 'number' && Number.isInteger(id) && id > 0) {
        ids.push(id);
      }
    }
  }
  return ids;
}

export async function collectPublicHtmlRoutes(
  publicDir: string,
  ctx: SeoNoscriptContext = createPublicJsonContext(publicDir),
): Promise<string[]> {
  const seen = new Set<string>();
  const routes: string[] = [];
  const add = (routePath: string) => {
    if (routePath === '/my-rikishi/' || seen.has(routePath)) return;
    seen.add(routePath);
    routes.push(routePath);
  };

  for (const fixed of FIXED_PUBLIC_PATHS) add(fixed);

  const liveTorikumi = (await ctx.fetchJson('/api/v1/torikumi.json')) as TorikumiDataSet | null;
  for (const config of getAllArchiveRouteConfigs()) {
    add(config.banzukePath);
    add(config.resultPath);
    add(config.schedulePath);
    const torikumi = config.monthKey === CURRENT_BASHO_ID && liveTorikumi ? liveTorikumi : config.archive;
    for (const day of torikumi.resultDays ?? []) {
      add(getDayPath(day, 'result'));
    }
    for (const day of torikumi.scheduleDays ?? []) {
      add(getDayPath(day, 'schedule'));
    }
  }

  for (const id of collectIds(await ctx.fetchJson('/api/v1/rikishi.json'), 'rikishi')) {
    add(`/rikishi/${id}/`);
  }
  for (const id of collectIds(await ctx.fetchJson('/api/v1/gyoji.json'), 'officials')) {
    add(`/gyoji/${id}/`);
  }
  for (const id of collectIds(await ctx.fetchJson('/api/v1/yobidashi.json'), 'officials')) {
    add(`/yobidashi/${id}/`);
  }

  return routes;
}

export async function writeStaticHtmlViews(
  publicDir: string,
  outDir: string,
): Promise<{ written: string[]; skipped: string[] }> {
  const templatePath = resolve(outDir, 'index.html');
  if (!existsSync(templatePath)) {
    throw new Error(`Missing built template HTML at ${templatePath}`);
  }
  const templateHtml = readFileSync(templatePath, 'utf8');
  const ctx = createPublicJsonContext(publicDir);
  const routes = await collectPublicHtmlRoutes(publicDir, ctx);
  const written: string[] = [];
  const skipped: string[] = [];

  for (const pathname of routes) {
    if (pathname === '/') {
      skipped.push(pathname);
      continue;
    }
    const pageMeta = resolvePageMeta(pathname);
    if (pageMeta.isNotFound || pageMeta.robots?.includes('noindex')) {
      skipped.push(pathname);
      continue;
    }

    let metadata: HtmlMetadata = {
      title: pageMeta.title,
      description: pageMeta.description,
      canonicalUrl: pageMeta.canonicalUrl,
      imageUrl: pageMeta.image.primary,
      imageWidth: pageMeta.image.width,
      imageHeight: pageMeta.image.height,
      imageAlt: pageMeta.image.alt,
    };

    const collection = shareCollectionForPath(pathname);
    if (collection && pathname !== '/compare/') {
      const payload = await ctx.fetchJson(`/api/v1/${collection}.json`);
      const override = resolveShareMetadataForPayload(new URL(pathname, SITE_ORIGIN), collection, payload);
      metadata = {
        ...metadata,
        title: override.title,
        description: override.description,
        canonicalUrl: override.socialUrl,
        imageUrl: override.imageUrl ?? metadata.imageUrl,
      };
    }

    const staticContainer = await buildSeoStaticContainerHtml(pathname, metadata.title, ctx);
    if (!staticContainer) {
      skipped.push(pathname);
      continue;
    }

    const renderedHtml = injectStaticPageHtml(templateHtml, metadata, staticContainer);
    const relativeDir = pathname.replace(/^\/+/, '');
    const targetPath = relativeDir ? join(outDir, relativeDir, 'index.html') : templatePath;
    mkdirSync(resolve(targetPath, '..'), { recursive: true });
    writeFileSync(targetPath, renderedHtml, 'utf8');
    written.push(targetPath);
  }

  return { written, skipped };
}
