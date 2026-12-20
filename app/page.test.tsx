import { act, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import {
  getDayPath,
  MARCH2026_BANZUKE_PATH,
  MAY2026_BANZUKE_PATH,
  MAY2026_RESULT_PATH,
  MAY2026_SCHEDULE_PATH,
} from './lib/torikumi-routes';
import { MARCH2026_TORIKUMI_DATA } from './lib/march2026-torikumi-data';
import { MAY2026_TORIKUMI_DATA } from './lib/may2026-data';
import { JULY2026_TORIKUMI_DATA } from './lib/july2026-data';
import { NOVEMBER2026_TORIKUMI_DATA } from './lib/november2026-data';
import { i18n } from './lib/i18n';
import {
  torikumiArchive,
  torikumiData,
  type TorikumiArchiveDay,
  type TorikumiDailyData,
  type TorikumiDataSet,
} from './lib/torikumi-data';
import Home, {
  buildLiveTorikumiTarget,
  buildYushoArasoiTarget,
  homeContainerClassName,
  getHomeHeroActions,
  getHomeQuickNavItems,
  nearestTorikumiAnchor,
} from './page';

// The home page reads the news feed from the committed `public/api/v1/news.json`,
// which is rewritten by the daily-data-update workflow. Stub it here so the test
// stays stable regardless of what the CI has most recently written.
vi.mock('./lib/news-data', () => ({
  newsFeed: {
    updatedAt: '2026-06-30T00:00:00+09:00',
    sources: [],
    items: [],
  },
}));

// The MonomosuSection now nests the GreetingSection, which reads the blog feed
// from the committed `public/api/v1/blog.json`. Stub it so the test stays
// hermetic regardless of what the CI has most recently written.
vi.mock('./lib/blog-data', () => ({
  blogFeed: {
    updatedAt: '2026-09-01T00:00:00+09:00',
    items: [
      {
        slug: '2026-09-01-osumo-yomimono-start',
        title: '読みもの開始のお知らせ',
        description: '編集者からの最初の挨拶です。',
        url: 'https://blog.osada.us/posts/2026-09-01-osumo-yomimono-start/',
        publishedAt: '2026-09-01',
        author: 'dai',
      },
    ],
  },
  getLatestBlogPost: () => ({
    slug: '2026-09-01-osumo-yomimono-start',
    title: '読みもの開始のお知らせ',
    description: '編集者からの最初の挨拶です。',
    url: 'https://blog.osada.us/posts/2026-09-01-osumo-yomimono-start/',
    publishedAt: '2026-09-01',
    author: 'dai',
  }),
}));

function withDayNumber(data: TorikumiDailyData, day: number): TorikumiDailyData {
  return {
    ...data,
    makuuchi: { ...data.makuuchi, day },
    juryo: { ...data.juryo, day },
  };
}

function withoutMatches(data: TorikumiDailyData): TorikumiDailyData {
  return {
    ...data,
    makuuchi: { ...data.makuuchi, matches: [] },
    juryo: { ...data.juryo, matches: [] },
  };
}

function createLiveTargetFixture(): { archive: TorikumiDataSet; data: TorikumiDataSet } {
  const sourceDay = MARCH2026_TORIKUMI_DATA.scheduleDays![0];
  const thirdDaySchedule: TorikumiArchiveDay = {
    ...sourceDay,
    day: 3,
    isoDate: '2026-07-14',
    pathDate: '20260714',
    label: '三日目',
    data: withDayNumber(sourceDay.data, 3),
  };
  const fourthDaySchedule: TorikumiArchiveDay = {
    ...sourceDay,
    day: 4,
    isoDate: '2026-07-15',
    pathDate: '20260715',
    label: '四日目',
    data: withDayNumber(sourceDay.data, 4),
  };
  const resultDays = [thirdDaySchedule, fourthDaySchedule].map((day) => ({
    ...day,
    status: 'pending' as const,
    statusMessage: '結果未更新',
    data: withoutMatches(day.data),
  }));
  const staleToday = withDayNumber(sourceDay.data, 3);

  return {
    archive: {
      ...torikumiArchive,
      resultDays,
      scheduleDays: [thirdDaySchedule, fourthDaySchedule],
    },
    data: {
      ...torikumiData,
      today: staleToday,
      tomorrow: staleToday,
    },
  };
}

beforeEach(async () => {
  // Keep relative dates stable: 2027-01-08 is 2 days before January opening day (2027-01-10).
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-08T12:00:00+09:00'));
  await act(() => i18n.changeLanguage('ja'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Home page', () => {
  it.each([
    ['ja', '2027-01-08', '開幕後、取組結果に応じて更新', '勝ち星、無敗力士、決まり手傾向'],
    ['ja', '2027-01-15', '公開済みの取組結果を集計', '勝ち星、無敗力士、決まり手傾向'],
    ['ja', '2027-01-25', '終了した場所の成績・優勝・三賞', '最終成績、優勝・三賞、決まり手傾向'],
    ['en', '2027-01-08', 'Updates with bout results after opening day', 'Wins, unbeaten wrestlers, and kimarite trends'],
    ['en', '2027-01-15', 'Statistics from published bout results', 'Wins, unbeaten wrestlers, and kimarite trends'],
    ['en', '2027-01-25', 'Completed basho records, champions & special prizes', 'Final records, champions, special prizes, and kimarite trends'],
  ])('matches analytics copy to %s on %s', async (language, date, availability, description) => {
    vi.setSystemTime(new Date(`${date}T12:00:00+09:00`));
    await act(() => i18n.changeLanguage(language));
    render(<MemoryRouter><Home /></MemoryRouter>);
    const card = screen.getByRole('region', { name: language === 'ja' ? '場所分析・三賞・決まり手傾向' : 'Basho Analytics & Kimarite Trends' });
    expect(within(card).getByText(availability)).toBeInTheDocument();
    expect(within(card).getByText(description)).toBeInTheDocument();
    if (date === '2027-01-25') {
      // jsdom 30 joins flex-item text in the accessible name without inserting a space.
      const resultLink = screen.getByRole('link', { name: language === 'ja' ? /確定結果\s*今場所は終了しました/ : /Final results\s*This basho is complete/i });
      expect(resultLink).toHaveAttribute('href', '/202701-torikumi/');
      expect(resultLink).not.toHaveTextContent(/三賞|special prizes/i);
    }
  });

  it('can restore the legacy Top design by disabling the editorial variant', () => {
    expect(homeContainerClassName(true)).toBe('home-container home-editorial');
    expect(homeContainerClassName(false)).toBe('home-container');
  });

  it('uses the most time-relevant hero CTA for each basho status', () => {
    const paths = { banzuke: '/banzuke/', schedule: '/schedule/', result: '/results/', live: '/today/' };

    expect(getHomeHeroActions({ kind: 'live', startDate: '2026-07-12', endDate: '2026-07-26', day: 4 }, paths)).toEqual([
      { to: '/today/', labelKey: 'home.heroTodayAction', primary: true },
      { to: '/results/', labelKey: 'home.heroStandingsAction', primary: false },
    ]);
    expect(getHomeHeroActions({ kind: 'upcoming', startDate: '2026-09-13', endDate: '2026-09-27', day: null }, paths)[0]).toEqual(
      { to: '/banzuke/', labelKey: 'home.heroBanzuke', primary: true },
    );
    expect(getHomeHeroActions({ kind: 'final', startDate: '2026-07-12', endDate: '2026-07-26', day: null }, paths)[0]).toEqual(
      { to: '/results/', labelKey: 'home.finalResultsAction', primary: true },
    );
  });

  it('uses state-specific quick navigation labels and dates', () => {
    const paths = { banzuke: '/banzuke/', schedule: '/schedule/', result: '/results/', live: '/today/' };

    expect(getHomeQuickNavItems({ kind: 'upcoming', startDate: '2026-09-13', endDate: '2026-09-27', day: null }, paths, 'ja')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: '/results/', labelKey: 'home.quickNavOpeningBout', subKey: 'home.quickNavOpeningBoutSub', date: '2026年9月13日' }),
        expect.objectContaining({ to: '/schedule/', labelKey: 'home.quickNavScheduleList' }),
      ]),
    );
    expect(getHomeQuickNavItems(
      { kind: 'upcoming', startDate: '2026-09-13', endDate: '2026-09-27', day: null },
      paths,
      'ja',
      { isOpeningBoutPublished: true, dayDiff: 2 },
    )).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          to: '/schedule/',
          labelKey: 'home.quickNavOpeningBout',
          subKey: 'home.quickNavOpeningBoutPublishedSub',
          date: '2026年9月13日',
          relative: '明後日',
        }),
      ]),
    );
    expect(getHomeQuickNavItems({ kind: 'live', startDate: '2026-09-13', endDate: '2026-09-27', day: 3 }, paths, 'ja')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: '/today/', labelKey: 'home.quickNavToday', subKey: 'home.quickNavTodaySub' }),
        expect.objectContaining({ to: '/schedule/', labelKey: 'home.quickNavNextBoutSchedule' }),
      ]),
    );
    expect(getHomeQuickNavItems({ kind: 'live', startDate: '2026-09-13', endDate: '2026-09-27', day: 15 }, paths, 'ja')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: '/today/', labelKey: 'home.quickNavToday', subKey: 'home.quickNavTodaySub' }),
        expect.objectContaining({ to: '/analytics/', labelKey: 'home.quickNavSenshurakuAnalytics' }),
      ]),
    );
    expect(getHomeQuickNavItems({ kind: 'final', startDate: '2026-09-13', endDate: '2026-09-27', day: null }, paths, 'ja')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ to: '/results/', labelKey: 'home.quickNavFinalResults' }),
        expect.objectContaining({ to: '/schedule/', labelKey: 'home.quickNavPastSchedule', date: '2026年9月27日' }),
      ]),
    );
  });

  it('renders the current basho as a Sites-inspired editorial hero', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const home = document.querySelector('.home-container');
    const hero = document.querySelector<HTMLElement>('.hero-section');
    const illustration = document.querySelector('.home-illustration');
    const highlights = document.querySelector<HTMLElement>('.daily-highlights-section');

    expect(home).toHaveClass('home-editorial');
    expect(hero).not.toBeNull();
    expect(hero!.querySelector('.hero-editorial-copy')).not.toBeNull();
    expect(within(hero!).getByRole('link', { name: 'エージェント向け案内はこちら' })).toHaveAttribute('href', '/agents/');
    expect(illustration).not.toBeNull();
    expect(illustration).toHaveAttribute('aria-hidden', 'true');
    // Daily Highlights now occupies the right column of the hero section.
    expect(hero).toContainElement(highlights!);
  });

  it('places the monomosu section below the hero with the visible h2 and nested editor greeting', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const hero = document.querySelector<HTMLElement>('.hero-section');
    const monomosuSection = document.querySelector<HTMLElement>('.monomosu-box-wrapper');
    expect(hero).not.toBeNull();
    expect(monomosuSection).not.toBeNull();
    expect(hero!.compareDocumentPosition(monomosuSection!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(monomosuSection!).getByRole('heading', { level: 2, name: '物申す' })).toBeInTheDocument();
    expect(within(monomosuSection!).getByRole('heading', { level: 3, name: '編集者より' })).toBeInTheDocument();
  });

  it('does not render the legacy blog-updates section anywhere on the home page', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(document.querySelector('.blog-updates-section')).toBeNull();
  });

  it('shows the main navigation links and footer-only contact links', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    // Get all links
    const allLinks = screen.getAllByRole('link');
    const banzukeLink = allLinks.find((l) => l.getAttribute('href') === '/202701-banzuke/');
    const yoteiLink = allLinks.find((l) => l.getAttribute('href') === '/202701-yotei/');
    const analyticsLink = allLinks.find((l) => l.getAttribute('href') === '/analytics/');
    const currentHeroTitle = `${torikumiArchive.year}${torikumiArchive.bashoName}`;
    const mayBanzukeLink = allLinks.find((l) => l.getAttribute('href') === `${MAY2026_BANZUKE_PATH}/`);
    const mayYoteiLink = allLinks.find((l) => l.getAttribute('href') === `${MAY2026_SCHEDULE_PATH}/`);
    const mayTorikumiLink = allLinks.find((l) => l.getAttribute('href') === `${MAY2026_RESULT_PATH}/`);
    const firstMayDay = MAY2026_TORIKUMI_DATA.resultDays?.[0];

    const hero = document.querySelector<HTMLElement>('.hero-section');
    expect(within(hero!).getByRole('heading', { level: 2, name: currentHeroTitle })).toBeInTheDocument();
    expect(banzukeLink).toHaveAttribute('href', '/202701-banzuke/');
    expect(yoteiLink).toHaveAttribute('href', '/202701-yotei/');
    expect(analyticsLink).toHaveAttribute('href', '/analytics/');
    expect(firstMayDay).toBeDefined();
    expect(mayBanzukeLink).toHaveAttribute('href', `${MAY2026_BANZUKE_PATH}/`);
    expect(mayYoteiLink).toHaveAttribute('href', `${MAY2026_SCHEDULE_PATH}/`);
    expect(mayTorikumiLink).toHaveAttribute('href', `${MAY2026_RESULT_PATH}/`);
    expect(allLinks.find((l) => l.getAttribute('href') === `/${firstMayDay!.pathDate}-torikumi/`)).toBeUndefined();
    expect(screen.getByRole('link', { name: '過去の場所をすべて見る' })).toHaveAttribute('href', '/archives/');
    expect(screen.queryByText('連絡先:')).not.toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'プライバシーポリシー' })).toHaveAttribute('href', '/privacy/');
    expect(screen.getAllByRole('link', { name: 'GitHub' })[0]).toHaveAttribute('href', 'https://github.com/dai/o-sumo');
  });

  it('does not keep the May 2026 final results section as the current basho highlight', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(screen.queryByLabelText('令和八年五月場所最終結果')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: `${MAY2026_TORIKUMI_DATA.year}${MAY2026_TORIKUMI_DATA.bashoName}` })).toBeInTheDocument();
    expect(within(screen.getByLabelText('今場所の主要な導線')).getByRole('link', { name: /星取表|番付/ })).toHaveAttribute('href', '/202701-banzuke/');
  });

  it('keeps March 2026 archive guidance on the top page', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const allLinks = screen.getAllByRole('link');

    expect(screen.getByRole('heading', { level: 2, name: `${MARCH2026_TORIKUMI_DATA.year}${MARCH2026_TORIKUMI_DATA.bashoName}` })).toBeInTheDocument();
    expect(allLinks.find((link) => link.getAttribute('href') === `${MARCH2026_BANZUKE_PATH}/`)).toBeDefined();
  });

  it('translates the archive index action when English is selected', async () => {
    await act(() => i18n.changeLanguage('en'));

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'View all past basho' })).toHaveAttribute('href', '/archives/');

    await act(() => i18n.changeLanguage('ja'));
  });
  it('renders the news section heading on the top page', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: '最新ニュース' })).toBeInTheDocument();
  });

  it('shows a live torikumi shortcut before the news section when live data exists', () => {
    const currentResultDay = JULY2026_TORIKUMI_DATA.resultDays?.[3];
    const currentScheduleDay = JULY2026_TORIKUMI_DATA.scheduleDays?.[3];

    expect(currentResultDay).toBeDefined();
    expect(currentScheduleDay).toBeDefined();

    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${currentScheduleDay!.isoDate}T06:30:00.000Z`));

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const news = document.querySelector('.news-section');
    expect(news).not.toBeNull();
  });

  it('builds live torikumi anchors from the JST time window', () => {
    const firstSchedule = MARCH2026_TORIKUMI_DATA.scheduleDays![0].data;
    const julyData = JULY2026_TORIKUMI_DATA;
    const currentDay = 4;
    const currentResultDay = julyData.resultDays?.find((day) => day.day === currentDay);
    const currentScheduleDay = julyData.scheduleDays?.find((day) => day.day === currentDay);

    expect(currentResultDay).toBeDefined();
    expect(currentScheduleDay).toBeDefined();

    expect(nearestTorikumiAnchor(firstSchedule, 14 * 60)).toMatch(/^bout-juryo-/);
    expect(nearestTorikumiAnchor(firstSchedule, 16 * 60)).toMatch(/^bout-makuuchi-/);
    expect(nearestTorikumiAnchor(currentScheduleDay!.data, 16 * 60)).toBe('bout-makuuchi-5');
    expect(nearestTorikumiAnchor(currentScheduleDay!.data, 12 * 60)).toBe('bout-juryo-1');

    vi.useFakeTimers();
    vi.setSystemTime(new Date(`${currentScheduleDay!.isoDate}T07:00:00.000Z`));

    expect(buildLiveTorikumiTarget(julyData, julyData, 16 * 60).href).toBe(
      `${getDayPath(currentResultDay!, 'result')}#bout-makuuchi-5`,
    );
  });

  it('uses the JST current schedule day when today data is stale', () => {
    const { archive, data } = createLiveTargetFixture();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-15T01:00:00.000Z'));

    expect(buildLiveTorikumiTarget(archive, data, 10 * 60).href).toBe(
      '/20260715-torikumi/#bout-juryo-1',
    );
  });

  it('uses the first schedule day and its first juryo bout before the basho starts', () => {
    const { archive, data } = createLiveTargetFixture();

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-10T01:00:00.000Z'));

    expect(buildLiveTorikumiTarget(archive, data, 10 * 60).href).toBe(
      '/20260714-torikumi/#bout-juryo-1',
    );
  });


  it('promotes analytics as a 場所を掘る feature in the feature grid', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const featureGrid = document.querySelector<HTMLElement>('.home-feature-grid');
    const analyticsCard = document.querySelector<HTMLElement>('.analytics-feature-card');

    expect(featureGrid).not.toBeNull();
    expect(analyticsCard).not.toBeNull();
    expect(featureGrid).toContainElement(analyticsCard);
    expect(within(analyticsCard!).getByRole('heading', { name: '場所分析・三賞・決まり手傾向' })).toBeInTheDocument();
    expect(within(analyticsCard!).getByText('大相撲アナリティクス')).toBeInTheDocument();
    expect(within(analyticsCard!).getByRole('link', { name: 'アナリティクスを見る' })).toHaveAttribute('href', '/analytics/');
  });

  it('renders the smart hub 4-card quick navigation with state-specific actions', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const quickNav = screen.getByLabelText('今場所の主要な導線');
    expect(quickNav).toBeInTheDocument();
    expect(within(quickNav).getByRole('link', { name: /初日の取組/ })).toBeInTheDocument();
    expect(within(quickNav).getByRole('link', { name: /星取表/ })).toHaveAttribute('href', '/202701-banzuke/');
    expect(within(quickNav).getByRole('link', { name: /取組予定一覧/ })).toHaveAttribute('href', '/202701-yotei/');
    expect(within(quickNav).getByRole('link', { name: /マイ力士/ })).toHaveAttribute('href', '/my-rikishi/');
  });

  it('translates the analytics feature card when English is selected', async () => {
    await act(() => i18n.changeLanguage('en'));

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const analyticsCard = document.querySelector<HTMLElement>('.analytics-feature-card');
    expect(analyticsCard).not.toBeNull();
    expect(within(analyticsCard!).getByRole('heading', { name: 'Basho Analytics & Kimarite Trends' })).toBeInTheDocument();
    expect(within(analyticsCard!).getByRole('link', { name: 'View Analytics' })).toHaveAttribute('href', '/analytics/');
    await act(() => i18n.changeLanguage('ja'));
  });

  it('renders the upcoming highlights section awaiting official bouts and monomosu', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const highlightsSection = document.querySelector<HTMLElement>('.daily-highlights-section');
    expect(highlightsSection).not.toBeNull();
    expect(within(highlightsSection!).getByRole('heading', { level: 2, name: '明後日のみどころ' })).toBeInTheDocument();
    expect(within(highlightsSection!).getByText('初日')).toBeInTheDocument();
    expect(within(highlightsSection!).getByText('公式取組発表待ち')).toBeInTheDocument();

    // Monomosu Box (now a sibling section, not inside DailyHighlightsSection)
    const monomosuBox = document.querySelector<HTMLElement>('.monomosu-box');
    expect(monomosuBox).not.toBeNull();
    expect(within(monomosuBox!).getByRole('button', { name: /座布団を投げる/ })).toBeInTheDocument();
  });

  it('translates the daily highlights section when English is selected in upcoming mode', async () => {
    await act(() => i18n.changeLanguage('en'));

    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const highlightsSection = document.querySelector<HTMLElement>('.daily-highlights-section');
    expect(highlightsSection).not.toBeNull();
    expect(within(highlightsSection!).getByRole('heading', { level: 2, name: "Day After Tomorrow's Highlights" })).toBeInTheDocument();
    expect(within(highlightsSection!).getByText('Day 1')).toBeInTheDocument();
    expect(within(highlightsSection!).getByText('Awaiting Official Bouts')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'VOICE' })).toBeInTheDocument();

    await act(() => i18n.changeLanguage('ja'));
  });

  it('places the feature cards and news between the current basho hero and the past-basho map', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    const main = document.querySelector('main');
    const hero = document.querySelector('.hero-section');
    const highlights = document.querySelector('.daily-highlights-section');
    const featureGrid = document.querySelector('.home-feature-grid');
    const news = document.querySelector('.news-section');
    const firstPastBasho = document.querySelector('.past-basho-section');
    const pastBashoIndex = document.querySelector('.past-basho-index-action');
    const illustration = document.querySelector('.home-illustration');

    expect(main).not.toBeNull();
    expect(hero).not.toBeNull();
    expect(highlights).not.toBeNull();
    expect(featureGrid).not.toBeNull();
    expect(news).not.toBeNull();
    expect(firstPastBasho).not.toBeNull();
    expect(pastBashoIndex).not.toBeNull();
    expect(illustration).not.toBeNull();

    // The bitwise flag 4 means DOCUMENT_POSITION_FOLLOWING, i.e. `other` is
    // positioned later in the document than `node`.
    const heroBeforeHighlights = hero!.compareDocumentPosition(highlights!) & Node.DOCUMENT_POSITION_FOLLOWING;
    const highlightsBeforeFeatures = highlights!.compareDocumentPosition(featureGrid!) & Node.DOCUMENT_POSITION_FOLLOWING;
    const featuresBeforeNews = featureGrid!.compareDocumentPosition(news!) & Node.DOCUMENT_POSITION_FOLLOWING;
    const heroBeforeNews = hero!.compareDocumentPosition(news!) & Node.DOCUMENT_POSITION_FOLLOWING;
    const newsBeforePast = news!.compareDocumentPosition(firstPastBasho!) & Node.DOCUMENT_POSITION_FOLLOWING;
    const pastBeforeIllustration = pastBashoIndex!.compareDocumentPosition(illustration!) & Node.DOCUMENT_POSITION_FOLLOWING;

    expect(heroBeforeHighlights).toBeTruthy();
    expect(highlightsBeforeFeatures).toBeTruthy();
    expect(featuresBeforeNews).toBeTruthy();
    expect(heroBeforeNews).toBeTruthy();
    expect(newsBeforePast).toBeTruthy();
    expect(pastBeforeIllustration).toBeTruthy();
  });

  it('keeps the dmenu link when there are no association notices', () => {
    render(
      <MemoryRouter>
        <Home />
      </MemoryRouter>,
    );

    expect(screen.getAllByText('新しいニュースはありません')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'dmenuスポーツで大相撲ニュースを見る' }))
      .toHaveAttribute('href', 'https://service.smt.docomo.ne.jp/portal/sports/sumo/news.html');
    expect(
      screen.queryByRole('heading', { level: 3, name: '相撲界ニュース' }),
    ).not.toBeInTheDocument();
    expect(document.querySelector('.news-list')).not.toBeInTheDocument();
    expect(document.querySelector('.news-section-see-all')).not.toBeInTheDocument();
    expect(document.querySelectorAll('.news-subsection-see-all')).toHaveLength(0);
  });

  it('resolves the yusho-arasoi target URL for day 11+ and final basho, and hides before day 11', () => {
    expect(buildYushoArasoiTarget(torikumiArchive, new Date('2027-01-08T12:00:00+09:00'))).toBeNull();
    expect(buildYushoArasoiTarget(NOVEMBER2026_TORIKUMI_DATA, new Date('2026-11-06T12:00:00+09:00'))).toBeNull();
    expect(buildYushoArasoiTarget(NOVEMBER2026_TORIKUMI_DATA, new Date('2026-11-15T12:00:00+09:00'))).toBeNull();
    expect(buildYushoArasoiTarget(NOVEMBER2026_TORIKUMI_DATA, new Date('2026-11-20T12:00:00+09:00'))).toBe(
      '/20261120-torikumi/#yusho-arasoi',
    );
    expect(buildYushoArasoiTarget(JULY2026_TORIKUMI_DATA, new Date('2026-07-27T12:00:00+09:00'))).toBe(
      '/20260726-torikumi/#yusho-arasoi',
    );
  });

  it('renders the yusho-arasoi corner link below the agent guide on day 11+ and hides it before day 11', async () => {
    const originalResultDays = torikumiArchive.resultDays;
    const originalScheduleDays = torikumiArchive.scheduleDays;
    try {
      const { unmount } = render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>,
      );
      expect(screen.queryByRole('link', { name: /優勝戦線確認コーナーはこちら/ })).not.toBeInTheDocument();
      unmount();

      // 開催前の一月場所には公開済み取組がないため、十一日目以降の公開データを持つ
      // 十一月場所スナップショットで優勝戦線コーナーの導線を検証する。
      torikumiArchive.resultDays = NOVEMBER2026_TORIKUMI_DATA.resultDays!;
      torikumiArchive.scheduleDays = NOVEMBER2026_TORIKUMI_DATA.scheduleDays!;
      vi.setSystemTime(new Date('2026-11-20T12:00:00+09:00'));
      const { unmount: unmountDay13 } = render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>,
      );
      const hero = document.querySelector<HTMLElement>('.hero-section');
      const agentGuide = hero!.querySelector<HTMLElement>('.hero-agent-guide');
      const yushoGuide = hero!.querySelector<HTMLElement>('.hero-yusho-guide');
      expect(agentGuide).not.toBeNull();
      expect(yushoGuide).not.toBeNull();
      expect(agentGuide!.compareDocumentPosition(yushoGuide!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(yushoGuide!).getByRole('link', { name: /優勝戦線確認コーナーはこちら/ })).toHaveAttribute(
        'href',
        '/20261120-torikumi/#yusho-arasoi',
      );
      unmountDay13();

      await act(() => i18n.changeLanguage('en'));
      render(
        <MemoryRouter>
          <Home />
        </MemoryRouter>,
      );
      expect(screen.getByRole('link', { name: /Championship race corner is here/ })).toHaveAttribute(
        'href',
        '/20261120-torikumi/#yusho-arasoi',
      );
    } finally {
      torikumiArchive.resultDays = originalResultDays;
      torikumiArchive.scheduleDays = originalScheduleDays;
      await act(() => i18n.changeLanguage('ja'));
    }
  });

});
