import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { vi } from 'vitest';
import BanzukePage from './page';
import BanzukeTable from '../components/BanzukeTable';
import type { RankGroup } from '../lib/sumo-data';
import { torikumiArchive } from '../lib/torikumi-data';
import { formatUpdatedAt } from '../lib/updated-at';
import { responsiveRikishiImage } from '../lib/rikishi-avatar';
import { MAY2026_TORIKUMI_DATA } from '../lib/may2026-data';
import { resetPastArchiveDocumentsForTests } from '../lib/archive-client';
import { primeCommittedArchives, readCommittedArchiveDocuments } from '../test/prime-archives';
import { i18n } from '../lib/i18n';

function LocationSearchProbe() {
  return <output data-testid="location-search">{useLocation().search}</output>;
}

describe('BanzukePage', () => {
  it('keeps contact links in the footer and reverses rank-group sort order', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.queryByText('連絡先:')).not.toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'GitHub Repository' })).toHaveAttribute('href', 'https://github.com/dai/o-sumo');

    const initialFirstRank = screen.getAllByRole('heading', { level: 3 })[0];
    expect(initialFirstRank).toHaveTextContent('横綱');

    await user.click(screen.getByRole('button', { name: '降順' }));

    const reversedFirstRank = screen.getAllByRole('heading', { level: 3 })[0];
    expect(reversedFirstRank.textContent).not.toBe('横綱');
  });

  it('does not write a banzuke search query to the URL during IME composition', () => {
    render(
      <MemoryRouter>
        <BanzukePage />
        <LocationSearchProbe />
      </MemoryRouter>,
    );

    const input = screen.getByRole('searchbox', { name: '力士を探す' });
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: 'ほう' } });

    expect(input).toHaveValue('ほう');
    expect(screen.getByTestId('location-search')).toBeEmptyDOMElement();

    fireEvent.change(input, { target: { value: 'ほうしょうりゅう' } });
    fireEvent.compositionEnd(input, { data: 'ほうしょうりゅう' });

    expect(screen.getByTestId('location-search')).toHaveTextContent('?q=%E3%81%BB%E3%81%86%E3%81%97%E3%82%87%E3%81%86%E3%82%8A%E3%82%85%E3%81%86');
    expect(screen.getByText('豊昇龍')).toBeInTheDocument();
    expect(screen.queryByText('大の里')).not.toBeInTheDocument();
  });

  it('renders win, loss, rest, and null markers without counting null as rest', () => {
    const rankGroup: RankGroup = {
      title: '前頭1',
      east: [
        {
          id: 1,
          name: '東力士',
          yomi: 'ひがしりきし',
          rank: '前頭1',
          side: 'east',
          wins: 1,
          losses: 1,
          draws: 1,
          results: ['win', 'loss', 'draw', null],
          profileUrl: 'https://example.com/east',
          memo: '',
        },
      ],
      west: [],
    };

    const { container } = render(
      <MemoryRouter>
        <BanzukeTable rankGroup={rankGroup} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: '東力士' })).toHaveAttribute('href', '/rikishi/1/');
    expect(screen.getByRole('link', { name: '東力士のo-sumoプロフィールを開く' })).toHaveAttribute('href', '/rikishi/1/');
    expect(screen.getByRole('link', { name: 'プロフィール' })).toHaveAttribute('href', '/rikishi/1/');
    expect(screen.getByText('1勝1敗1休')).toBeInTheDocument();
    expect(screen.getByText('星取表')).toBeInTheDocument();
    expect(screen.getByText('○')).toBeInTheDocument();
    expect(screen.getByText('●')).toBeInTheDocument();
    expect(screen.getByText('−')).toBeInTheDocument();
    expect(container.querySelectorAll('.hoshi')[3]).toHaveClass('empty');
    expect(container.querySelectorAll('.hoshi')[3]).toHaveTextContent('・');

    const cell = container.querySelector('.rikishi-cell');
    expect(cell?.querySelector('.rikishi-name')).toHaveTextContent('東力士');
    expect(cell?.querySelector('.rikishi-record')).toHaveTextContent('1勝1敗1休');
    expect(cell?.querySelector('.hoshitori-section')).toHaveClass('rikishi-fold');
    expect(cell?.querySelector('.rikishi-photo-link')).toHaveClass('rikishi-fold');
    expect(cell?.querySelector('.rikishi-expand')).toHaveAttribute('aria-expanded', 'false');
    expect(cell?.querySelector('.rikishi-expand')).toHaveAccessibleName('東力士 星取表');

    const photo = container.querySelector('.rikishi-photo');
    const expected = responsiveRikishiImage(1, 'banzuke');
    expect(photo).not.toBeNull();
    expect(photo).toHaveAttribute('src', expected.src);
    expect(photo).toHaveAttribute('width', String(expected.width));
    expect(photo).toHaveAttribute('height', String(expected.height));
    expect(photo).toHaveAttribute('loading', 'lazy');
    expect(photo).toHaveAttribute('decoding', 'async');
    const picture = photo?.parentElement;
    expect(picture?.tagName).toBe('PICTURE');
    expect(picture?.querySelector('source[type="image/avif"]')).toHaveAttribute('srcset', expected.avifSrcSet);
    expect(picture?.querySelector('source[type="image/avif"]')).toHaveAttribute('sizes', expected.sizes);
    expect(picture?.querySelector('source[type="image/webp"]')).toHaveAttribute('srcset', expected.webpSrcSet);

    fireEvent.error(photo as HTMLImageElement);
    expect(photo?.getAttribute('src')?.startsWith('data:image/svg+xml;charset=UTF-8,')).toBe(true);
  });

  it('renders all rikishi rows when a rank has more east rikishi than west rikishi', () => {
    const rankGroup: RankGroup = {
      title: '大関',
      east: [
        {
          id: 11,
          name: '東一',
          yomi: 'ひがしいち',
          rank: '大関',
          side: 'east',
          profileUrl: 'https://example.com/east1',
        },
        {
          id: 12,
          name: '東二',
          yomi: 'ひがしに',
          rank: '大関',
          side: 'east',
          profileUrl: 'https://example.com/east2',
        },
      ],
      west: [
        {
          id: 21,
          name: '西一',
          yomi: 'にしいち',
          rank: '大関',
          side: 'west',
          profileUrl: 'https://example.com/west1',
        },
      ],
    };

    render(
      <MemoryRouter>
        <BanzukeTable rankGroup={rankGroup} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: '東一' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '東二' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '西一' })).toBeInTheDocument();
  });

  it('renders march archive data and links for 202603 route', () => {
    render(
      <MemoryRouter initialEntries={['/202603-banzuke']}>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: /三月場所 番付一覧/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '取組結果一覧' })).toHaveAttribute('href', '/202603-torikumi/');
  });

  it('renders translated emphasis markup instead of showing raw HTML text', () => {
    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.queryByText(/<strong>東<\/strong>/)).not.toBeInTheDocument();
    expect(screen.getByText('東と西の欄に力士の四股名と読み仮名、成績、星取表が表示されます。')).toBeInTheDocument();
    expect(screen.queryByText(/技術スタック/)).not.toBeInTheDocument();
  });

  it('shows the current banzuke update timestamp', () => {
    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.getByText(`更新日: ${formatUpdatedAt(torikumiArchive.resultUpdatedAt)}`)).toBeInTheDocument();
  });

  it('renders January 2027 as the default current banzuke route and keeps November/September/July/May as archive routes', () => {
    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: /一月場所 番付一覧/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '取組結果一覧' })).toHaveAttribute('href', '/202701-torikumi/');
  });

  it('renders September 2026 archive data for the 202609 route', () => {
    render(
      <MemoryRouter initialEntries={['/202609-banzuke']}>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: /九月場所 番付一覧/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '取組結果一覧' })).toHaveAttribute('href', '/202609-torikumi/');
  });

  it('renders July 2026 archive data for the 202607 route', () => {
    render(
      <MemoryRouter initialEntries={['/202607-banzuke']}>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: /七月場所 番付一覧/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '取組結果一覧' })).toHaveAttribute('href', '/202607-torikumi/');
  });

  it('renders May 2026 archive data for the 202605 route', () => {
    render(
      <MemoryRouter initialEntries={['/202605-banzuke']}>
        <BanzukePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 2, name: /五月場所 番付一覧/ })).toBeInTheDocument();
    expect(screen.getByText(`更新日: ${formatUpdatedAt(MAY2026_TORIKUMI_DATA.updatedAt)}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '取組結果一覧' })).toHaveAttribute('href', '/202605-torikumi/');
  });

  it('exposes a breadcrumb on the banzuke page back to home', () => {
    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    const breadcrumb = screen.getByRole('navigation', { name: 'パンくず' });
    expect(within(breadcrumb).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(breadcrumb).getByText(/一月場所/)).toBeInTheDocument();
  });

  it('switches between banzuke view and leaderboard view', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    // Initial view: banzuke tables
    expect(screen.getByRole('button', { name: '番付順' })).toHaveClass('active');
    expect(screen.getByRole('table', { name: '横綱の東西番付表' })).toBeInTheDocument();

    // Click leaderboard button
    await user.click(screen.getByRole('button', { name: '勝敗順' }));

    expect(screen.getByRole('button', { name: '勝敗順' })).toHaveClass('active');
    expect(screen.getByRole('table', { name: '幕内の勝敗順成績表' })).toBeInTheDocument();
    expect(screen.getByText('幕内 勝敗順')).toBeInTheDocument();
  });

  it('shows a one-line hoshitori legend above the banzuke tables', () => {
    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    const legend = screen.getByRole('list', { name: '星取表' });
    expect(legend).toHaveClass('hoshitori-legend');
    for (const mark of ['○', '●', '□', '■', '休']) {
      expect(legend).toHaveTextContent(mark);
    }
    expect(legend.querySelectorAll('li')).toHaveLength(5);

    const table = screen.getByRole('table', { name: '横綱の東西番付表' });
    expect(legend.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('filters rikishi when my-rikishi-only toggle is active', async () => {
    const user = userEvent.setup();
    // 3842: 豊昇龍
    localStorage.setItem('o-sumo:my-rikishi:v1', JSON.stringify([3842]));

    render(
      <MemoryRouter>
        <BanzukePage />
      </MemoryRouter>,
    );

    // Toggle my rikishi only
    await user.click(screen.getByRole('button', { name: '★ マイ力士のみ' }));

    expect(screen.getByRole('button', { name: '★ マイ力士のみ' })).toHaveClass('active');
    expect(screen.getByText('豊昇龍')).toBeInTheDocument();
    expect(screen.queryByText('大の里')).not.toBeInTheDocument();

    localStorage.clear();
  });

  it('renders an uncached past banzuke once the archive fetch resolves', async () => {
    resetPastArchiveDocumentsForTests();
    const september = readCommittedArchiveDocuments().find((document) => document.monthKey === '202609');
    expect(september).toBeDefined();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(september), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    try {
      render(
        <MemoryRouter initialEntries={['/202609-banzuke']}>
          <BanzukePage />
        </MemoryRouter>,
      );

      // The first render is the loading branch; the loaded render must
      // call the same hooks or React throws and blanks the page.
      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(await screen.findByRole('heading', { level: 2, name: /九月場所 番付一覧/ })).toBeInTheDocument();
    } finally {
      fetchMock.mockRestore();
      primeCommittedArchives();
    }
  });

  it('names the footer navigation in English when the language is English', async () => {
    await i18n.changeLanguage('en');
    try {
      render(
        <MemoryRouter>
          <BanzukePage />
        </MemoryRouter>,
      );

      expect(screen.getByRole('navigation', { name: 'Banzuke page related links' })).toBeInTheDocument();
    } finally {
      await i18n.changeLanguage('ja');
    }
  });
});

