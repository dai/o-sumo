import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSeoNoscriptHtml, buildSeoStaticContainerHtml, type SeoNoscriptContext } from './seo-noscript';
import { getAllArchiveRouteConfigs, getDayPath } from './torikumi-routes';
import { CURRENT_BASHO_ID } from './current-basho';

function makeContext(payloads: Record<string, unknown>): SeoNoscriptContext & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    fetchJson: async (path: string) => {
      calls.push(path);
      if (path in payloads) return payloads[path];
      if (path.startsWith('/api/v1/archive/')) {
        const filePath = join(process.cwd(), 'public', path.slice(1));
        if (existsSync(filePath)) return JSON.parse(readFileSync(filePath, 'utf8'));
      }
      return null;
    },
  };
}

const baseBanzuke = {
  bashoName: '九月場所',
  year: '令和八年',
  updatedAt: '2026-09-13T18:08:17+09:00',
  makuuchi: [
    {
      title: '横綱',
      east: [{ id: 4227, name: '大の里', yomi: 'おおのさと', rank: '横綱', side: 'east' }],
      west: [{ id: 3842, name: '豊昇龍', yomi: 'ほうしょうりゅう', rank: '横綱', side: 'west' }],
    },
  ],
  juryo: [],
};

const baseRikishi = {
  updatedAt: '2026-08-31T07:40:28+09:00',
  rikishi: [
    { id: 4227, name: '大の里', yomi: 'おおのさと', currentRank: '横綱' },
    { id: 3842, name: '豊昇龍', yomi: 'ほうしょうりゅう', currentRank: '横綱' },
  ],
};

const baseOfficials = {
  retrievedAt: '2026-08-12T00:27:59Z',
  officials: [{ id: 1986, name: '木村 庄之助', yomi: 'きむら しょうのすけ', rank: '立行司' }],
};

