import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

function sitemapPlugin(): Plugin {
  let outDir = 'dist'
  let rikishiIndexPath = ''
  let gyojiIndexPath = ''
  let yobidashiIndexPath = ''
  let rikishiItems: unknown = []
  let gyojiItems: unknown = []
  let yobidashiItems: unknown = []

  return {
    name: 'generate-sitemap',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      rikishiIndexPath = resolve(config.root, 'public/api/v1/rikishi.json')
      gyojiIndexPath = resolve(config.root, 'public/api/v1/gyoji.json')
      yobidashiIndexPath = resolve(config.root, 'public/api/v1/yobidashi.json')
    },
    async buildStart() {
      const rikishiIndex = JSON.parse(readFileSync(rikishiIndexPath, 'utf8')) as { rikishi?: unknown }
      const { loadOfficialSitemapItems, validateRikishiSitemapItems } = await import('./app/lib/sitemap')
      rikishiItems = validateRikishiSitemapItems(rikishiIndex.rikishi)
      gyojiItems = loadOfficialSitemapItems('gyoji', gyojiIndexPath)
      yobidashiItems = loadOfficialSitemapItems('yobidashi', yobidashiIndexPath)
    },
    async closeBundle() {
      const { renderSitemapXml } = await import('./app/lib/sitemap')
      mkdirSync(outDir, { recursive: true })
      writeFileSync(resolve(outDir, 'sitemap.xml'), renderSitemapXml(undefined, rikishiItems, gyojiItems, yobidashiItems), 'utf8')
    },
  }
}

function agentSkillsPlugin(): Plugin {
  let outDir = 'dist'
  let publicDir = 'public'

  return {
    name: 'generate-agent-skills-index',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      publicDir = resolve(config.root, 'public')
    },
    async closeBundle() {
      const { buildAgentSkillsIndex } = await import('./app/lib/agent-skills')
      mkdirSync(outDir, { recursive: true })
      const index = buildAgentSkillsIndex(publicDir)
      writeFileSync(
        resolve(outDir, '.well-known/agent-skills/index.json'),
        `${JSON.stringify(index, null, 2)}\n`,
        'utf8',
      )
    },
  }
}

function mcpServerCardPlugin(): Plugin {
  let outDir = 'dist'
  let publicDir = 'public'

  return {
    name: 'generate-mcp-server-card',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      publicDir = resolve(config.root, 'public')
    },
    async closeBundle() {
      const { buildMcpServerCard } = await import('./app/lib/mcp-server-card')
      buildMcpServerCard(publicDir, outDir)
    },
  }
}

function a2aAgentCardPlugin(): Plugin {
  let outDir = 'dist'
  let publicDir = 'public'

  return {
    name: 'generate-a2a-agent-card',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      publicDir = resolve(config.root, 'public')
    },
    async closeBundle() {
      const { buildA2aAgentCard } = await import('./app/lib/a2a-agent-card')
      buildA2aAgentCard(publicDir, outDir)
    },
  }
}

function archiveJsonPlugin(): Plugin {
  let root = process.cwd()

  const write = () => {
    return import('./scripts/build_archive_json').then(({ writeArchiveArtifacts }) => {
      writeArchiveArtifacts({
        publicDir: resolve(root, 'public'),
        indexPath: resolve(root, 'app/lib/archive-route-index.generated.ts'),
      })
    })
  }

  return {
    name: 'generate-archive-json',
    configResolved(config) {
      root = config.root
    },
    async buildStart() {
      await write()
    },
    async configureServer() {
      await write()
    },
  }
}

function officialNameHistoryPlugin(): Plugin {
  let publicDir = 'public'

  const write = () => {
    return import('./scripts/build_official_search_index').then(({ writeOfficialNameHistoryIndex }) => {
      writeOfficialNameHistoryIndex(publicDir)
    })
  }

  return {
    name: 'generate-official-name-history',
    configResolved(config) {
      publicDir = resolve(config.root, 'public')
    },
    async buildStart() {
      await write()
    },
    async configureServer() {
      await write()
    },
  }
}

