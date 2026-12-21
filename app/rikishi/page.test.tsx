import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import RikishiPage from './page';
import RikishiProfilePage from './RikishiProfilePage';
import { responsiveRikishiImage } from '../lib/rikishi-avatar';
import type { RikishiProfileDetail } from '../lib/rikishi-profile';
import { NOVEMBER2026_TORIKUMI_DATA } from '../lib/november2026-data';
import { torikumiData } from '../lib/torikumi-data';

const rikishiIndex = {
  updatedAt: '2026-04-27T08:15:00+09:00',
  rikishi: [
    {
      id: 3842,
      name: '豊昇龍',
      yomi: 'ほうしょうりゅう',
      currentRank: '横綱',
      profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/3842/',
    },
    {
      id: 4227,
      name: '大の里',
      yomi: 'おおのさと',
      currentRank: '横綱',
      profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/4227/',
    },
    {
      id: 3622,
      name: '霧島',
      yomi: 'きりしま',
      currentRank: '大関',
      profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/3622/',
    },
    {
      id: 9999,
      name: '欠損山',
      yomi: 'けっそんやま',
      currentRank: '前頭1',
      profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/9999/',
    },
  ],
};

const profileDetail: RikishiProfileDetail = {
  id: 3842,
  name: '豊昇龍',
  yomi: 'ほうしょうりゅう',
  currentRank: '横綱',
  birthDate: '平成11年5月22日（26歳）',
  height: 188,
  weight: 148,
  shusshin: 'モンゴル',
  debut: '平成三十年一月場所',
  careerStats: {
    wins: 401,
    losses: 235,
    draws: 34,
  },
  photoUrl: '/images/rikishi/3842.png',
  sourceUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/3842/',
  updatedAt: '2026-04-27T08:15:00+09:00',
};

