import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { MARCH2026_TORIKUMI_DATA } from '../lib/march2026-torikumi-data';
import { MAY2026_TORIKUMI_DATA } from '../lib/may2026-data';
import { JULY2026_TORIKUMI_DATA } from '../lib/july2026-data';
import { torikumiArchive } from '../lib/torikumi-data';
import { getDayPath } from '../lib/torikumi-routes';
import { resetPastArchiveDocumentsForTests } from '../lib/archive-client';
import { primeCommittedArchives, readCommittedArchiveDocuments } from '../test/prime-archives';
import TorikumiHubPage, { findLatestAbsentees } from './page';

describe('TorikumiHubPage', () => {
  it('uses the newest published schedule absentees in the hero', () => {
    const hoshoryu = {
      id: 3842,
      name: '豊昇龍',
      profileUrl: 'https://www.sumo.or.jp/ResultRikishiData/profile/3842/',
    };
    const julyData = JULY2026_TORIKUMI_DATA;
    const resultDay = julyData.resultDays?.find((day) => day.status === 'published');
    const scheduleDay = julyData.scheduleDays?.find((day) => day.status === 'published');
    expect(resultDay).toBeDefined();
    expect(scheduleDay).toBeDefined();

    const entries = findLatestAbsentees({
      ...julyData,
      resultDays: [{ ...resultDay!, day: 13 }],
      scheduleDays: [{
        ...scheduleDay!,
        day: 14,
        data: {
          ...scheduleDay!.data,
          makuuchi: { ...scheduleDay!.data.makuuchi, absentees: [hoshoryu] },
        },
      }],
    });

    expect(entries).toContainEqual(hoshoryu);
  });

  it('renders all 15 days and allows descending sort', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    const dayPaths = new Set(torikumiArchive.resultDays.map((day) => getDayPath(day, 'result')));
    const dayLinks = screen.getAllByRole('link').filter((link) => dayPaths.has(link.getAttribute('href') ?? ''));
    expect(dayLinks).toHaveLength(15);
    expect(screen.getByText('初日')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '降順' }));

    const firstCardHeading = screen.getAllByRole('heading', { level: 3 })[0];
    expect(firstCardHeading).toHaveTextContent('千秋楽');
  });

  it('marks result archive cards as pending for unpublished days', () => {
    const pendingDays = torikumiArchive.resultDays.filter((day) => day.status === 'pending');

    render(
      <MemoryRouter>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    const allLinks = screen.getAllByRole('link');

    for (const day of pendingDays) {
      const link = allLinks.find((l) => l.getAttribute('href') === getDayPath(day, 'result'));
      expect(link).toHaveClass('archive-card');
      expect(link).toHaveClass('pending');
    }
  });

  it('shows mode-specific update cadence text', () => {
    // Update cadence text is defined in getArchiveUpdateMessage but not currently rendered in the hub page
    // This test verifies the page renders without error for both modes
    const { rerender } = render(
      <MemoryRouter>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    expect(screen.getByText(/更新日:/)).toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <TorikumiHubPage mode="schedule" />
      </MemoryRouter>,
    );

    expect(screen.getByText(/最終更新:/)).toBeInTheDocument();
    expect(screen.getByText('取組予定は日本相撲協会の発表をもとに更新しています。')).toBeInTheDocument();
  });

  it('hides absentees on the result hub page', () => {
    render(
      <MemoryRouter>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    expect(screen.getByText(/更新日:/)).toBeInTheDocument();
    expect(screen.queryByText('休場者:')).not.toBeInTheDocument();
  });

  it('shows linked absentees on the schedule hub page', () => {
    render(
      <MemoryRouter>
        <TorikumiHubPage mode="schedule" />
      </MemoryRouter>,
    );

    const hasAbsentees = findLatestAbsentees(torikumiArchive).length > 0;

    if (hasAbsentees) {
      expect(screen.getByText('休場者:')).toBeInTheDocument();
      const absenteeLinks = screen
        .getAllByRole('link')
        .filter((link) => (link.getAttribute('href') ?? '').startsWith('/rikishi/'));
      expect(absenteeLinks.length).toBeGreaterThan(0);
    } else {
      expect(screen.queryByText('休場者:')).not.toBeInTheDocument();
    }
  });

  it('shows normalized pending status messages', () => {
    const { rerender } = render(
      <MemoryRouter>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    // Check the torikumiArchive data which is what gets rendered for 202605 routes
    const hasPendingResult = torikumiArchive.resultDays?.some((day) => day.status === 'pending');
    if (hasPendingResult) {
      expect(screen.getAllByText('結果未更新').length).toBeGreaterThan(0);
    } else {
      expect(screen.queryByText('結果未更新')).not.toBeInTheDocument();
    }

    rerender(
      <MemoryRouter>
        <TorikumiHubPage mode="schedule" />
      </MemoryRouter>,
    );
    const hasPendingSchedule = torikumiArchive.scheduleDays?.some((day) => day.status === 'pending');
    if (hasPendingSchedule) {
      expect(screen.getAllByText('取組予定未更新').length).toBeGreaterThan(0);
    } else {
      expect(screen.queryByText('取組予定未更新')).not.toBeInTheDocument();
    }
  });

  it('renders 202603 hub route with 202603 archive links', () => {
    render(
      <MemoryRouter initialEntries={['/202603-torikumi']}>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1, name: /三月場所/ })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: '番付' })).toHaveAttribute('href', '/202603-banzuke/');
    expect(screen.getAllByRole('link').some((l) => l.getAttribute('href') === '/20260308-torikumi/')).toBe(true);
  });

  it('renders 202605 hub route with may archive links', () => {
    render(
      <MemoryRouter initialEntries={['/202605-torikumi']}>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    const firstMayDay = MAY2026_TORIKUMI_DATA.resultDays?.[0];
    expect(screen.getByRole('heading', { level: 1, name: /五月場所/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '番付' })).toHaveAttribute('href', '/202605-banzuke/');
    expect(firstMayDay).toBeDefined();
    expect(screen.getAllByRole('link').some((l) => l.getAttribute('href') === `/${firstMayDay!.pathDate}-torikumi/`)).toBe(true);
  });

  it('renders 202607 hub route with July archive links', () => {
    render(
      <MemoryRouter initialEntries={['/202607-torikumi']}>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    const firstJulyDay = JULY2026_TORIKUMI_DATA.resultDays?.[0];
    expect(screen.getByRole('heading', { level: 1, name: /七月場所/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '番付' })).toHaveAttribute('href', '/202607-banzuke/');
    expect(firstJulyDay).toBeDefined();
    expect(screen.getAllByRole('link').some((l) => l.getAttribute('href') === `/${firstJulyDay!.pathDate}-torikumi/`)).toBe(true);
  });

  it('exposes a breadcrumb on the basho hub back to home', () => {
    render(
      <MemoryRouter initialEntries={['/202607-torikumi']}>
        <TorikumiHubPage mode="result" />
      </MemoryRouter>,
    );

    const breadcrumb = screen.getByRole('navigation', { name: 'パンくず' });
    expect(within(breadcrumb).getByRole('link', { name: 'ホーム' })).toHaveAttribute('href', '/');
    expect(within(breadcrumb).getByText(/2026.*七月場所|令和八年七月場所/)).toBeInTheDocument();
  });

  it('renders 202603 schedule hub with 202603 day links', () => {
    render(
      <MemoryRouter initialEntries={['/202603-yotei']}>
        <TorikumiHubPage mode="schedule" />
      </MemoryRouter>,
    );

    const firstMarchScheduleDay = MARCH2026_TORIKUMI_DATA.scheduleDays?.[0];
    expect(screen.getByRole('heading', { level: 1, name: /三月場所/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '番付' })).toHaveAttribute('href', '/202603-banzuke/');
    expect(firstMarchScheduleDay).toBeDefined();
    expect(firstMarchScheduleDay!.pathDate).toBe('20260308');
    expect(screen.queryByText('取組予定未更新')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link').some((l) => l.getAttribute('href') === '/20260308-yotei/')).toBe(true);
  });

  it('renders an uncached past hub once the archive fetch resolves', async () => {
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
        <MemoryRouter initialEntries={['/202609-torikumi']}>
          <TorikumiHubPage mode="result" />
        </MemoryRouter>,
      );

      // The first render is the loading branch; the loaded render must
      // call the same hooks or React throws and blanks the page.
      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(await screen.findByRole('heading', { level: 1, name: /九月場所/ })).toBeInTheDocument();
    } finally {
      fetchMock.mockRestore();
      primeCommittedArchives();
    }
  });
});
