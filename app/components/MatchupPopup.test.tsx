import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import MatchupPopup from './MatchupPopup';

describe('MatchupPopup', () => {
  it('renders "取組予定" badge and info button', () => {
    render(
      <MemoryRouter>
        <MatchupPopup
          eastId={4001}
          westId={4002}
          eastName="大の里"
          westName="大栄翔"
          matchupWinsMap={new Map()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('取組予定')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '取組予定 - 過去の対戦成績を見る' })).toBeInTheDocument();
  });

  it('displays matchup head-to-head score and link to compare page when opened', () => {
    const map = new Map<string, [number, number]>();
    map.set('4001,4002', [3, 1]);

    render(
      <MemoryRouter>
        <MatchupPopup
          eastId={4001}
          westId={4002}
          eastName="大の里"
          westName="大栄翔"
          matchupWinsMap={map}
        />
      </MemoryRouter>
    );

    const triggerBtn = screen.getByRole('button', { name: '取組予定 - 過去の対戦成績を見る' });
    fireEvent.click(triggerBtn);

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
    const compareLink = screen.getByRole('link', { name: /対戦成績・合口を見る/ });
    expect(compareLink).toHaveAttribute('href', '/compare/?ids=4001,4002');
  });

  it('displays "初顔合わせ" when no previous bouts exist', () => {
    render(
      <MemoryRouter>
        <MatchupPopup
          eastId={4001}
          westId={4003}
          eastName="大の里"
          westName="新力士"
          matchupWinsMap={new Map()}
        />
      </MemoryRouter>
    );

    const triggerBtn = screen.getByRole('button', { name: '取組予定 - 過去の対戦成績を見る' });
    fireEvent.click(triggerBtn);

    expect(screen.getByText('初顔合わせ')).toBeInTheDocument();
  });

  it('traps focus in the mobile sheet and restores focus to its trigger on Escape', async () => {
    const originalWidth = window.innerWidth;
    window.innerWidth = 500;
    try {
      const user = userEvent.setup();
      const map = new Map<string, [number, number]>();
      map.set('4001,4002', [3, 1]);
      render(
        <MemoryRouter>
          <MatchupPopup
            eastId={4001}
            westId={4002}
            eastName="大の里"
            westName="大栄翔"
            matchupWinsMap={map}
          />
        </MemoryRouter>,
      );

      const trigger = screen.getByRole('button', { name: '取組予定 - 過去の対戦成績を見る' });
      await user.click(trigger);
      const sheet = screen.getByRole('dialog');
      const closeButton = within(sheet).getByRole('button', { name: '閉じる' });
      expect(closeButton).toHaveFocus();

      await user.tab({ shift: true });
      expect(sheet.contains(document.activeElement)).toBe(true);

      await user.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(trigger).toHaveFocus();
    } finally {
      window.innerWidth = originalWidth;
    }
  });

  it('renders X share button with web intent link when opened', () => {
    const map = new Map<string, [number, number]>();
    map.set('4001,4002', [3, 1]);

    render(
      <MemoryRouter>
        <MatchupPopup
          eastId={4001}
          westId={4002}
          eastName="大の里"
          westName="大栄翔"
          matchupWinsMap={map}
          bashoTitle="令和八年十一月場所"
          dayLabel="初日"
        />
      </MemoryRouter>
    );

    const triggerBtn = screen.getByRole('button', { name: '取組予定 - 過去の対戦成績を見る' });
    fireEvent.click(triggerBtn);

    const shareLink = screen.getByRole('link', { name: /大の里対大栄翔の対戦成績をXでシェア/ });
    expect(shareLink).toBeInTheDocument();
    expect(shareLink).toHaveAttribute('target', '_blank');
    expect(shareLink).toHaveAttribute('rel', 'noopener noreferrer');
    const href = shareLink.getAttribute('href');
    expect(href).toContain('https://twitter.com/intent/tweet?');
    expect(href).toContain('url=https%3A%2F%2Fosada.us%2Fcompare%2F%3Fids%3D4001%2C4002');
  });
});