function mockFetch(detail: RikishiProfileDetail = profileDetail) {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/v1/rikishi.json') {
      return Promise.resolve(new Response(JSON.stringify(rikishiIndex), { status: 200 }));
    }
    if (url === '/api/v1/rikishi/3842.json') {
      return Promise.resolve(new Response(JSON.stringify(detail), { status: 200 }));
    }
    if (url === '/api/v1/rikishi/9999.json') {
      return Promise.resolve(new Response(JSON.stringify({
        id: 9999,
        birthDate: '',
        height: 0,
        weight: 0,
        shusshin: '',
        debut: '',
        careerStats: { wins: 0, losses: 0, draws: 0 },
        photoUrl: '',
      }), { status: 200 }));
    }
    return Promise.resolve(new Response('', { status: 404 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function LocationSearchProbe() {
  return <output data-testid="location-search">{useLocation().search}</output>;
}

describe('Rikishi pages', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('renders the rikishi list from the public index JSON', async () => {
    mockFetch();

    render(
      <MemoryRouter>
        <RikishiPage />
      </MemoryRouter>,
    );

    expect(screen.getByText('読み込み中です。')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /豊昇龍/ })).toHaveAttribute('href', '/rikishi/3842/');
    expect(screen.getByRole('link', { name: /欠損山/ })).toHaveAttribute('href', '/rikishi/9999/');
    expect(screen.getByText('更新日: 2026年4月27日 08:15 JST')).toBeInTheDocument();
  });

  it('keeps Japanese IME composition local until the text is confirmed', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/']}>
        <RikishiPage />
        <LocationSearchProbe />
      </MemoryRouter>,
    );

    const input = await screen.findByRole('searchbox', { name: '力士を探す' });
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: 'ほう' } });

    expect(input).toHaveValue('ほう');
    expect(screen.getByTestId('location-search')).toBeEmptyDOMElement();

    fireEvent.change(input, { target: { value: 'ほうしょうりゅう' } });
    fireEvent.compositionEnd(input, { data: 'ほうしょうりゅう' });

    await waitFor(() => {
      expect(input).toHaveValue('ほうしょうりゅう');
      expect(screen.getByTestId('location-search')).toHaveTextContent('?q=%E3%81%BB%E3%81%86%E3%81%97%E3%82%87%E3%81%86%E3%82%8A%E3%82%85%E3%81%86');
    });
    expect(screen.getByRole('link', { name: /豊昇龍/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /欠損山/ })).not.toBeInTheDocument();
  });

  it('shows the name placeholder instead of the Association site-wide image', async () => {
    mockFetch({ ...profileDetail, photoUrl: 'https://www.sumo.or.jp/img/common/fb_logo.gif' });
    const { container } = render(
      <MemoryRouter initialEntries={['/rikishi/3842']}>
        <Routes><Route path="/rikishi/:id" element={<RikishiProfilePage />} /></Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: '豊昇龍' })).toBeInTheDocument();
    expect(container.querySelector('.rikishi-profile-photo-placeholder')).toHaveTextContent('豊');
    expect(container.querySelector('.rikishi-profile-photo')).not.toBeInTheDocument();
  });

  it('renders a known profile with source link and copyable API JSON path', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/3842']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: '豊昇龍' })).toBeInTheDocument();
    expect(screen.getByText('横綱 / Hoshoryu')).toBeInTheDocument();
    expect(screen.getByText('平成11年5月22日（26歳）')).toBeInTheDocument();
    expect(screen.getByText('188cm')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '相撲協会プロフィールを見る' })).toHaveAttribute(
      'href',
      'https://www.sumo.or.jp/ResultRikishiData/profile/3842/',
    );
    expect(screen.queryByRole('link', { name: 'o-sumo API JSON' })).not.toBeInTheDocument();
    expect(screen.getByText('/api/v1/rikishi/3842.json')).toBeInTheDocument();
    expect(
      screen.getByText('掲載画像は日本相撲協会プロフィール写真をもとに MiniMax I2I Generation で加工したプロフィールイラストです。'),
    ).toBeInTheDocument();
    const photo = document.querySelector('.rikishi-profile-photo');
    const expected = responsiveRikishiImage(3842, 'profile');
    expect(photo).toHaveAttribute('src', expected.src);
    expect(photo).toHaveAttribute('width', String(expected.width));
    expect(photo).toHaveAttribute('height', String(expected.height));
    expect(photo).toHaveAttribute('loading', 'lazy');
    expect(photo).toHaveAttribute('decoding', 'async');
    expect(photo?.parentElement?.querySelector('source[type="image/avif"]')).toHaveAttribute('srcset', expected.avifSrcSet);
    expect(photo?.parentElement?.querySelector('source[type="image/webp"]')).toHaveAttribute('sizes', expected.sizes);

    await user.click(screen.getByRole('button', { name: 'リンクをコピー' }));

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/api/v1/rikishi/3842.json`);
    expect(await screen.findByRole('button', { name: 'コピーしました' })).toBeInTheDocument();
  });

  it('shows the shikona history for rikishi who changed shikona', async () => {
    mockFetch({ ...profileDetail, shikonaHistory: ['霧馬山', '霧島'] });

    render(
      <MemoryRouter initialEntries={['/rikishi/3842']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('しこ名履歴')).toBeInTheDocument();
    expect(screen.getByText('霧馬山 → 霧島')).toBeInTheDocument();
  });

  it('hides the shikona history when the rikishi has no shikona change', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/3842']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { level: 1, name: '豊昇龍' });
    expect(screen.queryByText('しこ名履歴')).not.toBeInTheDocument();
  });

  it('shows the career record with wins / losses / draws, win rate, and bouts', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/3842']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { level: 1, name: '豊昇龍' });
    const region = await screen.findByRole('region', { name: '通算成績' });
    expect(within(region).getByText('401勝 235敗 34休')).toBeInTheDocument();
    expect(within(region).queryByText(/分/)).not.toBeInTheDocument();
    expect(within(region).getByText('勝率 63%')).toBeInTheDocument();
    expect(within(region).getByText('出場 636')).toBeInTheDocument();
  });

  it('shows a name, rank, and photo skeleton while the profile is loading', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));

    render(
      <MemoryRouter initialEntries={['/rikishi/4227']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    const status = screen.getByRole('status', { name: '読み込み中です。' });
    expect(status.querySelector('.rikishi-profile-skeleton__photo')).toBeInTheDocument();
    expect(status.querySelector('.rikishi-profile-skeleton__rank')).toBeInTheDocument();
    expect(status.querySelector('.rikishi-profile-skeleton__name')).toBeInTheDocument();
  });

  it('renders this basho’s bouts from torikumi data', async () => {
    // 現行の一月場所は開幕前で取組が未発表のため、公開済み取組を持つ十一月場所
    // スナップショットを一時的に現行データとして扱い、場所中の表示を検証する。
    const original = {
      resultDays: torikumiData.resultDays,
      scheduleDays: torikumiData.scheduleDays,
    };
    try {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-11-10T03:00:00Z'));
      torikumiData.resultDays = NOVEMBER2026_TORIKUMI_DATA.resultDays;
      torikumiData.scheduleDays = NOVEMBER2026_TORIKUMI_DATA.scheduleDays;
      mockFetch();

      render(
        <MemoryRouter initialEntries={['/rikishi/4227']}>
          <Routes>
            <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
          </Routes>
        </MemoryRouter>,
      );

      const region = await screen.findByRole('region', { name: '今場所の取組' });
      expect(within(region).getByText('令和九年一月場所')).toBeInTheDocument();
      expect(within(region).getByText('今日の相手')).toBeInTheDocument();
      expect(within(region).getAllByRole('link', { name: /朝乃山/ })[0]).toBeInTheDocument();
      expect(within(region).getByText('これまでの結果')).toBeInTheDocument();
      expect(within(region).getByRole('link', { name: /義ノ富士/ })).toBeInTheDocument();
      expect(within(region).getByRole('link', { name: /藤凌駕/ })).toBeInTheDocument();
      expect(within(region).getByText('突き落とし')).toBeInTheDocument();
      expect(within(region).getByText('寄り切り')).toBeInTheDocument();
      expect(within(region).getAllByText('寄り倒し')[0]).toBeInTheDocument();
      expect(within(region).queryByText('未定')).not.toBeInTheDocument();
      expect(screen.getByText('横綱 / Onosato')).toBeInTheDocument();
    } finally {
      torikumiData.resultDays = original.resultDays;
      torikumiData.scheduleDays = original.scheduleDays;
      vi.useRealTimers();
    }
  });

  it('lists same-rank rikishi from the public index', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/3842']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { level: 1, name: '豊昇龍' });
    const region = await screen.findByRole('region', { name: '横綱の力士' });
    expect(within(region).getByRole('link', { name: /大の里/ })).toHaveAttribute('href', '/rikishi/4227/');
    expect(within(region).queryByRole('link', { name: /豊昇龍/ })).not.toBeInTheDocument();
    expect(within(region).queryByRole('link', { name: /霧島/ })).not.toBeInTheDocument();
  });

  it('hides the same-rank section when only the current rikishi has that rank', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/9999']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { level: 1, name: '欠損山' });
    expect(screen.queryByRole('region', { name: '前頭1の力士' })).not.toBeInTheDocument();
  });

  it('exposes a breadcrumb to the rikishi list and the home page', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/3842']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { level: 1, name: '豊昇龍' });
    const breadcrumb = screen.getByRole('navigation', { name: 'パンくず' });
    expect(within(breadcrumb).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(breadcrumb).getByRole('link', { name: '力士プロフィール' })).toHaveAttribute('href', '/rikishi/');
    expect(within(breadcrumb).getByText('豊昇龍')).toBeInTheDocument();
  });

  it('shows unknown labels for missing profile fields', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/9999']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 1, name: '欠損山' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText('不明').length).toBeGreaterThanOrEqual(5));
  });

  it('shows a safe not-found state for unknown IDs', async () => {
    mockFetch();

    render(
      <MemoryRouter initialEntries={['/rikishi/123456']}>
        <Routes>
          <Route path="/rikishi/:id" element={<RikishiProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { level: 2, name: '力士が見つかりません' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '力士一覧へ戻る' })[0]).toHaveAttribute('href', '/rikishi/');
  });
});
