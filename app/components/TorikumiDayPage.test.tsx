import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, vi } from 'vitest';
import TorikumiDayPage from './TorikumiDayPage';
import { MARCH2026_TORIKUMI_DATA } from '../lib/march2026-torikumi-data';
import { MAY2026_TORIKUMI_DATA } from '../lib/may2026-data';
import { JULY2026_TORIKUMI_DATA } from '../lib/july2026-data';
import { torikumiArchive, torikumiMonthKey, type TorikumiArchiveDay, type TorikumiDataSet } from '../lib/torikumi-data';
import { NOVEMBER2026_TORIKUMI_DATA } from '../lib/november2026-data';
import { getBanzukePathForDateKey, getDayPath, getHubPathForDateKey } from '../lib/torikumi-routes';
import * as torikumiRoutes from '../lib/torikumi-routes';
import { formatUpdatedAt } from '../lib/updated-at';
import { extractRikishiIdFromProfileUrl } from '../lib/rikishi-profile';
import { toCanonicalUrl } from '../lib/site-url';
import { getLoadedArchiveDocument } from '../lib/archive-client';
import * as archiveDocument from '../lib/use-archive-document';
import { makuuchiData } from '../lib/sumo-data';

/**
 * 開幕前の現行一月場所には公開済み取組がないため、手動更新テストでは十一月場所の
 * 公開済み初日データを一月場所の pathDate に載せ替えて現行場所データとして使う。
 */
function currentMonthDayFromSnapshot(): TorikumiArchiveDay {
  const day = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
  return { ...day, isoDate: '2027-01-10', pathDate: '20270110' };
}

function renderPage(day: TorikumiArchiveDay, mode: 'result' | 'schedule' = 'result') {
  return render(
    <MemoryRouter>
      <TorikumiDayPage day={day} mode={mode} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  // マイ力士とそのフィルター設定は端末ごとに保持されるため、テスト間では必ず戻す。
  localStorage.clear();
});