function markdownViewsPlugin(): Plugin {
  let outDir = 'dist'
  let publicDir = 'public'

  return {
    name: 'generate-markdown-views',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      publicDir = resolve(config.root, 'public')
    },
    async closeBundle() {
      const { writeMarkdownViews } = await import('./scripts/build_markdown_views')
      writeMarkdownViews(publicDir, outDir)
    },
  }
}

function staticHtmlPlugin(): Plugin {
  let outDir = 'dist'
  let publicDir = 'public'

  return {
    name: 'generate-static-html-views',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
      publicDir = resolve(config.root, 'public')
    },
    async closeBundle() {
      const { writeStaticHtmlViews } = await import('./scripts/build_static_html')
      await writeStaticHtmlViews(publicDir, outDir)
    },
  }
}

export default defineConfig({
  plugins: [
    react(),
    archiveJsonPlugin(),
    officialNameHistoryPlugin(),
    sitemapPlugin(),
    agentSkillsPlugin(),
    mcpServerCardPlugin(),
    a2aAgentCardPlugin(),
    markdownViewsPlugin(),
    staticHtmlPlugin(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: null,
      manifest: {
        name: 'o-sumo | 大相撲 番付・星取表',
        short_name: 'o-sumo',
        theme_color: '#1a3a52',
        background_color: '#faf8f5',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: '/pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: '/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // These images dominate the first-visit precache. Rikishi portraits are
        // cached at runtime, when a page requests them.
        globIgnores: [
          'images/rikishi/**',
          'images/matchups/**',
          'images/og-*',
          'images/twitter-header.png',
          // Subset webfonts are loaded from CSS. Precaching every weight
          // would spend most of the 3MB shell budget on fonts.
          'fonts/**',
          // Past basho JSON is fetched at runtime, never precached.
          'api/v1/archive/**',
          // Per-route static HTML snapshots exist for crawlers and curl; root index.html stays precached.
          '*/**/index.html',
        ],
        // These paths serve standalone HTML, Markdown, or protocol responses.
        // They must never receive the SPA shell from an installed service worker.
        navigateFallbackDenylist: [
          /^\/api\//,
          /^\/agents(?:\/|$)/,
          /^\/mcp(?:\/|$)/,
          /^\/auth\.md$/,
          /^\/\.well-known\//,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/')
              && !url.pathname.startsWith('/api/auth/')
              && url.pathname !== '/api/my-rikishi'
              && !url.pathname.startsWith('/api/my-rikishi/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-cache',
              networkTimeoutSeconds: 3,
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 900,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Inline the matcher so generateSW serializes a self-contained
            // function. PNG originals plus the generated WebP and AVIF sizes.
            urlPattern: ({ url }) => /^\/images\/rikishi\/\d+(?:-\d+)?\.(?:png|jpe?g|webp|avif|svg)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'rikishi-images',
              expiration: {
                maxEntries: 200,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    port: 3001,
    watch: {
      ignored: ['**/app/lib/archive-route-index.generated.ts'],
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './app/test/setup.ts',
    globals: true,
    // React component tests use the `.tsx` extension, so we list both
    // `.ts` and `.tsx` here. PR 3 attempted to add `functions/**/*.test.ts`
    // to colocate the Functions test under its source directory, but the
    // Cloudflare Pages build (wrangler) bundles every `.ts` file under
    // `functions/` — including test files — and the resulting `vitest`
    // import caused the Pages build to fail. The Functions test now lives
    // under `app/lib/__tests__/functions/` and is covered by the
    // `app/**/*.test.{ts,tsx}` glob below.
    include: ['app/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'],
    // 番付などの大きなデータを扱う jsdom テストを同時に走らせると、CI の負荷次第で
    // タイムアウトする。ファイル単位の並列化だけを止め、テストを安定させる。
    fileParallelism: false,
    // CI で並列実行が重なると重いデータロードを行うテストが 5s を超えることがある。
    // 個別テストの it(..., fn, timeout?) で上書きするのが基本だが、既知の重いテスト
    // にも適用されるようプロジェクト既定も広めにとる。
    testTimeout: 20000,
    hookTimeout: 20000,
  },
})
