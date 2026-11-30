import { describe, expect, it, vi } from 'vitest';
import { onRequest, HOME_LINK_HEADERS, rewritePageMetadata, shouldInjectSeoStaticContent } from '../../../../functions/_middleware';
import { installHtmlRewriterSpy } from '../../../test/html-rewriter-spy';

describe('Cloudflare Pages Functions _middleware', () => {
  it('exports valid HOME_LINK_HEADERS containing RFC 8288 / RFC 9727 relation types', () => {
    expect(HOME_LINK_HEADERS).toContain('</.well-known/api-catalog>; rel="api-catalog"');
    expect(HOME_LINK_HEADERS).toContain('</.well-known/ai-catalog.json>; rel="ai-catalog"');
    expect(HOME_LINK_HEADERS).toContain('</.well-known/agent-card.json>; rel="describedby"');
    expect(HOME_LINK_HEADERS).toContain('</mcp/server-card>; rel="service-desc"');
    expect(HOME_LINK_HEADERS).toContain('</.well-known/mcp/server-card.json>; rel="service-desc"');
    expect(HOME_LINK_HEADERS).toContain('</.well-known/agent-skills/index.json>; rel="agent-skills"');
    expect(HOME_LINK_HEADERS).toContain('</.well-known/poppy.json>; rel="poppy"; type="application/json"');
    expect(HOME_LINK_HEADERS).toContain('</index.md>; rel="alternate"; type="text/markdown"; title="Markdown version"');
    expect(HOME_LINK_HEADERS).toContain('</auth.md>; rel="auth.md"');
  });

  it('serves HTML and attaches Link headers for homepage requests with Accept: */*', async () => {
    const request = new Request('https://osada.us/', {
      headers: { Accept: '*/*' },
    });
    const mockNext = vi.fn().mockResolvedValue(
      new Response('<!DOCTYPE html><html><body>o-sumo</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const context: any = {
      request,
      env: { ASSETS: { fetch: vi.fn() } },
      next: mockNext,
    };

    const response = await onRequest(context);
    expect(mockNext).toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    const linkHeader = response.headers.get('Link');
    expect(linkHeader).toBeTruthy();
    expect(linkHeader).toContain('rel="api-catalog"');
    expect(linkHeader).toContain('rel="describedby"');
    expect(linkHeader).toContain('rel="service-desc"');
  });

  it('serves HTML for browser document navigation with text/html Accept header', async () => {
    const request = new Request('https://osada.us/archives/', {
      headers: {
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      },
    });
    const mockNext = vi.fn().mockResolvedValue(
      new Response('<!DOCTYPE html><html><body>archives</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }),
    );
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const context: any = {
      request,
      env: { ASSETS: { fetch: vi.fn() } },
      next: mockNext,
    };

    const response = await onRequest(context);
    expect(mockNext).toHaveBeenCalled();
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
  });

  it('serves Markdown with private cache-control and Link headers when Accept: text/markdown is explicitly requested on homepage', async () => {
    const mdContent = '# o-sumo\nHome Markdown';
    const request = new Request('https://osada.us/', {
      headers: { Accept: 'text/markdown' },
    });
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(new TextEncoder().encode(mdContent), {
        status: 200,
        headers: { 'Content-Type': 'text/markdown' },
      }),
    );
    const mockNext = vi.fn();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const context: any = {
      request,
      env: { ASSETS: { fetch: mockFetch } },
      next: mockNext,
    };

    const response = await onRequest(context);
    expect(mockNext).not.toHaveBeenCalled();
    expect(mockFetch).toHaveBeenCalledWith(new URL('/index.md', 'https://osada.us/'));
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8');
    expect(response.headers.get('Vary')).toBe('Accept');
    expect(response.headers.get('Cache-Control')).toBe('private, no-cache, no-transform');
    const linkHeader = response.headers.get('Link');
    expect(linkHeader).toBeTruthy();
    expect(linkHeader).toContain('rel="api-catalog"');
    expect(linkHeader).toContain('rel="describedby"');
    expect(linkHeader).toContain('rel="service-desc"');
    const text = await response.text();
    expect(text).toBe(mdContent);
  });
});

describe('daily Markdown negotiation', () => {
  it('serves the requested daily asset with Markdown headers', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('# 十四日目 取組予定', { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } }));
    const next = vi.fn();
    const response = await onRequest({ request: new Request('https://osada.us/20260926-yotei/', { headers: { Accept: 'text/markdown' } }), env: { ASSETS: { fetch } }, next });
    expect(fetch).toHaveBeenCalledWith(new URL('https://osada.us/20260926-yotei/index.md'));
    expect(response.headers.get('Content-Type')).toContain('text/markdown');
    expect(response.headers.get('Vary')).toBe('Accept');
    expect(await response.text()).toContain('十四日目');
    expect(next).not.toHaveBeenCalled();
  });

  it('does not relabel a successful HTML fallback as Markdown', async () => {
    const next = vi.fn().mockResolvedValue(new Response('<html>fallback</html>', { headers: { 'Content-Type': 'text/html' } }));
    const response = await onRequest({ request: new Request('https://osada.us/not-a-route/', { headers: { Accept: 'text/markdown' } }), env: { ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('<html>SPA</html>', { headers: { 'Content-Type': 'text/html' } })) } }, next });
    expect(next).toHaveBeenCalled();
    expect(response.headers.get('Content-Type')).toBe('text/html');
  });
});