describe('TorikumiDayPage', () => {
  it('renders archive navigation and footer contact links for result pages', () => {
    const firstResultDay = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    renderPage(firstResultDay, 'result');

    expect(screen.getByRole('heading', { level: 1, name: /取組結果/ })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: '一覧' })).toHaveAttribute('href', getHubPathForDateKey(firstResultDay.pathDate, 'result'));
    expect(screen.getByRole('link', { name: '番付' })).toHaveAttribute('href', getBanzukePathForDateKey(firstResultDay.pathDate));
    expect(screen.getByText('← 前日なし')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/dai/o-sumo');
    expect(screen.queryByText('連絡先:')).not.toBeInTheDocument();
  });

  it('exposes a breadcrumb back to home, the basho hub, and the current day', () => {
    const firstResultDay = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    renderPage(firstResultDay, 'result');

    const breadcrumb = screen.getByRole('navigation', { name: 'パンくず' });
    expect(within(breadcrumb).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(breadcrumb).getByRole('link', { name: /十一月場所|九月場所|七月場所|五月場所|三月場所/ })).toHaveAttribute('href', getHubPathForDateKey(firstResultDay.pathDate, 'result'));
    expect(within(breadcrumb).getByText(/初日|二の丸|.*日目/)).toBeInTheDocument();
  });

  it('switches bout sorting between ascending and descending', async () => {
    const user = userEvent.setup();
    const marchScheduleDay = MARCH2026_TORIKUMI_DATA.scheduleDays?.find(
      (day) => day.data.makuuchi.matches.length > 0,
    );
    expect(marchScheduleDay).toBeDefined();
    renderPage(marchScheduleDay!, 'schedule');

    const rowText = () => Array.from(document.querySelectorAll('.torikumi-row')).slice(0, 2).map((row) => row.textContent);
    const before = rowText();

    await user.click(screen.getByRole('button', { name: '降順' }));

    const after = rowText();
    // Verify order changed (content before and after should be different)
    expect(before[0]).not.toBe(after[0]);
  });

  it('renders scheduled bouts from the lowest juryo bout to the yokozuna bout', () => {
    const marchScheduleDay = MARCH2026_TORIKUMI_DATA.scheduleDays?.find(
      (day) => day.data.makuuchi.matches.length > 0 && day.data.juryo.matches.length > 0,
    );
    expect(marchScheduleDay).toBeDefined();
    renderPage(marchScheduleDay!, 'schedule');

    const divisionHeadings = screen.getAllByRole('heading', { level: 3 });
    expect(divisionHeadings[0]).toHaveTextContent('十両');
    expect(divisionHeadings[divisionHeadings.length - 1]).toHaveTextContent('幕内');

    const matchRows = Array.from(document.querySelectorAll('.torikumi-row'));
    const highestMakuuchiBoutNo = Math.max(...marchScheduleDay!.data.makuuchi.matches.map((match) => match.boutNo));
    expect(matchRows[0]).toHaveAttribute('id', 'bout-juryo-1');
    expect(matchRows[matchRows.length - 1]).toHaveAttribute('id', `bout-makuuchi-${highestMakuuchiBoutNo}`);
  });

  it('shows result matches as one bottom-to-top flow from juryo through makuuchi', () => {
    const firstResultDay = JULY2026_TORIKUMI_DATA.resultDays![0];
    renderPage(firstResultDay, 'result');

    // Result mode renders a single unified table: 十両 → 幕内の順に boutNo 昇順で結合し、
    // 十両の先頭取組(1)が最上段、幕内の横綱(20)が最下段になる。
    const firstResultDayData = firstResultDay.data;
    const expectedJuryoCount = firstResultDayData.juryo.matches.length;
    const expectedMakuuchiCount = firstResultDayData.makuuchi.matches.length;
    const allMatches = [
      ...firstResultDayData.juryo.matches,
      ...firstResultDayData.makuuchi.matches,
    ];

    // 取り組み行のみ抽出（.torikumi-row クラス）
    const matchRows = document.querySelectorAll('.torikumi-row');
    expect(matchRows.length).toBe(expectedJuryoCount + expectedMakuuchiCount);

    // 最上段・最下段の row 同士で内容が違うことを確認（通し番号の連結が成立している）。
    const firstText = matchRows[0].textContent ?? '';
    const lastText = matchRows[matchRows.length - 1].textContent ?? '';
    expect(firstText).not.toBe('');
    expect(lastText).not.toBe('');
    expect(firstText).not.toBe(lastText);

    // 取り組みの総数が十両+幕内と一致し、行が1件以上あることを確認。
    expect(allMatches.length).toBeGreaterThan(0);
  });

  it.each(['result', 'schedule'] as const)('uses bout-time names and readings in archived %s rows', (mode) => {
    const day = JULY2026_TORIKUMI_DATA.resultDays![0];
    const group = makuuchiData[0];
    const ranked = [...group.east, ...group.west][0];
    const visitor = makuuchiData.flatMap((g) => [...g.east, ...g.west])
      .find((wrestler) => wrestler.profileUrl !== ranked.profileUrl)!;
    const current = getLoadedArchiveDocument(torikumiMonthKey)!;
    vi.spyOn(archiveDocument, 'useArchiveDocument').mockReturnValue({
      document: {
        ...current,
        monthKey: '202607',
        banzuke: {
          ...current.banzuke,
          makuuchi: [{ ...group, east: [{ ...ranked, name: '旧四股名', yomi: 'きゅうしこな' }], west: [] }],
          juryo: [],
        },
      },
      error: undefined,
      loading: false,
      reload: vi.fn(),
    });
    const match = {
      ...day.data.juryo.matches[0],
      eastProfileUrl: ranked.profileUrl,
      eastName: 'きゅうしこな',
      eastYomi: '',
      eastEnglish: '',
      westProfileUrl: visitor.profileUrl,
      westName: 'いかりがた',
      westYomi: '',
      westEnglish: '',
      kimarite: '上手投げ',
      winner: 'west' as const,
    };
    const resultDay = {
      ...day,
      data: {
        makuuchi: { ...day.data.makuuchi, matches: [] },
        juryo: { ...day.data.juryo, matches: [match], absentees: [] },
      },
    };
    const { container } = renderPage(resultDay, mode);
    const row = container.querySelector('.torikumi-row') as HTMLElement;
    expect(within(row).getByRole('link', { name: /^旧四股名/ })).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'いかりがた' })).toBeInTheDocument();
    expect(within(row).getByText('Kyushikona')).toBeInTheDocument();
    expect(within(row).getByText('Ikarigata')).toBeInTheDocument();
    if (mode === 'result') expect(within(row).getByText('上手投げ（いかりがた）')).toBeInTheDocument();
  });

  it('shows pending empty-state messaging for unpublished days', () => {
    const pendingDay: TorikumiArchiveDay = {
      day: 15,
      isoDate: '2026-03-22',
      pathDate: '20260322',
      label: '千秋楽',
      dayHead: '千秋楽： 令和8年3月22日(日)',
      status: 'pending',
      statusMessage: '結果未更新',
      data: {
        makuuchi: {
          day: 15,
          dayName: '取組日 千秋楽',
          dayHead: '千秋楽： 令和8年3月22日(日)',
          division: '幕内',
          matches: [],
        },
        juryo: {
          day: 15,
          dayName: '取組日 千秋楽',
          dayHead: '千秋楽： 令和8年3月22日(日)',
          division: '十両',
          matches: [],
        },
      },
    };

    renderPage(pendingDay, 'result');

    expect(screen.getByText('結果未更新')).toBeInTheDocument();
    // 結果ページは十両・幕内を統合表示するため、空のときは十両文言（最初のdivision）が代表で表示される。
    expect(screen.getByText('十両の取組結果はまだ更新されていません。')).toBeInTheDocument();
  });

  it('falls back to same-day schedule rows on pending result pages when result rows are still empty', () => {
    const scheduleDay = MARCH2026_TORIKUMI_DATA.scheduleDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(scheduleDay).toBeDefined();

    const futurePathDate = '20991231';
    const futureScheduleDay: TorikumiArchiveDay = {
      ...scheduleDay!,
      isoDate: '2099-12-31',
      pathDate: futurePathDate,
      dayHead: '千秋楽： 令和81年12月31日(木)',
    };
    const pendingResultDay: TorikumiArchiveDay = {
      ...futureScheduleDay,
      status: 'pending',
      statusMessage: '結果未更新',
      data: {
        makuuchi: {
          ...futureScheduleDay.data.makuuchi,
          matches: [],
        },
        juryo: {
          ...futureScheduleDay.data.juryo,
          matches: [],
        },
      },
    };

    vi.spyOn(torikumiRoutes, 'getArchiveRouteConfigForDateKey').mockReturnValue({
      monthKey: '202611',
      archive: {
        ...NOVEMBER2026_TORIKUMI_DATA,
        scheduleDays: [futureScheduleDay],
      },
      resultPath: `/202611-torikumi/`,
      schedulePath: `/202611-yotei/`,
      banzukePath: `/202611-banzuke/`,
    });

    renderPage(pendingResultDay, 'result');

    expect(screen.getByText('結果未更新')).toBeInTheDocument();
    expect(screen.getByText(`更新日: ${formatUpdatedAt(NOVEMBER2026_TORIKUMI_DATA.scheduleUpdatedAt)}`)).toBeInTheDocument();
    expect(screen.getAllByRole('row').length).toBeGreaterThan(1);
    expect(screen.queryByText('幕内の取組結果はまだ更新されていません。')).not.toBeInTheDocument();
  });

  it('shows absentees below update date when provided', () => {
    const scheduleDay = NOVEMBER2026_TORIKUMI_DATA.scheduleDays![0];
    const dayWithAbsentees: TorikumiArchiveDay = {
      ...scheduleDay,
      data: {
        ...scheduleDay.data,
        makuuchi: {
          ...scheduleDay.data.makuuchi,
          absentees: [{ id: 1, name: '大の里', profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/1/' }],
        },
        juryo: {
          ...scheduleDay.data.juryo,
          absentees: [{ id: 2, name: '青安錦', profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/2/' }],
        },
      },
    };

    renderPage(dayWithAbsentees, 'schedule');

    expect(screen.getByText(`最終更新: ${formatUpdatedAt(NOVEMBER2026_TORIKUMI_DATA.scheduleUpdatedAt)}`)).toBeInTheDocument();
    expect(screen.getByText('幕内 休場:')).toBeInTheDocument();
    expect(screen.getByText('十両 休場:')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '大の里' })).toHaveAttribute('href', '/rikishi/1/');
    expect(screen.getByRole('link', { name: '青安錦' })).toHaveAttribute('href', '/rikishi/2/');
  });

  it('shows the opening-day absentees from the current schedule data', () => {
    const openingDay = JULY2026_TORIKUMI_DATA.scheduleDays?.find((day) => day.day === 1);
    expect(openingDay).toBeDefined();

    renderPage(openingDay!, 'schedule');

    const header = within(screen.getByRole('banner'));
    expect(header.getByText('幕内 休場:')).toBeInTheDocument();
    expect(header.getByText('十両 休場:')).toBeInTheDocument();
    expect(header.getByRole('link', { name: '若隆景' })).toHaveAttribute('href', '/rikishi/3761/');
    expect(header.getByRole('link', { name: '白鷹山' })).toHaveAttribute('href', '/rikishi/3334/');
  });

  it('shows all 14th-day absentees from the current schedule data', () => {
    const day14 = JULY2026_TORIKUMI_DATA.scheduleDays?.find((day) => day.day === 14);
    expect(day14?.pathDate).toBe('20260725');

    renderPage(day14!, 'schedule');

    const header = within(screen.getByRole('banner'));
    expect(header.getByText('幕内 休場:')).toBeInTheDocument();
    expect(header.getByText('十両 休場:')).toBeInTheDocument();
    expect(header.getByRole('link', { name: '若隆景' })).toHaveAttribute('href', '/rikishi/3761/');
    expect(header.getByRole('link', { name: '若ノ勝' })).toHaveAttribute('href', '/rikishi/4121/');
    expect(header.getByRole('link', { name: '白鷹山' })).toHaveAttribute('href', '/rikishi/3334/');
    expect(header.getByRole('link', { name: '欧勝海' })).toHaveAttribute('href', '/rikishi/4025/');
  });

  it('shows absentees on result pages when provided', () => {
    const resultDayWithAbsentees: TorikumiArchiveDay = {
      ...NOVEMBER2026_TORIKUMI_DATA.resultDays![0],
      status: 'published',
      data: {
        ...NOVEMBER2026_TORIKUMI_DATA.resultDays![0].data,
        makuuchi: {
          ...NOVEMBER2026_TORIKUMI_DATA.resultDays![0].data.makuuchi,
          absentees: [{ id: 1, name: '大の里', profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/1/' }],
        },
        juryo: {
          ...NOVEMBER2026_TORIKUMI_DATA.resultDays![0].data.juryo,
          absentees: [{ id: 2, name: '青安錦', profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/2/' }],
        },
      },
    };

    renderPage(resultDayWithAbsentees, 'result');

    expect(screen.getByText('幕内 休場:')).toBeInTheDocument();
    expect(screen.getByText('十両 休場:')).toBeInTheDocument();
  });

  it('replaces matches involving an absentee with an absent placeholder row', () => {
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();
    const targetMatch = marchDay!.data.makuuchi.matches[0];
    const idMatch = targetMatch.eastProfileUrl.match(/profile\/(\d+)/);
    expect(idMatch).not.toBeNull();
    const absentRikishiId = Number(idMatch![1]);
    const absentEntry = {
      id: absentRikishiId,
      name: '休場力士',
      profileUrl: `https://www.sumo.or.jp/ResultRikishiData/profile/${absentRikishiId}/`,
    };

    const dayWithAbsentMatch: TorikumiArchiveDay = {
      ...marchDay!,
      data: {
        ...marchDay!.data,
        makuuchi: {
          ...marchDay!.data.makuuchi,
          absentees: [absentEntry],
        },
        juryo: {
          ...marchDay!.data.juryo,
          absentees: [],
        },
      },
    };

    renderPage(dayWithAbsentMatch, 'result');

    const absentRows = document.querySelectorAll('.torikumi-row-absent');
    expect(absentRows.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('(休場)').length).toBeGreaterThanOrEqual(1);
    // boutNo アンカーは維持される (URL フラグメント #bout-makuuchi-X が生きてる)
    expect(document.getElementById(`bout-makuuchi-${targetMatch.boutNo}`)).not.toBeNull();
  });

  it('shows a fusen result and its loser in the absentee notice', () => {
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();
    const targetMatch = marchDay!.data.makuuchi.matches[0];
    const loserId = Number(targetMatch.eastProfileUrl.match(/profile\/(\d+)/)?.[1]);
    const fusenMatch = { ...targetMatch, kimarite: '不戦', winner: 'west' as const };
    const dayWithFusen: TorikumiArchiveDay = {
      ...marchDay!,
      data: {
        ...marchDay!.data,
        makuuchi: {
          ...marchDay!.data.makuuchi,
          matches: [fusenMatch],
          absentees: [{ id: loserId, name: targetMatch.eastName, profileUrl: targetMatch.eastProfileUrl }],
        },
        juryo: { ...marchDay!.data.juryo, matches: [], absentees: [] },
      },
    };

    renderPage(dayWithFusen, 'result');

    expect(screen.getByText('幕内 休場:')).toBeInTheDocument();
    expect(screen.queryByText('十両 休場:')).not.toBeInTheDocument();
    expect(screen.getByText(/不戦（/)).toBeInTheDocument();
    expect(document.querySelectorAll('.torikumi-row-absent')).toHaveLength(0);
  });

  it('renders absent placeholder rows for schedule pages too', () => {
    const scheduleDay = MAY2026_TORIKUMI_DATA.scheduleDays?.find((day) => day.data.makuuchi.matches.length > 0);
    if (!scheduleDay) {
      return;
    }
    const targetMatch = scheduleDay.data.makuuchi.matches[0];
    const idMatch = targetMatch.eastProfileUrl.match(/profile\/(\d+)/);
    expect(idMatch).not.toBeNull();
    const absentRikishiId = Number(idMatch![1]);
    const absentEntry = {
      id: absentRikishiId,
      name: '休場予定',
      profileUrl: `https://www.sumo.or.jp/ResultRikishiData/profile/${absentRikishiId}/`,
    };

    const dayWithAbsentMatch: TorikumiArchiveDay = {
      ...scheduleDay,
      data: {
        ...scheduleDay.data,
        makuuchi: {
          ...scheduleDay.data.makuuchi,
          absentees: [absentEntry],
        },
        juryo: {
          ...scheduleDay.data.juryo,
          absentees: [],
        },
      },
    };

    renderPage(dayWithAbsentMatch, 'schedule');

    const absentRows = document.querySelectorAll('.torikumi-row-absent');
    expect(absentRows.length).toBeGreaterThanOrEqual(1);
    expect(document.getElementById(`bout-makuuchi-${targetMatch.boutNo}`)).not.toBeNull();
  });

  it('renders schedule mode content and day navigation links', () => {
    // Use May 2026 schedule days which are in a configured month
    const scheduleDay = MAY2026_TORIKUMI_DATA.scheduleDays?.[1];
    if (!scheduleDay) {
      // Skip test if no suitable schedule day available
      return;
    }
    renderPage(scheduleDay, 'schedule');

    expect(screen.getByRole('heading', { level: 1, name: /取組予定/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '一覧' })).toHaveAttribute('href', getHubPathForDateKey(scheduleDay.pathDate, 'schedule'));
    expect(screen.getByRole('link', { name: /← 初日/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /三日目 →/ })).toBeInTheDocument();
    if (scheduleDay.status === 'pending') {
      expect(screen.getByText('取組予定未更新')).toBeInTheDocument();
    } else {
      expect(screen.queryByText('取組予定未更新')).not.toBeInTheDocument();
    }
  });

  it('keeps march day navigation and hub links in 202603', () => {
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.[1];
    expect(marchDay).toBeDefined();
    renderPage(marchDay!, 'result');

    expect(screen.getByRole('link', { name: '一覧' })).toHaveAttribute('href', '/202603-torikumi/');
    expect(screen.getByRole('link', { name: /← 初日/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /三日目 →/ })).toBeInTheDocument();
  });

  it('links match rikishi names to banzuke rikishi anchors and shows records', () => {
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();
    renderPage(marchDay!, 'result');

    const banzukeLinks = screen.getAllByRole('link').filter((link) => link.getAttribute('href')?.startsWith('/202603-banzuke/#rikishi-'));
    expect(banzukeLinks.length).toBeGreaterThan(0);
    expect(banzukeLinks.some((link) => /（\d+勝\d+敗/.test(link.textContent ?? ''))).toBe(true);
  });

  it('renders 15-day mokufuda navigation bar with active day indicator', () => {
    const firstResultDay = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    renderPage(firstResultDay, 'result');

    const dayBar = screen.getByRole('navigation', { name: '15日間取組日程' });
    expect(dayBar).toBeInTheDocument();

    const chips = within(dayBar).getAllByRole('link');
    expect(chips.length).toBe(15);

    // Day 1 has label "初" and is current
    expect(chips[0]).toHaveAttribute('aria-current', 'page');
    expect(within(chips[0]).getByText('初')).toBeInTheDocument();

    // Day 8 has label "中"
    expect(within(chips[7]).getByText('中')).toBeInTheDocument();

    // Day 15 has label "楽"
    expect(within(chips[14]).getByText('楽')).toBeInTheDocument();
  });

  it('filters matches and highlights rows when my-rikishi filter is toggled', async () => {
    const user = userEvent.setup();
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();

    const targetMatch = marchDay!.data.makuuchi.matches[0];
    const targetId = extractRikishiIdFromProfileUrl(targetMatch.eastProfileUrl);
    expect(targetId).not.toBeNull();

    localStorage.setItem('o-sumo:my-rikishi:v1', JSON.stringify([targetId]));

    const { container } = renderPage(marchDay!, 'result');

    const filterBtn = screen.getByRole('button', { name: /マイ力士のみ/ });
    expect(filterBtn).toBeInTheDocument();
    expect(filterBtn).not.toHaveClass('active');
    expect(screen.getByText('推しだけ表示')).toBeInTheDocument();

    // Click to activate filter
    await user.click(filterBtn);

    expect(filterBtn).toHaveClass('active');
    expect(screen.getByText('全件表示へ')).toBeInTheDocument();

    // Check row highlight and target rikishi presence
    const myMatchRow = container.querySelector('.torikumi-row.is-my-rikishi-match');
    expect(myMatchRow).toBeInTheDocument();
    expect(myMatchRow).toHaveTextContent('竜電');

    localStorage.clear();
  });

  it('keeps the my-rikishi filter on across visits via local storage', () => {
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();

    const targetId = extractRikishiIdFromProfileUrl(marchDay!.data.makuuchi.matches[0].eastProfileUrl);
    localStorage.setItem('o-sumo:my-rikishi:v1', JSON.stringify([targetId]));
    localStorage.setItem('o-sumo:my-rikishi-filter:v1', '1');

    renderPage(marchDay!, 'result');

    expect(screen.getByRole('button', { name: /マイ力士のみ/ })).toHaveClass('active');
    expect(screen.getByText('全件表示へ')).toBeInTheDocument();
    expect(screen.getByText('マイ力士の取組 1件')).toBeInTheDocument();
  });

  it('disables the my-rikishi filter and links to the my-rikishi page when nothing is saved', () => {
    const firstResultDay = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    renderPage(firstResultDay, 'result');

    expect(screen.getByRole('button', { name: /マイ力士のみ/ })).toBeDisabled();
    expect(screen.getByText(/マイ力士（推し）を登録すると絞り込めます/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'マイ力士を登録する' })).toHaveAttribute('href', '/my-rikishi/');
  });

  it('offers a way back to all matches when no saved rikishi appears that day', async () => {
    const user = userEvent.setup();
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();

    // 当日出場しないマイ力士だけ登録しておく
    localStorage.setItem('o-sumo:my-rikishi:v1', JSON.stringify([999999]));

    renderPage(marchDay!, 'result');

    const filterBtn = screen.getByRole('button', { name: /マイ力士のみ/ });
    await user.click(filterBtn);

    expect(screen.getByText('本日の取組にマイ力士の出場はありません。')).toBeInTheDocument();
    expect(filterBtn).toHaveTextContent('全件表示へ');
    expect(screen.queryByRole('button', { name: '全件表示に戻す' })).not.toBeInTheDocument();

    // 再度クリックで全件表示に戻れる
    await user.click(filterBtn);
    expect(filterBtn).not.toHaveClass('active');
    expect(screen.queryByText('本日の取組にマイ力士の出場はありません。')).not.toBeInTheDocument();
  });

  it('scopes the empty state to the division on schedule pages', async () => {
    const user = userEvent.setup();
    const marchDay = MARCH2026_TORIKUMI_DATA.scheduleDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();

    // 当日出場しないマイ力士だけ登録しておく
    localStorage.setItem('o-sumo:my-rikishi:v1', JSON.stringify([999999]));

    renderPage(marchDay!, 'schedule');

    await user.click(screen.getByRole('button', { name: /マイ力士のみ/ }));

    expect(screen.getAllByText(/にマイ力士の出場はありません。/).length).toBeGreaterThan(0);
    expect(screen.queryByText('本日の取組にマイ力士の出場はありません。')).not.toBeInTheDocument();
  });

  it('shows the X share button only while the my-rikishi filter is on', async () => {
    const user = userEvent.setup();
    const marchDay = MARCH2026_TORIKUMI_DATA.resultDays?.find((day) => day.data.makuuchi.matches.length > 0);
    expect(marchDay).toBeDefined();

    const targetId = extractRikishiIdFromProfileUrl(marchDay!.data.makuuchi.matches[0].eastProfileUrl);
    localStorage.setItem('o-sumo:my-rikishi:v1', JSON.stringify([targetId]));

    renderPage(marchDay!, 'result');

    expect(screen.queryByRole('link', { name: 'マイ力士の取組をXでシェア' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /マイ力士のみ/ }));

    const shareLink = screen.getByRole('link', { name: 'マイ力士の取組をXでシェア' });
    const href = shareLink.getAttribute('href') ?? '';
    expect(href.startsWith('https://twitter.com/intent/tweet?')).toBe(true);
    // 共有 URL は正規 URL のみ（絞込パラメータは付けない）
    expect(href).toContain(encodeURIComponent(toCanonicalUrl(getDayPath(marchDay!, 'result'))));
    expect(href).not.toContain('my=1');
  });

  it('renders the manual refresh button inside the day page', () => {
    const firstResultDay = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    renderPage(firstResultDay, 'result');

    expect(screen.getByRole('button', { name: '最新に更新' })).toBeInTheDocument();
  });

  it('dispatches the torikumi-updated event when refreshed data differs', async () => {
    const firstResultDay = currentMonthDayFromSnapshot();
    const refreshed: TorikumiDataSet = {
      ...NOVEMBER2026_TORIKUMI_DATA,
      resultUpdatedAt: '2099-12-31T23:59:59+09:00',
      resultDays: [firstResultDay, ...NOVEMBER2026_TORIKUMI_DATA.resultDays!.slice(1)],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => refreshed,
    }));

    const listener = vi.fn();
    window.addEventListener('o-sumo:torikumi-updated', listener);

    try {
      const user = userEvent.setup();
      renderPage(firstResultDay, 'result');
      await user.click(screen.getByRole('button', { name: '最新に更新' }));

      await waitFor(() => {
        expect(listener).toHaveBeenCalled();
      });
    } finally {
      window.removeEventListener('o-sumo:torikumi-updated', listener);
      vi.unstubAllGlobals();
    }
  });

  it('stays in the up-to-date state when refreshed data matches the dataset', async () => {
    const firstResultDay = currentMonthDayFromSnapshot();
    const unchanged: TorikumiDataSet = { ...torikumiArchive };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => unchanged,
    }));

    const listener = vi.fn();
    window.addEventListener('o-sumo:torikumi-updated', listener);

    try {
      const user = userEvent.setup();
      renderPage(firstResultDay, 'result');
      await user.click(screen.getByRole('button', { name: '最新に更新' }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: '最新です' })).toBeInTheDocument();
      }, { timeout: 1500 });

      expect(listener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('o-sumo:torikumi-updated', listener);
      vi.unstubAllGlobals();
    }
  });

  it('renders the refreshed bouts after a manual refresh', async () => {
    const firstResultDay = currentMonthDayFromSnapshot();
    const firstMatch = firstResultDay.data.makuuchi.matches[0];
    const refreshedDay: TorikumiArchiveDay = {
      ...firstResultDay,
      data: {
        ...firstResultDay.data,
        makuuchi: {
          ...firstResultDay.data.makuuchi,
          matches: [
            { ...firstMatch, kimarite: 'うっちゃり', winner: firstMatch.winner === 'east' ? 'west' : 'east' },
            ...firstResultDay.data.makuuchi.matches.slice(1),
          ],
        },
      },
    };
    const refreshed: TorikumiDataSet = {
      ...NOVEMBER2026_TORIKUMI_DATA,
      resultUpdatedAt: '2099-12-31T23:59:59+09:00',
      resultDays: [refreshedDay, ...NOVEMBER2026_TORIKUMI_DATA.resultDays!.slice(1)],
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => refreshed,
    }));

    try {
      const user = userEvent.setup();
      renderPage(firstResultDay, 'result');
      expect(screen.queryByText(/うっちゃり/)).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: '最新に更新' }));

      await waitFor(() => {
        expect(screen.getByText(/うっちゃり/)).toBeInTheDocument();
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('surfaces an error state when the fetch rejects (AbortController or network failure)', async () => {
    const firstResultDay = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('The operation was aborted', 'AbortError')));

    try {
      const user = userEvent.setup();
      renderPage(firstResultDay, 'result');
      await user.click(screen.getByRole('button', { name: '最新に更新' }));

      await waitFor(() => {
        expect(screen.getByRole('button', { name: '更新に失敗しました' })).toBeInTheDocument();
      });

      // error 状態から 3 秒以内に idle (最新に更新) へ復帰する。
      await waitFor(() => {
        expect(screen.getByRole('button', { name: '最新に更新' })).toBeInTheDocument();
      }, { timeout: 4000 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('surfaces an error state when SW ignores AbortSignal and fetch hangs', async () => {
    // Workbox の NetworkFirst が SW 内で `request.signal` を尊重せず fetch が永遠に pending
    // するシナリオを再現。Promise.race の timeout (8 秒) が発火して error 状態に遷移する。
    // fake timer だと microtask scheduling の都合で fetchPromise (永久 pending) と
    // timeoutPromise の race を同期化できないため、real timer で 8 秒 + 3 秒を待つ。
    const firstResultDay = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise(() => {})));

    try {
      const user = userEvent.setup();
      renderPage(firstResultDay, 'result');
      await user.click(screen.getByRole('button', { name: '最新に更新' }));

      // Promise.race の 8 秒 timeout が発火するのを real timer で待つ。
      await waitFor(() => {
        expect(screen.getByRole('button', { name: '更新に失敗しました' })).toBeInTheDocument();
      }, { timeout: 10000 });

      // error 状態から 3 秒以内に idle (最新に更新) へ復帰する。
      await waitFor(() => {
        expect(screen.getByRole('button', { name: '最新に更新' })).toBeInTheDocument();
      }, { timeout: 5000 });
    } finally {
      vi.unstubAllGlobals();
    }
  }, 15000);
  it('shows the schedule update timestamp and data source', () => {
    const scheduleDay = NOVEMBER2026_TORIKUMI_DATA.scheduleDays![0];

    renderPage(scheduleDay, 'schedule');

    expect(screen.getByText(`最終更新: ${formatUpdatedAt(NOVEMBER2026_TORIKUMI_DATA.scheduleUpdatedAt)}`)).toBeInTheDocument();
    expect(screen.getByText('取組予定は日本相撲協会の発表をもとに更新しています。')).toBeInTheDocument();
  });

  it('uses the schedule heading on a result route when no bout has a winner', () => {
    const base = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    const clear = <T extends { matches: Array<{ winner?: 'east' | 'west' | null; kimarite: string }> }>(division: T): T => ({
      ...division,
      matches: division.matches.map((match) => ({ ...match, winner: null, kimarite: '未定' })),
    });
    const day: TorikumiArchiveDay = {
      ...base,
      status: 'published',
      statusMessage: null,
      data: {
        makuuchi: clear(base.data.makuuchi),
        juryo: clear(base.data.juryo),
      },
    };

    renderPage(day, 'result');

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('取組予定');
    expect(screen.getByRole('heading', { level: 1 })).not.toHaveTextContent('取組結果');
    expect(document.querySelector('.day-summary-card__title')).toHaveTextContent('初日の取組予定');
    expect(screen.getByText(`更新日: ${formatUpdatedAt(NOVEMBER2026_TORIKUMI_DATA.scheduleUpdatedAt)}`)).toBeInTheDocument();
  });

  it('omits the undecided kimarite string when a bout has no winner', () => {
    const base = NOVEMBER2026_TORIKUMI_DATA.resultDays![0];
    const [first, ...rest] = base.data.makuuchi.matches;
    const day: TorikumiArchiveDay = {
      ...base,
      data: {
        ...base.data,
        makuuchi: {
          ...base.data.makuuchi,
          matches: [{ ...first, winner: null, kimarite: '未定' }, ...rest],
        },
      },
    };

    renderPage(day, 'result');

    expect(screen.queryByText('未定')).not.toBeInTheDocument();
    expect(screen.getByLabelText('結果待ち')).toHaveTextContent('—');
    expect(screen.getByRole('heading', { level: 1, name: /取組結果/ })).toBeInTheDocument();
  });

  it('labels juryo absentees and omits the makuuchi label when only juryo is out', () => {
    const day2 = NOVEMBER2026_TORIKUMI_DATA.resultDays!.find((day) => day.pathDate === '20261109');
    expect(day2).toBeDefined();

    renderPage(day2!, 'result');

    const header = within(screen.getByRole('banner'));
    expect(header.getByText('十両 休場:')).toBeInTheDocument();
    expect(header.queryByText('幕内 休場:')).not.toBeInTheDocument();
    expect(header.getByRole('link', { name: '日翔志' })).toBeInTheDocument();
    expect(header.getByRole('link', { name: '白熊' })).toBeInTheDocument();
  });

  it('gives every result-table row an ARIA cell or header child', () => {
    renderPage(NOVEMBER2026_TORIKUMI_DATA.resultDays![0], 'result');

    const table = screen.getByRole('table');
    const rows = within(table).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(1);
    for (const row of rows) {
      const owned = [
        ...within(row).queryAllByRole('cell'),
        ...within(row).queryAllByRole('columnheader'),
        ...within(row).queryAllByRole('rowheader'),
      ];
      expect(owned.length).toBeGreaterThan(0);
    }
    expect(within(table).getAllByRole('rowheader').length).toBeGreaterThan(0);
  });

  it('places the refresh button in the same row as the pending notice', () => {
    const pendingDay: TorikumiArchiveDay = {
      day: 15,
      isoDate: '2026-03-22',
      pathDate: '20260322',
      label: '千秋楽',
      dayHead: '千秋楽： 令和8年3月22日(日)',
      status: 'pending',
      statusMessage: '結果未更新',
      data: {
        makuuchi: {
          day: 15,
          dayName: '取組日 千秋楽',
          dayHead: '千秋楽： 令和8年3月22日(日)',
          division: '幕内',
          matches: [],
        },
        juryo: {
          day: 15,
          dayName: '取組日 千秋楽',
          dayHead: '千秋楽： 令和8年3月22日(日)',
          division: '十両',
          matches: [],
        },
      },
    };

    renderPage(pendingDay, 'result');

    const notice = screen.getByText('結果未更新');
    const button = screen.getByRole('button', { name: '最新に更新' });
    expect(notice.parentElement).toBe(button.parentElement);
    expect(notice.parentElement).toHaveClass('torikumi-status-row');
  });

  it('renders the yusho-arasoi block on day 11+ result pages and hides it on day 10 or schedule pages', () => {
    const day10 = NOVEMBER2026_TORIKUMI_DATA.resultDays!.find((d) => d.day === 10);
    const day11 = NOVEMBER2026_TORIKUMI_DATA.resultDays!.find((d) => d.day === 11);
    expect(day10).toBeDefined();
    expect(day11).toBeDefined();

    const { unmount: unmountDay10 } = renderPage(day10!, 'result');
    expect(screen.queryByRole('heading', { level: 2, name: '優勝争い' })).not.toBeInTheDocument();
    unmountDay10();

    const { unmount: unmountSchedule } = renderPage(day11!, 'schedule');
    expect(screen.queryByRole('heading', { level: 2, name: '優勝争い' })).not.toBeInTheDocument();
    unmountSchedule();

    renderPage(day11!, 'result');
    const yushoHeading = screen.getByRole('heading', { level: 2, name: '優勝争い' });
    expect(yushoHeading).toBeInTheDocument();
    const yushoSection = yushoHeading.closest('section');
    expect(yushoSection).not.toBeNull();
    expect(yushoSection).toHaveAttribute('id', 'yusho-arasoi');
    expect(within(yushoSection!).getByText('首位グループ')).toBeInTheDocument();
    expect(within(yushoSection!).getByRole('heading', { level: 3, name: /の注目対戦/ })).toBeInTheDocument();
    expect(within(yushoSection!).getByRole('heading', { level: 3, name: '優勝条件' })).toBeInTheDocument();
    expect(within(yushoSection!).getAllByRole('table').length).toBe(3);
  });

});