describe('buildSeoNoscriptHtml', () => {
  it('renders current basho and hub links for the homepage', async () => {
    const ctx = makeContext({});
    const html = await buildSeoNoscriptHtml('/', 'o-sumo | 大相撲 番付・星取表', ctx);
    expect(html).not.toBeNull();
    expect(html).toContain('<h1>o-sumo | 大相撲 番付・星取表</h1>');
    expect(html).toContain('/archives/');
    expect(html).toContain('/rikishi/');
    expect(html).toContain('/kimarite/');
    expect(html).toContain('番付');
    expect(html).toContain('取組予定');
    expect(html).toContain('取組・星取表');
    expect(html).toContain('/202701-banzuke/');
    expect(html).toContain('/202701-yotei/');
    expect(html).toContain('/202701-torikumi/');
    expect(html).not.toMatch(/href="\/202701-(banzuke|yotei|torikumi)"(?!\/)/);
  });

  it('renders a kimarite list for /kimarite/', async () => {
    const ctx = makeContext({});
    const html = await buildSeoNoscriptHtml('/kimarite/', '決まり手一覧 | o-sumo', ctx);
    expect(html).not.toBeNull();
    expect(html).toContain('<noscript');
    expect(html).toContain('寄り切り');
    expect(html).toContain('<h1>決まり手一覧 | o-sumo</h1>');
    // Sanity-check a few category headings.
    expect(html).toContain('基本');
    expect(html).toContain('投げ');
  });

  it('renders an archives list from the archive route configs', async () => {
    const ctx = makeContext({});
    const html = await buildSeoNoscriptHtml('/archives/', '大相撲の場所別アーカイブ | o-sumo', ctx);
    expect(html).toContain('2026年9月場所');
    expect(html).toContain('2026年7月場所');
    expect(html).toContain('/202609-banzuke/');

    const configs = getAllArchiveRouteConfigs();
    expect(configs.length).toBeGreaterThan(0);
    const hrefs = [...html!.matchAll(/href="([^"]+)"/g)].map((match) => match[1]);
    const expectedHrefs = configs.flatMap((config) => [config.banzukePath, config.resultPath, config.schedulePath]);
    expect(hrefs).toEqual(expectedHrefs);
    for (const href of expectedHrefs) {
      expect(href.endsWith('/')).toBe(true);
      expect(href).toMatch(/^\/\d{6}-(banzuke|torikumi|yotei)\/$/);
    }
    expect(html).not.toMatch(/href="\/\d{6}-(banzuke|torikumi|yotei)"(?!\/)/);
  });

  it('links every published daily page from each basho torikumi and yotei hub', async () => {
    const ctx = makeContext({});
    const missing: string[] = [];

    for (const config of getAllArchiveRouteConfigs()) {
      for (const mode of ['result', 'schedule'] as const) {
        const hubPath = mode === 'result' ? config.resultPath : config.schedulePath;
        const html = await buildSeoNoscriptHtml(hubPath, 'hub', ctx);
        const days = (mode === 'result' ? config.archive.resultDays : config.archive.scheduleDays) ?? [];
        const published = days.filter((day) => day.status === 'published');
        // 開催前の現行場所だけは未発表の日がnormal。確定済みアーカイブは
        // published 日が必ず存在する（0 件なら凍結スナップショットが壊れている）。
        if (config.monthKey !== CURRENT_BASHO_ID) {
          expect(published.length).toBeGreaterThan(0);
        } else {
          expect(days.length).toBe(15);
        }
        for (const day of published) {
          const dayPath = getDayPath(day, mode);
          expect(dayPath.endsWith('/')).toBe(true);
          if (!html?.includes(`href="${dayPath}"`)) {
            missing.push(`${hubPath} -> ${dayPath}`);
          }
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it('renders the rikishi index for /rikishi/', async () => {
    const ctx = makeContext({ '/api/v1/rikishi.json': baseRikishi });
    const html = await buildSeoNoscriptHtml('/rikishi/', '力士一覧 | o-sumo', ctx);
    expect(html).toContain('横綱');
    expect(html).toContain('大の里');
    expect(html).toContain('/rikishi/4227/');
    expect(ctx.calls).toContain('/api/v1/rikishi.json');
  });

  it('renders the gyoji list for /gyoji/', async () => {
    const ctx = makeContext({ '/api/v1/gyoji.json': baseOfficials });
    const html = await buildSeoNoscriptHtml('/gyoji/', '行司名鑑 | o-sumo', ctx);
    expect(html).toContain('木村 庄之助');
    expect(html).toContain('/gyoji/1986/');
  });

  it('renders the yobidashi list for /yobidashi/', async () => {
    const ctx = makeContext({ '/api/v1/yobidashi.json': baseOfficials });
    const html = await buildSeoNoscriptHtml('/yobidashi/', '呼出名鑑 | o-sumo', ctx);
    expect(html).toContain('木村 庄之助');
    expect(html).toContain('/yobidashi/1986/');
  });

  it('renders a frozen snapshot for an archived banzuke from archive JSON', async () => {
    const ctx = makeContext({});
    const html = await buildSeoNoscriptHtml('/202603-banzuke/', '2026年3月場所 番付 | o-sumo', ctx);
    expect(html).toContain('2026年3月場所 番付 | o-sumo');
    expect(html).toContain('豊昇龍');
    expect(html).toContain('更新');
    expect(ctx.calls).not.toContain('/api/v1/banzuke.json');
    expect(ctx.calls).toContain('/api/v1/archive/202603.json');
  });

  it('renders the current January basho banzuke from live JSON', async () => {
    const currentBanzuke = {
      ...baseBanzuke,
      bashoName: '一月場所',
      updatedAt: '2026-12-21T07:54:35+09:00',
      makuuchi: [],
      juryo: [{
        title: '十両',
        east: [{ id: 4356, name: '竜鳳', yomi: 'りゅうほう', rank: '十両14', side: 'east' }],
        west: [],
      }],
    };
    const ctx = makeContext({ '/api/v1/banzuke.json': currentBanzuke });
    const html = await buildSeoNoscriptHtml('/202701-banzuke/', '2027年1月場所 番付 | o-sumo', ctx);
    expect(html).toContain('十両');
    expect(html).toContain('竜鳳');
    expect(html).toContain('/rikishi/4356/');
    expect(html).toContain('更新');
    expect(ctx.calls).toContain('/api/v1/banzuke.json');
  });

  it('renders the frozen September banzuke without fetching current JSON', async () => {
    const ctx = makeContext({});
    const html = await buildSeoNoscriptHtml('/202609-banzuke/', '2026年9月場所 番付 | o-sumo', ctx);
    expect(html).toContain('大の里');
    expect(html).toContain('/rikishi/4227/');
    expect(html).toContain('更新');
    expect(ctx.calls).not.toContain('/api/v1/banzuke.json');
    expect(ctx.calls).toContain('/api/v1/archive/202609.json');
  });

  it('renders the month hub day list for /202609-yotei/', async () => {
    const ctx = makeContext({});
    const html = await buildSeoNoscriptHtml('/202609-yotei/', '2026年9月場所 取組予定 | o-sumo', ctx);
    expect(html).toContain('<h1>2026年9月場所 取組予定 | o-sumo</h1>');
    expect(html).toContain('/20260913-yotei/');
    expect(html).toContain('初日');
  });

  it('renders the day route with kanji names from banzuke.json for /20260913-yotei/', async () => {
    const ctx = makeContext({});
    const html = await buildSeoNoscriptHtml('/20260913-yotei/', '2026年9月場所 初日 取組予定 | o-sumo', ctx);
    expect(html).toContain('<h1>2026年9月場所 初日 取組予定 | o-sumo</h1>');
    // The bundled fixture has actual matches for 初日; verify the day table renders.
    expect(html).toContain('幕内');
    expect(ctx.calls).not.toContain('/api/v1/banzuke.json');
    expect(ctx.calls).toContain('/api/v1/archive/202609.json');
  });

  it('fetches current banzuke JSON for a January day route', async () => {
    const ctx = makeContext({ '/api/v1/banzuke.json': baseBanzuke });
    const html = await buildSeoNoscriptHtml('/20270110-yotei/', '2027年1月場所 初日 取組予定 | o-sumo', ctx);
    expect(html).toContain('<h1>2027年1月場所 初日 取組予定 | o-sumo</h1>');
    expect(ctx.calls).toContain('/api/v1/banzuke.json');
  });

  it('renders profile H1 with name for /rikishi/{id}/ when the payload is reused', async () => {
    const payload = { rikishi: [{ id: 4227, name: '大の里', yomi: 'おおのさと', currentRank: '横綱' }] };
    // Simulate the share-collection path passing its already-loaded payload.
    const profileCtx: SeoNoscriptContext = {
      fetchJson: async (path: string) => (path === '/api/v1/rikishi.json' ? payload : null),
    };
    const html = await buildSeoNoscriptHtml('/rikishi/4227/', '大の里 | 力士プロフィール | o-sumo', profileCtx);
    expect(html).toContain('大の里');
    expect(html).toContain('横綱');
    expect(html).toContain('力士プロフィール');
  });

  it('escapes HTML in profile names so a name like "<bad>" is safe', async () => {
    const payload = { rikishi: [{ id: 1, name: '<script>alert(1)</script>', yomi: 'test', currentRank: '前頭' }] };
    const ctx: SeoNoscriptContext = {
      fetchJson: async (path: string) => (path === '/api/v1/rikishi.json' ? payload : null),
    };
    const html = await buildSeoNoscriptHtml('/rikishi/1/', '<bad>', ctx);
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('returns null for unknown routes', async () => {
    const ctx = makeContext({});
    expect(await buildSeoNoscriptHtml('/this-does-not-exist/', '404 ページが見つかりません | o-sumo', ctx)).toBeNull();
  });

  it('returns null for /rikishi/{not-a-number}/', async () => {
    const ctx = makeContext({});
    expect(await buildSeoNoscriptHtml('/rikishi/abc/', '...', ctx)).toBeNull();
  });

  it('renders full rikishi profile fields from /api/v1/rikishi/{id}.json', async () => {
    const detail = JSON.parse(readFileSync(join(process.cwd(), 'public/api/v1/rikishi/4227.json'), 'utf8'));
    const ctx = makeContext({ '/api/v1/rikishi/4227.json': detail });
    const html = await buildSeoStaticContainerHtml('/rikishi/4227/', '大の里 | 力士プロフィール | o-sumo', ctx);
    expect(html).not.toBeNull();
    expect(html).toContain('id="seo-static-content"');
    expect(html).not.toContain('class="sr-only"');
    expect(html).toContain('data-o-sumo-seo="static"');
    expect(html).not.toContain('<noscript');
    expect(html).toContain('石川県河北郡津幡町');
    expect(html).toContain('190cm');
    expect(html).toContain('188kg');
    expect(html).toContain('令和五年五月場所');
    expect(html).toContain('214勝 74敗 26休');
  });

  it('renders full official profile fields from /api/v1/gyoji/{id}.json', async () => {
    const detail = JSON.parse(readFileSync(join(process.cwd(), 'public/api/v1/gyoji/1987.json'), 'utf8'));
    const ctx = makeContext({ '/api/v1/gyoji/1987.json': detail });
    const html = await buildSeoStaticContainerHtml('/gyoji/1987/', '木村 庄之助 | 行司プロフィール | o-sumo', ctx);
    expect(html).not.toBeNull();
    expect(html).toContain('森田 善光');
    expect(html).toContain('春日野');
    expect(html).toContain('神奈川県横浜市鶴見区');
    expect(html).toContain('1979-09');
    expect(html).toContain('改名歴');
    expect(html).toContain('式守 伊之助 → 木村 庄之助');
  });

  it('omits a single-entry name history from the SEO official profile fields', async () => {
    const detail = {
      id: 1991, kind: 'gyoji', name: '木村 元基', yomi: 'きむら もとき', rank: '幕内行司', rankCode: 'makuuchi-gyoji',
      realName: '本名', affiliation: '所属部屋', birthplace: '東京都', birthDate: '1970-01-01', adoptedAt: '1990-01',
      nameHistory: ['木村 元基'], retrievedAt: '2026-08-12T00:27:59Z',
    };
    const ctx = makeContext({ '/api/v1/gyoji/1991.json': detail });
    const html = await buildSeoStaticContainerHtml('/gyoji/1991/', '木村 元基 | 行司プロフィール | o-sumo', ctx);
    expect(html).not.toBeNull();
    expect(html).not.toContain('改名歴');
  });

  it('excludes /my-rikishi/ and renders public informational pages', async () => {
    const ctx = makeContext({});
    expect(await buildSeoStaticContainerHtml('/my-rikishi/', 'マイ力士 | o-sumo', ctx)).toBeNull();
    for (const [path, keyword] of [
      ['/compare/', '合口'],
      ['/analytics/', '集計'],
      ['/about/', '日本相撲協会'],
      ['/privacy/', 'Google'],
      ['/terms/', '利用条件'],
    ] as const) {
      const html = await buildSeoStaticContainerHtml(path, `${path} | o-sumo`, ctx);
      expect(html).toContain(keyword);
    }
  });
});