describe('rewritePageMetadata (SEO rewriter)', () => {
  it('registers handlers for title, meta tags, og tags, twitter tags, and canonical link', () => {
    const spy = installHtmlRewriterSpy();
    try {
      const response = new Response('<!DOCTYPE html><html><head></head><body></body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
      rewritePageMetadata(response, {
        title: '大相撲 テスト',
        description: 'テスト用の説明',
        canonicalUrl: 'https://osada.us/kimarite/',
        imageUrl: 'https://osada.us/images/og-default.jpg?v=20260913',
        imageWidth: 1200,
        imageHeight: 630,
        imageAlt: 'テスト用OGP画像',
      });

      expect(spy.rewriters).toHaveLength(1);
      const selectors = spy.rewriters[0].registrations.map((registration) => registration.selector);
      expect(selectors).toEqual(expect.arrayContaining([
        'title',
        'meta[name="description"]',
        'meta[property="og:title"]',
        'meta[property="og:description"]',
        'meta[property="og:url"]',
        'meta[name="twitter:title"]',
        'meta[name="twitter:description"]',
        'link[rel="canonical"]',
        'head',
      ]));
    } finally {
      spy.restore();
    }
  });

  it('writes the canonical link href via setAttribute when matched', () => {
    const spy = installHtmlRewriterSpy();
    try {
      const response = new Response('<html><body></body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });
      rewritePageMetadata(response, {
        title: 't',
        description: 'd',
        canonicalUrl: 'https://osada.us/archives/',
        imageUrl: 'https://osada.us/images/og-default.jpg?v=20260913',
        imageWidth: 1200,
        imageHeight: 630,
        imageAlt: 'テスト用OGP画像',
      });

      const titleRegistration = spy.rewriters[0].registrations.find((r) => r.selector === 'title');
      expect(titleRegistration?.handlers.element).toBeDefined();
      const metaRegistration = spy.rewriters[0].registrations.find((r) => r.selector === 'meta[name="description"]');
      expect(metaRegistration?.handlers.element).toBeDefined();
      const canonicalRegistration = spy.rewriters[0].registrations.find((r) => r.selector === 'link[rel="canonical"]');
      expect(canonicalRegistration?.handlers.element).toBeDefined();
    } finally {
      spy.restore();
    }
  });

  it('HTML-escapes the canonical URL when appending to head', () => {
    const spy = installHtmlRewriterSpy();
    try {
      const response = new Response('<html><body></body></html>', { status: 200 });
      rewritePageMetadata(response, {
        title: 't',
        description: 'd',
        canonicalUrl: 'https://osada.us/&"<path>/',
        imageUrl: 'https://osada.us/images/og-default.jpg?v=20260913',
        imageWidth: 1200,
        imageHeight: 630,
        imageAlt: 'テスト用OGP画像',
      });

      const headRegistration = spy.rewriters[0].registrations.find((r) => r.selector === 'head');
      expect(headRegistration?.handlers.element).toBeDefined();
      // The element handler is called by HTMLRewriter; in our stub we can
      // invoke it manually with a fake element to verify the append string
      // contains escaped HTML.
      let captured = '';
      const fakeElement = {
        setInnerContent: () => {},
        setAttribute: () => {},
        append: (content: string, _options?: { html?: boolean }) => {
          captured = content;
        },
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (headRegistration!.handlers.element as any)(fakeElement);
      expect(captured).toContain('href="https://osada.us/&amp;&quot;&lt;path&gt;/"');
      expect(captured).not.toContain('href="https://osada.us/&"<path>/"');
    } finally {
      spy.restore();
    }
  });
});

describe('onRequest SEO routing for sitemap-targeted HTML routes', () => {
  function makeHtmlResponse(body = '<!DOCTYPE html><html><body></body></html>'): Response {
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  function makeContext(request: Request, mockNext: ReturnType<typeof vi.fn>): // eslint-disable-next-line @typescript-eslint/no-explicit-any
  any {
    return {
      request,
      env: { ASSETS: { fetch: vi.fn().mockResolvedValue(new Response('null', { status: 200 })) } },
      next: mockNext,
    };
  }

  it.each([
    ['/archives/', '大相撲の場所別アーカイブ | o-sumo'],
    ['/rikishi/', '力士一覧 | o-sumo'],
    ['/gyoji/', '行司名鑑 | o-sumo'],
    ['/yobidashi/', '呼出名鑑 | o-sumo'],
    ['/kimarite/', '決まり手一覧 | o-sumo'],
    ['/analytics/', '大相撲データ分析 | o-sumo'],
    ['/privacy/', 'プライバシーポリシー | o-sumo'],
    // /about/ is tested separately via `resolvePageMeta` so we don't have to
    // hand-type the long Japanese title into this list.
    ['/202609-banzuke/', '2026年9月場所 番付 | o-sumo'],
    ['/202609-yotei/', '2026年9月場所 取組予定 | o-sumo'],
    ['/202609-torikumi/', '2026年9月場所 取組・星取表 | o-sumo'],
    ['/20260913-yotei/', '2026年9月場所 初日 取組予定 | o-sumo'],
    ['/20260913-torikumi/', '2026年9月場所 初日 取組・星取表 | o-sumo'],
  ])('applies resolvePageMeta for %s', async (pathname, expectedTitle) => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request(`https://osada.us${pathname}`, {
        headers: { Accept: 'text/html' },
      });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      const response = await onRequest(makeContext(request, mockNext));

      expect(mockNext).toHaveBeenCalled();
      expect(response.status).toBe(200);
      // The rewriter must have been invoked with the title element handler
      // that sets the page-meta title.
      expect(spy.rewriters).toHaveLength(1);
      const titleRegistration = spy.rewriters[0].registrations.find((r) => r.selector === 'title');
      expect(titleRegistration?.handlers.element).toBeDefined();
      let capturedTitle = '';
      const fakeTitleElement = {
        setInnerContent: (content: string) => {
          capturedTitle = content;
        },
        setAttribute: () => {},
        append: () => {},
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (titleRegistration!.handlers.element as any)(fakeTitleElement);
      expect(capturedTitle).toBe(expectedTitle);
    } finally {
      spy.restore();
    }
  });

  it('applies rewritePageMetadata for the homepage', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request('https://osada.us/', { headers: { Accept: 'text/html' } });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      const response = await onRequest(makeContext(request, mockNext));

      expect(mockNext).toHaveBeenCalled();
      expect(response.status).toBe(200);
      expect(spy.rewriters).toHaveLength(1);
      const titleRegistration = spy.rewriters[0].registrations.find((r) => r.selector === 'title');
      expect(titleRegistration?.handlers.element).toBeDefined();
      let capturedTitle = '';
      const fakeTitleElement = {
        setInnerContent: (content: string) => {
          capturedTitle = content;
        },
        setAttribute: () => {},
        append: () => {},
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (titleRegistration!.handlers.element as any)(fakeTitleElement);
      expect(capturedTitle).toBe('o-sumo | 大相撲 番付・星取表');
      expect(response.headers.get('X-Robots-Tag')).toBeNull();
      const headRegistrations = spy.rewriters[0].registrations.filter((r) => r.selector === 'head');
      const appendedHtml: string[] = [];
      for (const reg of headRegistrations) {
        (reg.handlers.element as (el: { append: (html: string) => void }) => void)({
          append: (html: string) => appendedHtml.push(html),
        });
      }
      expect(appendedHtml.some((html) => html.includes('name="robots"'))).toBe(false);
    } finally {
      spy.restore();
    }
  });

  it('adds noindex meta tag and X-Robots-Tag header only on /my-rikishi/', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request('https://osada.us/my-rikishi/', {
        headers: { Accept: 'text/html' },
      });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      const response = await onRequest(makeContext(request, mockNext));

      expect(mockNext).toHaveBeenCalled();
      expect(response.status).toBe(200);
      expect(response.headers.get('X-Robots-Tag')).toBe('noindex');
      expect(spy.rewriters).toHaveLength(1);
      const headRegistrations = spy.rewriters[0].registrations.filter((r) => r.selector === 'head');
      const appendedHtml: string[] = [];
      for (const reg of headRegistrations) {
        (reg.handlers.element as (el: { append: (html: string) => void }) => void)({
          append: (html: string) => appendedHtml.push(html),
        });
      }
      expect(appendedHtml).toContain('<meta name="robots" content="noindex" />');
      const staticRemoval = spy.rewriters[0].registrations.find((r) => r.selector === '[data-o-sumo-seo="static"]');
      expect(staticRemoval).toBeDefined();
      const removeSpy = vi.fn();
      (staticRemoval!.handlers.element as (el: { remove: () => void }) => void)({ remove: removeSpy });
      expect(removeSpy).toHaveBeenCalledTimes(1);
    } finally {
      spy.restore();
    }
  });

  it.each([
    '/unknown-route/',
    '/209901-banzuke/',
    '/20260731-yotei/',
    '/gyoji/not-a-number/',
  ])('skips rewritePageMetadata for notFound route %s', async (pathname) => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request(`https://osada.us${pathname}`, {
        headers: { Accept: 'text/html' },
      });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      await onRequest(makeContext(request, mockNext));

      expect(spy.rewriters).toHaveLength(0);
    } finally {
      spy.restore();
    }
  });

  it('still applies the SEO rewrite on /compare/ with the comparison fallback metadata', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request('https://osada.us/compare/', {
        headers: { Accept: 'text/html' },
      });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      await onRequest(makeContext(request, mockNext));

      // /compare/ maps to the rikishi collection. The middleware fetches
      // rikishi.json (already mocked) and falls back to the page-meta
      // comparison title.
      expect(spy.rewriters.length).toBeGreaterThanOrEqual(1);
      const last = spy.rewriters[spy.rewriters.length - 1];
      const titleRegistration = last.registrations.find((r) => r.selector === 'title');
      expect(titleRegistration?.handlers.element).toBeDefined();
      let capturedTitle = '';
      const fakeTitleElement = {
        setInnerContent: (content: string) => {
          capturedTitle = content;
        },
        setAttribute: () => {},
        append: () => {},
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (titleRegistration!.handlers.element as any)(fakeTitleElement);
      expect(capturedTitle).toBe('力士比較 | o-sumo');
    } finally {
      spy.restore();
    }
  });

  it('rewrites og:image and twitter:image to /api/og-compare/{ids} on /compare/?ids=A,B', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const rikishiPayload = {
        rikishi: [
          { id: 4227, name: '大の里' },
          { id: 3622, name: '霧島' },
        ],
      };
      const matchupPayload = {
        matchups: [
          { rikishi1Id: 3622, rikishi2Id: 4227, rikishi1Wins: 1, rikishi2Wins: 10 },
        ],
      };
      const request = new Request('https://preview.example/compare/?ids=4227,3622', {
        headers: { Accept: 'text/html' },
      });
      const mockFetch = vi.fn().mockImplementation(async (url: URL) => {
        if (url.pathname === '/api/v1/rikishi.json') {
          return new Response(JSON.stringify(rikishiPayload), { status: 200 });
        }
        if (url.pathname === '/api/v1/rikishi-matchups.json') {
          return new Response(JSON.stringify(matchupPayload), { status: 200 });
        }
        return new Response(null, { status: 404 });
      });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const context: any = {
        request,
        env: { ASSETS: { fetch: mockFetch } },
        next: mockNext,
      };
      await onRequest(context);

      expect(spy.rewriters.length).toBeGreaterThanOrEqual(1);
      const rewriter = spy.rewriters[spy.rewriters.length - 1];

      // Check og:image
      const ogImageReg = rewriter.registrations.find((r) => r.selector === 'meta[property="og:image"]');
      expect(ogImageReg?.handlers.element).toBeDefined();
      const attributes: Record<string, string> = {};
      const fakeElement = {
        setAttribute: (name: string, value: string) => {
          attributes[name] = value;
        },
        setInnerContent: () => {},
        append: () => {},
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (ogImageReg!.handlers.element as any)(fakeElement);
      expect(attributes.content).toBe('https://preview.example/api/og-compare/4227,3622');

      // Check twitter:image
      const twitterImageReg = rewriter.registrations.find((r) => r.selector === 'meta[name="twitter:image"]');
      expect(twitterImageReg?.handlers.element).toBeDefined();
      const twitterAttrs: Record<string, string> = {};
      const fakeTwitterElem = {
        setAttribute: (name: string, value: string) => {
          twitterAttrs[name] = value;
        },
        setInnerContent: () => {},
        append: () => {},
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (twitterImageReg!.handlers.element as any)(fakeTwitterElem);
      expect(twitterAttrs.content).toBe('https://preview.example/api/og-compare/4227,3622');
    } finally {
      spy.restore();
    }
  });

  it('preserves profile-specific title on /rikishi/{id}/ via the share-collection path', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const rikishiPayload = { rikishi: [{ id: 4227, name: '大の里' }] };
      const request = new Request('https://osada.us/rikishi/4227/', {
        headers: { Accept: 'text/html' },
      });
      const mockFetch = vi.fn().mockResolvedValue(
        new Response(JSON.stringify(rikishiPayload), { status: 200 }),
      );
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const context: any = {
        request,
        env: { ASSETS: { fetch: mockFetch } },
        next: mockNext,
      };
      await onRequest(context);

      expect(mockFetch).toHaveBeenCalledWith(new URL('/api/v1/rikishi.json', 'https://osada.us/rikishi/4227/'));
      expect(spy.rewriters).toHaveLength(1);
      const titleRegistration = spy.rewriters[0].registrations.find((r) => r.selector === 'title');
      let capturedTitle = '';
      const fakeTitleElement = {
        setInnerContent: (content: string) => {
          capturedTitle = content;
        },
        setAttribute: () => {},
        append: () => {},
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (titleRegistration!.handlers.element as any)(fakeTitleElement);
      expect(capturedTitle).toBe('大の里 | 力士プロフィール | o-sumo');
    } finally {
      spy.restore();
    }
  });
});

