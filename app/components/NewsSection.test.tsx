import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { i18n } from '../lib/i18n';

interface MockNewsItem {
  id: string;
  title: string;
  url: string;
  publishedAt: string | null;
  publishedAtRaw?: string;
  sourceId: string;
  sourceLabel: string;
}

const mockNewsFeed: { items: MockNewsItem[] } = { items: [] };

vi.mock('../lib/news-data', () => ({
  newsFeed: mockNewsFeed,
}));

const ASSOCIATION_ITEMS: MockNewsItem[] = [
  {
    id: 'wrap-1',
    title: '七月場所に関するお知らせ',
    url: 'https://www.sumo.or.jp/IrohaKyokaiInformation/detail?id=1',
    publishedAt: '2026-06-30T00:00:00+09:00',
    publishedAtRaw: '令和八年七月一日',
    sourceId: 'sumo-association',
    sourceLabel: '日本相撲協会',
  },
  {
    id: 'wrap-2',
    title: '秋場所に関するお知らせ',
    url: 'https://www.sumo.or.jp/IrohaKyokaiInformation/detail?id=2',
    publishedAt: '2026-06-28T00:00:00+09:00',
    publishedAtRaw: '令和八年六月二十八日',
    sourceId: 'sumo-association',
    sourceLabel: '日本相撲協会',
  },
];

const DMENU_ITEMS: MockNewsItem[] = [
  {
    id: 'docomo-1',
    title: '義ノ富士が新小結',
    url: 'https://topics.smt.docomo.ne.jp/article/nikkansports/sports/sample',
    publishedAt: '2026-06-30T09:00:00+09:00',
    publishedAtRaw: '日刊スポーツ　6月30日 9時00分',
    sourceId: 'dmenu-docomo',
    sourceLabel: 'dmenuスポーツ',
  },
  {
    id: 'docomo-2',
    title: '若隆景が関脇復帰',
    url: 'https://topics.smt.docomo.ne.jp/article/hochi/sports/sample-2',
    publishedAt: '2026-06-30T08:00:00+09:00',
    publishedAtRaw: 'スポーツ報知　6月30日 8時00分',
    sourceId: 'dmenu-docomo',
    sourceLabel: 'dmenuスポーツ',
  },
];

const DMENU_NEWS_URL = 'https://service.smt.docomo.ne.jp/portal/sports/sumo/news.html';
const DMENU_LINK_LABEL = 'dmenuスポーツで大相撲ニュースを見る';

describe('NewsSection', () => {
  beforeEach(() => {
    mockNewsFeed.items = [...ASSOCIATION_ITEMS];
  });

  afterEach(async () => {
    mockNewsFeed.items = [];
    await i18n.changeLanguage('ja');
  });

  it('keeps the association heading, notices, dates, and see-all link', async () => {
    const { default: NewsSection } = await import('./NewsSection');
    const { container } = render(<NewsSection />);

    expect(screen.getByRole('heading', { level: 2, name: '最新ニュース' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: '相撲協会' })).toBeInTheDocument();
    const associationList = screen.getByRole('list', { name: '相撲協会' });
    expect(within(associationList).getAllByRole('listitem')).toHaveLength(2);
    expect(within(associationList).getByText('七月場所に関するお知らせ')).toBeInTheDocument();
    expect(within(associationList).getByText('秋場所に関するお知らせ')).toBeInTheDocument();
    expect(associationList.querySelectorAll('.news-item-date')).toHaveLength(2);
    expect(container.querySelectorAll('.news-item-source')).toHaveLength(0);
    const seeAll = screen.getByRole('link', { name: 'もっと見る' });
    expect(seeAll).toHaveAttribute('href', 'https://www.sumo.or.jp/IrohaKyokaiInformation/wrap/');
    expect(seeAll).toHaveAttribute('target', '_blank');
    expect(seeAll).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows the new dmenu outbound link without requiring feed items', async () => {
    mockNewsFeed.items = [];
    const { default: NewsSection } = await import('./NewsSection');
    render(<NewsSection />);

    expect(screen.getByRole('status')).toHaveTextContent('新しいニュースはありません');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'もっと見る' })).not.toBeInTheDocument();
    const link = screen.getByRole('link', { name: DMENU_LINK_LABEL });
    expect(link).toHaveAttribute('href', DMENU_NEWS_URL);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.queryByText(/ニュース取得を一時停止中/)).not.toBeInTheDocument();
  });

  it('does not display third-party headlines in a legacy feed', async () => {
    mockNewsFeed.items = [...ASSOCIATION_ITEMS, ...DMENU_ITEMS];
    const { default: NewsSection } = await import('./NewsSection');
    render(<NewsSection />);

    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByRole('link', { name: DMENU_LINK_LABEL })).toBeInTheDocument();
    for (const item of DMENU_ITEMS) {
      expect(screen.queryByRole('link', { name: item.title })).not.toBeInTheDocument();
    }
  });

  it('localizes the outbound link in English', async () => {
    await i18n.changeLanguage('en');
    const { default: NewsSection } = await import('./NewsSection');
    render(<NewsSection />);

    expect(screen.getByRole('link', { name: 'Read sumo news on dmenu Sports' }))
      .toHaveAttribute('href', DMENU_NEWS_URL);
  });
});
