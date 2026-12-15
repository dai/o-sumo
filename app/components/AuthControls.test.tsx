import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionProvider } from '../lib/auth-session';
import { MyRikishiProvider } from '../lib/my-rikishi';
import AuthControls from './AuthControls';

function renderControls(
  fetcher: typeof fetch,
  initialEntry: string = '/my-rikishi/',
  variant?: 'compact',
) {
  vi.stubGlobal('fetch', fetcher);
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthSessionProvider>
        <MyRikishiProvider><AuthControls variant={variant} /></MyRikishiProvider>
      </AuthSessionProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('AuthControls', () => {
  it('offers optional Google sign-in while preserving local mode', async () => {
    renderControls(vi.fn().mockResolvedValue(Response.json({ authenticated: false })));
    const signIn = await screen.findByRole('link', { name: 'Google でログイン' });
    expect(signIn).toHaveAttribute('href', '/api/auth/google?returnTo=%2Fmy-rikishi%2F');
    expect(screen.getByText('ログインしなくても、この端末には保存できます。')).toBeInTheDocument();
    expect(screen.getByText('※ パスワード入力は不要です')).toBeInTheDocument();
  });

  it('preserves the current page in returnTo when signing in from another page', async () => {
    renderControls(vi.fn().mockResolvedValue(Response.json({ authenticated: false })), '/20260913-torikumi/');
    const signIn = await screen.findByRole('link', { name: 'Google でログイン' });
    expect(signIn).toHaveAttribute('href', '/api/auth/google?returnTo=%2F20260913-torikumi%2F');
  });

  it('does not render the sign-in explanation in the compact variant', async () => {
    renderControls(vi.fn().mockResolvedValue(Response.json({ authenticated: false })), '/', 'compact');
    const signIn = await screen.findByRole('link', { name: 'Google でログイン' });
    expect(signIn).toHaveAttribute('href', '/api/auth/google?returnTo=%2F');
    expect(screen.queryByText('ログインしなくても、この端末には保存できます。')).not.toBeInTheDocument();
    expect(screen.queryByText('※ パスワード入力は不要です')).not.toBeInTheDocument();
  });

  it('preserves the root page in returnTo when signing in from homepage', async () => {
    renderControls(vi.fn().mockResolvedValue(Response.json({ authenticated: false })), '/');
    const signIn = await screen.findByRole('link', { name: 'Google でログイン' });
    expect(signIn).toHaveAttribute('href', '/api/auth/google?returnTo=%2F');
  });

  it('warns when the account merge exceeds the saved rikishi limit', async () => {
    const local = Array.from({ length: 20 }, (_, index) => index + 1);
    localStorage.setItem('o-sumo:my-rikishi:v1', JSON.stringify(local));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input === '/api/auth/session') {
        return Response.json({ authenticated: true, user: { id: 'user-1', displayName: 'Dai' } });
      }
      if (input === '/api/my-rikishi' && !init?.method) return Response.json({ ids: [21] });
      if (input === '/api/my-rikishi' && init?.method === 'PUT') {
        throw new Error('truncated merge must not overwrite remote favorites');
      }
      return new Response(null, { status: 404 });
    });
    renderControls(fetchMock);

    expect(await screen.findByText(/端末とアカウントのお気に入りを合わせると20人を超えるため、同期を一時停止しました。端末のお気に入りを減らすと、同期を再試行します。/)).toBeInTheDocument();
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
    });
  });

  it('shows the account and signs out without clearing local selections', async () => {
    localStorage.setItem('o-sumo:my-rikishi:v1', '[3]');
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input === '/api/auth/session') {
        return Response.json({ authenticated: true, user: { id: 'user-1', displayName: 'Dai' } });
      }
      if (input === '/api/my-rikishi' && !init?.method) return Response.json({ ids: [] });
      if (input === '/api/my-rikishi' && init?.method === 'PUT') return Response.json({ ids: [3] });
      if (input === '/api/auth/logout') return Response.json({ ok: true });
      return new Response(null, { status: 404 });
    });
    renderControls(fetchMock);

    expect(await screen.findByText('Dai')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'ログアウト' }));
    expect(await screen.findByRole('link', { name: 'Google でログイン' })).toBeInTheDocument();
    expect(localStorage.getItem('o-sumo:my-rikishi:v1')).toBe('[3]');
  });
});