describe('onRequest SEO visible body injection and edge stripping', () => {
  function makeHtmlResponse(body = '<!DOCTYPE html><html><body></body></html>'): Response {
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  function makeContext(request: Request, mockNext: ReturnType<typeof vi.fn>): // eslint-disable-next-line @typescript-eslint/no-explicit-any
  any {
    return {
      request,
      env: {
        ASSETS: {
          fetch: vi.fn().mockImplementation(async (_url: URL) => {
            // Stub the per-month banzuke.json (and anything else) as empty so
            // the body builder takes its fixture-driven code paths.
            return new Response('null', { status: 200, headers: { 'Content-Type': 'application/json' } });
          }),
        },
      },
      next: mockNext,
    };
  }

  it('registers a body handler that appends visible static markup (no noscript / sr-only) for /kimarite/', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request('https://osada.us/kimarite/', { headers: { Accept: 'text/html' } });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      await onRequest(makeContext(request, mockNext));

      expect(spy.rewriters).toHaveLength(1);
      const bodyRegistrations = spy.rewriters[0].registrations.filter((r) => r.selector === 'body');
      expect(bodyRegistrations).toHaveLength(1);
      let appended = '';
      const fakeBody = {
        setInnerContent: () => {},
        setAttribute: () => {},
        append: (content: string, options?: { html?: boolean }) => {
          if (options?.html) appended = content;
        },
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyRegistrations[0].handlers.element as any)(fakeBody);
      expect(appended).toContain('id="seo-static-content"');
      expect(appended).toContain('data-o-sumo-seo="static"');
      expect(appended).not.toContain('<noscript');
      expect(appended).not.toContain('sr-only');
      expect(appended).toContain('決まり手一覧');
      expect(appended).toContain('寄り切り');
    } finally {
      spy.restore();
    }
  });

  it('registers a body handler that appends visible hub links for the homepage', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request('https://osada.us/', { headers: { Accept: 'text/html' } });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      await onRequest(makeContext(request, mockNext));

      expect(spy.rewriters).toHaveLength(1);
      const bodyRegistrations = spy.rewriters[0].registrations.filter((r) => r.selector === 'body');
      expect(bodyRegistrations).toHaveLength(1);
      let appended = '';
      const fakeBody = {
        setInnerContent: () => {},
        setAttribute: () => {},
        append: (content: string, options?: { html?: boolean }) => {
          if (options?.html) appended = content;
        },
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyRegistrations[0].handlers.element as any)(fakeBody);
      expect(appended).toContain('data-o-sumo-seo="static"');
      expect(appended).not.toContain('<noscript');
      expect(appended).not.toContain('sr-only');
      expect(appended).toContain('o-sumo | 大相撲 番付・星取表');
      expect(appended).toContain('番付');
      expect(appended).toContain('取組予定');
      expect(appended).toContain('取組・星取表');
      expect(appended).toContain('/archives/');
      expect(appended).toContain('/rikishi/');
      expect(appended).toContain('/kimarite/');
      expect(appended).toContain('/202611-banzuke/');
      expect(appended).toContain('/202611-yotei/');
      expect(appended).toContain('/202611-torikumi/');
    } finally {
      spy.restore();
    }
  });

  it('does not register a body handler for notFound routes', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request('https://osada.us/this-route-does-not-exist/', { headers: { Accept: 'text/html' } });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      await onRequest(makeContext(request, mockNext));

      expect(spy.rewriters).toHaveLength(0);
    } finally {
      spy.restore();
    }
  });

  it('injects visible static body on /archives/ listing all archived months', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const request = new Request('https://osada.us/archives/', { headers: { Accept: 'text/html' } });
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      await onRequest(makeContext(request, mockNext));

      expect(spy.rewriters).toHaveLength(1);
      const bodyReg = spy.rewriters[0].registrations.find((r) => r.selector === 'body');
      let appended = '';
      const fakeBody = {
        setInnerContent: () => {},
        setAttribute: () => {},
        append: (content: string, options?: { html?: boolean }) => {
          if (options?.html) appended = content;
        },
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyReg!.handlers.element as any)(fakeBody);
      expect(appended).toContain('2026年9月場所');
      expect(appended).toContain('2026年7月場所');
      expect(appended).toContain('2026年5月場所');
      expect(appended).toContain('2026年3月場所');
      expect(appended).toContain('href="/202609-banzuke/"');
      expect(appended).toContain('href="/202609-torikumi/"');
      expect(appended).toContain('href="/202609-yotei/"');
      expect(appended).toContain('href="/202607-banzuke/"');
      expect(appended).toContain('href="/202607-torikumi/"');
      expect(appended).toContain('href="/202607-yotei/"');
      expect(appended).toContain('href="/202605-banzuke/"');
      expect(appended).toContain('href="/202605-torikumi/"');
      expect(appended).toContain('href="/202605-yotei/"');
      expect(appended).toContain('href="/202603-banzuke/"');
      expect(appended).toContain('href="/202603-torikumi/"');
      expect(appended).toContain('href="/202603-yotei/"');
      expect(appended).not.toMatch(/href="\/\d{6}-(banzuke|torikumi|yotei)"(?!\/)/);
    } finally {
      spy.restore();
    }
  });

  it('keeps exactly one static block for Cloudflare AI Search on the experiment profile', async () => {
    const spy = installHtmlRewriterSpy();
    const logSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const payload = { rikishi: [{ id: 4227, name: '大の里', yomi: 'おおのさと', currentRank: '横綱' }] };
      const request = new Request('https://osada.us/rikishi/4227/', {
        headers: { Accept: 'text/html', 'User-Agent': 'Cloudflare-AI-Search' },
      });
      const mockFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const context: any = {
        request,
        env: { ASSETS: { fetch: mockFetch } },
        next: mockNext,
      };
      await onRequest(context);

      expect(spy.rewriters).toHaveLength(1);
      const staticPresence = spy.rewriters[0].registrations.find((r) => r.selector === '[data-o-sumo-seo="static"]');
      expect(staticPresence).toBeDefined();
      const bodyReg = spy.rewriters[0].registrations.find((r) => r.selector === 'body');
      expect(bodyReg).toBeDefined();
      let onEndTag: ((tag: { before: (content: string, options?: { html?: boolean }) => void }) => void) | undefined;
      let injected = '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyReg!.handlers.element as any)({ onEndTag: (handler: typeof onEndTag) => { onEndTag = handler; } });
      onEndTag!({ before: (content) => { injected = content; } });
      expect(injected).toContain('id="seo-static-content"');
      expect(injected).toContain('大の里');
      // When a built block is present, the same end-tag handler must not add a second copy.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (staticPresence!.handlers.element as any)({});
      onEndTag = undefined;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyReg!.handlers.element as any)({ onEndTag: (handler: typeof onEndTag) => { onEndTag = handler; } });
      const before = vi.fn();
      onEndTag!({ before });
      expect(before).not.toHaveBeenCalled();
      expect(logSpy).toHaveBeenNthCalledWith(2, '[AI Search strip experiment]', expect.objectContaining({
        phase: 'content-decision',
        existingStaticContent: false,
        runtimeFallbackInjected: true,
      }));
      expect(logSpy).toHaveBeenNthCalledWith(3, '[AI Search strip experiment]', expect.objectContaining({
        phase: 'content-decision',
        existingStaticContent: true,
        runtimeFallbackInjected: false,
      }));
      expect(logSpy).toHaveBeenCalledWith('[AI Search strip experiment]', expect.objectContaining({
        phase: 'request',
        userAgent: 'Cloudflare-AI-Search',
        wouldInjectStaticBody: true,
        runtimeInjectionOnlyIfMissing: true,
        staticContentRemovalSkipped: true,
      }));
    } finally {
      spy.restore();
      logSpy.mockRestore();
    }
  });

  it('preserves static content on the AI Search experiment profile for browser navigation requests', async () => {
    const spy = installHtmlRewriterSpy();
    const logSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const payload = { rikishi: [{ id: 4227, name: '大の里', yomi: 'おおのさと', currentRank: '横綱' }] };
      const request = new Request('https://osada.us/rikishi/4227/', {
        headers: {
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
          'Sec-Fetch-Dest': 'document',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Site': 'none',
        },
      });
      const mockFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await onRequest({ request, env: { ASSETS: { fetch: mockFetch } }, next: mockNext } as any);

      expect(spy.rewriters).toHaveLength(1);
      const staticPresence = spy.rewriters[0].registrations.find((r) => r.selector === '[data-o-sumo-seo="static"]');
      expect(staticPresence).toBeDefined();
      const bodyReg = spy.rewriters[0].registrations.find((r) => r.selector === 'body');
      expect(bodyReg).toBeDefined();
      let onEndTag: ((tag: { before: (content: string, options?: { html?: boolean }) => void }) => void) | undefined;
      let injected = '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyReg!.handlers.element as any)({ onEndTag: (handler: typeof onEndTag) => { onEndTag = handler; } });
      onEndTag!({ before: (content) => { injected = content; } });
      expect(injected).toContain('id="seo-static-content"');
      expect(injected).toContain('大の里');
      expect(logSpy).toHaveBeenNthCalledWith(2, '[AI Search strip experiment]', expect.objectContaining({
        phase: 'content-decision',
        existingStaticContent: false,
        runtimeFallbackInjected: true,
      }));
      expect(logSpy).toHaveBeenCalledWith('[AI Search strip experiment]', expect.objectContaining({
        phase: 'request',
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36',
        secFetchMode: 'navigate',
        secFetchDest: 'document',
        secFetchSite: 'none',
        wouldInjectStaticBody: false,
        runtimeInjectionOnlyIfMissing: true,
        staticContentRemovalSkipped: true,
      }));
    } finally {
      spy.restore();
      logSpy.mockRestore();
    }
  });

  it('does not duplicate the built static block on the AI Search experiment profile', async () => {
    const spy = installHtmlRewriterSpy();
    const logSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const payload = { rikishi: [{ id: 4227, name: '大の里', yomi: 'おおのさと', currentRank: '横綱' }] };
      const request = new Request('https://osada.us/rikishi/4227/', {
        headers: { 'User-Agent': 'Cloudflare-AI-Search' },
      });
      const mockFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse('<html><body><div id="seo-static-content" data-o-sumo-seo="static"></div></body></html>'));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await onRequest({ request, env: { ASSETS: { fetch: mockFetch } }, next: mockNext } as any);

      const staticPresence = spy.rewriters[0].registrations.find((r) => r.selector === '[data-o-sumo-seo="static"]');
      const bodyReg = spy.rewriters[0].registrations.find((r) => r.selector === 'body');
      expect(staticPresence).toBeDefined();
      expect(bodyReg).toBeDefined();
      let onEndTag: ((tag: { before: (content: string, options?: { html?: boolean }) => void }) => void) | undefined;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyReg!.handlers.element as any)({ onEndTag: (handler: typeof onEndTag) => { onEndTag = handler; } });
      // Simulate the static selector firing as the existing body passes through.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (staticPresence!.handlers.element as any)({});
      const before = vi.fn();
      onEndTag!({ before });
      expect(before).not.toHaveBeenCalled();
      expect(logSpy).toHaveBeenNthCalledWith(2, '[AI Search strip experiment]', expect.objectContaining({
        phase: 'content-decision',
        existingStaticContent: true,
        runtimeFallbackInjected: false,
      }));
    } finally {
      spy.restore();
      logSpy.mockRestore();
    }
  });

  it('continues stripping static content on other profile pages for browser navigation requests', async () => {
    const spy = installHtmlRewriterSpy();
    const logSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const request = new Request('https://osada.us/rikishi/111/', {
        headers: {
          'User-Agent': 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36',
          'Sec-Fetch-Dest': 'document',
          'Sec-Fetch-Mode': 'navigate',
          'Sec-Fetch-Site': 'same-origin',
        },
      });
      const payload = { rikishi: [{ id: 111, name: 'test', yomi: 'test', currentRank: '前頭' }] };
      const mockFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await onRequest({ request, env: { ASSETS: { fetch: mockFetch } }, next: mockNext } as any);

      expect(spy.rewriters).toHaveLength(1);
      expect(spy.rewriters[0].registrations.find((r) => r.selector === '[data-o-sumo-seo="static"]')).toBeDefined();
      expect(spy.rewriters[0].registrations.find((r) => r.selector === 'body')).toBeUndefined();
      expect(logSpy).not.toHaveBeenCalled();
    } finally {
      spy.restore();
      logSpy.mockRestore();
    }
  });

  it('continues replacing static content with runtime profile markup for crawlers on other profiles', async () => {
    const spy = installHtmlRewriterSpy();
    try {
      const payload = { rikishi: [{ id: 3842, name: '豊昇龍', yomi: 'ほうしょうりゅう', currentRank: '横綱' }] };
      const request = new Request('https://osada.us/rikishi/3842/', {
        headers: { 'User-Agent': 'Cloudflare-AI-Search' },
      });
      const mockFetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));
      const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await onRequest({ request, env: { ASSETS: { fetch: mockFetch } }, next: mockNext } as any);

      const staticRemoval = spy.rewriters[0].registrations.find((r) => r.selector === '[data-o-sumo-seo="static"]');
      const bodyReg = spy.rewriters[0].registrations.find((r) => r.selector === 'body');
      expect(staticRemoval).toBeDefined();
      expect(bodyReg).toBeDefined();
      let appended = '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (bodyReg!.handlers.element as any)({ append: (content: string) => { appended = content; } });
      expect(appended).toContain('id="seo-static-content"');
      expect(appended).toContain('豊昇龍');
    } finally {
      spy.restore();
    }
  });

  it('classifies crawlers, browser rendering bots, workbox precache, and human navigations accurately', () => {
    expect(shouldInjectSeoStaticContent(new Request('https://osada.us/rikishi/4227/'))).toBe(true);
    expect(shouldInjectSeoStaticContent(new Request('https://osada.us/rikishi/4227/', {
      headers: { 'User-Agent': 'Cloudflare-AI-Search' },
    }))).toBe(true);
    expect(shouldInjectSeoStaticContent(new Request('https://osada.us/rikishi/4227/', {
      headers: {
        'User-Agent': 'CloudflareBrowserRenderingCrawler/1.0',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
      },
    }))).toBe(true);
    expect(shouldInjectSeoStaticContent(new Request('https://osada.us/rikishi/4227/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'cf-brapi-request-id': 'abc123',
      },
    }))).toBe(true);
    expect(shouldInjectSeoStaticContent(new Request('https://osada.us/index.html?__WB_REVISION__=abc', {
      headers: {
        'User-Agent': 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36',
      },
    }))).toBe(false);
    expect(shouldInjectSeoStaticContent(new Request('https://osada.us/rikishi/4227/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 Chrome/130.0.0.0 Safari/537.36',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'same-origin',
      },
    }))).toBe(false);
  });
});

describe('onRequest trailing-slash enforcement', () => {
  function makeHtmlResponse(body = '<!DOCTYPE html><html><body></body></html>'): Response {
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function makeContext(
    request: Request,
    mockNext: ReturnType<typeof vi.fn>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    fetchImpl?: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ): any {
    return {
      request,
      env: {
        ASSETS: {
          fetch:
            fetchImpl ?? vi.fn().mockResolvedValue(new Response('null', { status: 200 })),
        },
      },
      next: mockNext,
    };
  }

  it.each([
    '/archives',
    '/analytics',
    '/about',
    '/privacy',
    '/kimarite',
    '/compare',
    '/my-rikishi',
    '/rikishi',
    '/rikishi/2565',
    '/gyoji',
    '/gyoji/4227',
    '/yobidashi',
    '/yobidashi/4227',
    '/202609-banzuke',
    '/202609-torikumi',
    '/20260913-torikumi',
  ])('returns 308 redirect for SPA path %s without trailing slash', async (pathname) => {
    const request = new Request(`https://osada.us${pathname}`, {
      headers: { Accept: 'text/html' },
    });
    const mockNext = vi.fn();
    const response = await onRequest(makeContext(request, mockNext));

    expect(response.status).toBe(308);
    expect(response.headers.get('Location')).toBe(`https://osada.us${pathname}/`);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('preserves query string in the redirect Location', async () => {
    const request = new Request('https://osada.us/archives?page=2&sort=date', {
      headers: { Accept: 'text/html' },
    });
    const mockNext = vi.fn();
    const response = await onRequest(makeContext(request, mockNext));

    expect(response.status).toBe(308);
    expect(response.headers.get('Location')).toBe('https://osada.us/archives/?page=2&sort=date');
  });

  it('does not redirect when the trailing slash is already present', async () => {
    const request = new Request('https://osada.us/archives/', {
      headers: { Accept: 'text/html' },
    });
    const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
    const response = await onRequest(makeContext(request, mockNext));

    expect(response.status).toBe(200);
    expect(mockNext).toHaveBeenCalled();
  });

  it('does not redirect for the homepage', async () => {
    const request = new Request('https://osada.us/', {
      headers: { Accept: 'text/html' },
    });
    const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
    const response = await onRequest(makeContext(request, mockNext));

    expect(response.status).toBe(200);
    expect(response.headers.get('Location')).toBeNull();
  });

  it('does not redirect for static files (e.g. /index.html)', async () => {
    const request = new Request('https://osada.us/index.html', {
      headers: { Accept: 'text/html' },
    });
    const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
    await onRequest(makeContext(request, mockNext));

    expect(mockNext).toHaveBeenCalled();
  });

  it('does not redirect for /api/* paths', async () => {
    const request = new Request('https://osada.us/api/v1/rikishi/2565.json', {
      headers: { Accept: 'application/json' },
    });
    const mockNext = vi
      .fn()
      .mockResolvedValue(
        new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
      );
    const response = await onRequest(makeContext(request, mockNext));

    expect(response.status).not.toBe(308);
  });

  it('does not redirect for /sitemap.xml', async () => {
    const request = new Request('https://osada.us/sitemap.xml', {
      headers: { Accept: 'application/xml' },
    });
    const mockNext = vi
      .fn()
      .mockResolvedValue(
        new Response('<urlset/>', { status: 200, headers: { 'Content-Type': 'application/xml' } }),
      );
    const response = await onRequest(makeContext(request, mockNext));

    expect(response.status).not.toBe(308);
  });
});

describe('onRequest duplicate-slash canonicalization', () => {
  function makeContext(request: Request, mockNext: ReturnType<typeof vi.fn>) {
    return {
      request,
      env: { ASSETS: { fetch: vi.fn() } },
      next: mockNext,
    };
  }

  it.each([
    ['/rikishi//', '/rikishi/'],
    ['/rikishi/4358//', '/rikishi/4358/'],
    ['/terms//', '/terms/'],
    ['/rikishi///4358//', '/rikishi/4358/'],
    ['//terms//', '/terms/'],
  ])('returns 301 from %s to %s without invoking the next handler', async (pathname, location) => {
    const mockNext = vi.fn();
    const response = await onRequest(
      makeContext(new Request(`https://osada.us${pathname}`, { headers: { Accept: 'text/html' } }), mockNext),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe(location);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('preserves the query string on the collapsed path', async () => {
    const mockNext = vi.fn();
    const response = await onRequest(
      makeContext(
        new Request('https://osada.us/rikishi/4358//?tab=1', { headers: { Accept: 'text/html' } }),
        mockNext,
      ),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('/rikishi/4358/?tab=1');
    expect(mockNext).not.toHaveBeenCalled();
  });

  it('collapses /archives//index.md before the 410 check', async () => {
    const mockNext = vi.fn();
    const response = await onRequest(
      makeContext(new Request('https://osada.us/archives//index.md'), mockNext),
    );

    expect(response.status).toBe(301);
    expect(response.headers.get('Location')).toBe('/archives/index.md');
    expect(mockNext).not.toHaveBeenCalled();
  });
});

describe('onRequest legacy path handling', () => {
  function makeHtmlResponse(body = '<!DOCTYPE html><html><body></body></html>'): Response {
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  function makeContext(
    request: Request,
    mockNext: () => Promise<Response>,
    fetchImpl: (url: URL, init?: RequestInit) => Promise<Response>,
  ) {
    return {
      request,
      env: { ASSETS: { fetch: fetchImpl } },
      next: mockNext,
    };
  }

  it.each([
    '/archives/2013/06/xxx.html',
    '/archives/cat11/',
    '/archives/foo',
    '/archives/index.md/',
    '/pinterest-a28cb.html',
    '/202603-banduke',
    '/202603-banduke/',
  ])('returns 410 for legacy path %s without invoking the next handler', async (pathname) => {
    const goneHtml = '<!DOCTYPE html><html><body>gone</body></html>';
    const mockFetch = vi.fn().mockImplementation(async (url: URL) => {
      if (url.pathname === '/404.html') {
        return new Response(goneHtml, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }
      return new Response(null, { status: 404 });
    });
    const mockNext = vi.fn();
    const response = await onRequest(
      makeContext(
        new Request(`https://osada.us${pathname}`, { headers: { Accept: 'text/html' } }),
        mockNext,
        mockFetch,
      ),
    );

    expect(response.status).toBe(410);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('Location')).toBeNull();
    expect(mockNext).not.toHaveBeenCalled();
    expect(await response.text()).toContain('gone');
  });

  it('leaves the current /archives/ hub available', async () => {
    const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
    const response = await onRequest(
      makeContext(
        new Request('https://osada.us/archives/', { headers: { Accept: 'text/html' } }),
        mockNext,
        vi.fn(),
      ),
    );

    expect(response.status).toBe(200);
    expect(mockNext).toHaveBeenCalledOnce();
  });

  it('serves /archives/index.md instead of returning 410', async () => {
    const markdown = '# アーカイブ';
    const mockNext = vi.fn().mockResolvedValue(
      new Response(markdown, {
        status: 200,
        headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
      }),
    );
    const response = await onRequest(
      makeContext(
        new Request('https://osada.us/archives/index.md', { headers: { Accept: 'text/html' } }),
        mockNext,
        vi.fn(),
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8');
    expect(await response.text()).toBe(markdown);
    expect(mockNext).toHaveBeenCalledOnce();
  });
});

describe('onRequest invalid rikushi ID handling', () => {
  function makeHtmlResponse(body = '<!DOCTYPE html><html><body></body></html>'): Response {
    return new Response(body, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function makeContext(request: Request, mockNext: ReturnType<typeof vi.fn>, fetchImpl: any): any {
    return {
      request,
      env: { ASSETS: { fetch: fetchImpl } },
      next: mockNext,
    };
  }

  it('returns 404 with the custom noindex 404 page for unknown numeric IDs', async () => {
    const notFoundHtml =
      '<!DOCTYPE html><html><head><title>404</title><meta name="robots" content="noindex"></head><body>not found</body></html>';
    const request = new Request('https://osada.us/rikishi/9999999/', {
      headers: { Accept: 'text/html' },
    });
    const mockFetch = vi
      .fn()
      .mockImplementation(async (url: URL, init?: RequestInit) => {
        if (url.pathname === '/404.html') {
          return new Response(notFoundHtml, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        if (init?.method === 'HEAD' && url.pathname === '/api/v1/rikishi/9999999.json') {
          return new Response(null, { status: 404 });
        }
        return new Response('null', { status: 404 });
      });
    const mockNext = vi.fn();
    const response = await onRequest(makeContext(request, mockNext, mockFetch));

    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(mockNext).not.toHaveBeenCalled();
    const text = await response.text();
    expect(text).toContain('404');
  });

  it('marks the 404 response as cacheable for 5 minutes', async () => {
    const notFoundHtml = '<!DOCTYPE html><html><body>404</body></html>';
    const request = new Request('https://osada.us/rikishi/9999999/', {
      headers: { Accept: 'text/html' },
    });
    const mockFetch = vi
      .fn()
      .mockImplementation(async (url: URL, _init?: RequestInit) => {
        if (url.pathname === '/404.html') {
          return new Response(notFoundHtml, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          });
        }
        return new Response(null, { status: 404 });
      });
    const mockNext = vi.fn();
    const response = await onRequest(makeContext(request, mockNext, mockFetch));

    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=300, must-revalidate');
  });

  it('issues a HEAD request to /api/v1/rikishi/{id}.json to verify existence', async () => {
    const request = new Request('https://osada.us/rikishi/4227/', {
      headers: { Accept: 'text/html' },
    });
    const headCalls: Array<{ pathname: string; method: string | undefined }> = [];
    const mockFetch = vi
      .fn()
      .mockImplementation(async (url: URL, init?: RequestInit) => {
        if (init?.method === 'HEAD') {
          headCalls.push({ pathname: url.pathname, method: init.method });
          return new Response(null, { status: 200 });
        }
        if (url.pathname === '/api/v1/rikishi.json') {
          return new Response(
            JSON.stringify({ rikishi: [{ id: 4227, name: '大の里' }] }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response('null', { status: 200 });
      });
    const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
    const response = await onRequest(makeContext(request, mockNext, mockFetch));

    expect(response.status).toBe(200);
    expect(headCalls).toEqual([
      { pathname: '/api/v1/rikishi/4227.json', method: 'HEAD' },
    ]);
  });

  it('does not perform the HEAD check for non-numeric rikushi IDs', async () => {
    const request = new Request('https://osada.us/rikishi/not-a-number/', {
      headers: { Accept: 'text/html' },
    });
    const mockFetch = vi.fn().mockResolvedValue(new Response('null', { status: 200 }));
    const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
    const response = await onRequest(makeContext(request, mockNext, mockFetch));

    expect(response.status).toBe(200);
    const headCalls = mockFetch.mock.calls.filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (call: any[]) => (call[1] as RequestInit | undefined)?.method === 'HEAD',
    );
    expect(headCalls).toHaveLength(0);
  });

  it('does not perform the HEAD check for gyoji or yobidashi IDs', async () => {
    // The 404 enforcement is intentionally limited to /rikushi/{id}/ per the
    // design — gyoji and yobidashi paths should not trigger an ASSETS.fetch.
    const request = new Request('https://osada.us/gyoji/9999999/', {
      headers: { Accept: 'text/html' },
    });
    const mockFetch = vi.fn().mockResolvedValue(new Response('null', { status: 200 }));
    const mockNext = vi.fn().mockResolvedValue(makeHtmlResponse());
    const response = await onRequest(makeContext(request, mockNext, mockFetch));

    expect(response.status).toBe(200);
    const headCalls = mockFetch.mock.calls.filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (call: any[]) => (call[1] as RequestInit | undefined)?.method === 'HEAD',
    );
    expect(headCalls).toHaveLength(0);
  });
});
