import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionProvider } from './auth-session';
import {
  MY_RIKISHI_STORAGE_KEY,
  MyRikishiProvider,
  useMyRikishi,
} from './my-rikishi';

function Probe() {
  const { ids, authenticated, syncing, syncError } = useMyRikishi();
  return <span>{JSON.stringify({ ids, authenticated, syncing, syncError })}</span>;
}

function TruncatedProbe() {
  const { ids, syncTruncated, syncError, syncing } = useMyRikishi();
  return <span>{JSON.stringify({ count: ids.length, syncTruncated, syncError, syncing })}</span>;
}

function ToggleProbe() {
  const { ids, syncError, toggle } = useMyRikishi();
  return (
    <button type="button" onClick={() => toggle(4)}>
      {JSON.stringify({ ids, syncError })}
    </button>
  );
}

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('MyRikishiProvider', () => {
  it('merges local and account favorites once after sign-in', async () => {
    localStorage.setItem(MY_RIKISHI_STORAGE_KEY, JSON.stringify([3]));
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input === '/api/auth/session') {
        return Response.json({ authenticated: true, user: { id: 'user-1', displayName: 'Dai' } });
      }
      if (input === '/api/my-rikishi' && !init?.method) return Response.json({ ids: [1, 3] });
      if (input === '/api/my-rikishi' && init?.method === 'PUT') return Response.json({ ids: [3, 1] });
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthSessionProvider>
        <MyRikishiProvider><Probe /></MyRikishiProvider>
      </AuthSessionProvider>,
    );

    await waitFor(() => expect(screen.getByText(JSON.stringify({
      ids: [3, 1],
      authenticated: true,
      syncing: false,
      syncError: false,
    }))).toBeInTheDocument());
    expect(localStorage.getItem(MY_RIKISHI_STORAGE_KEY)).toBe('[3,1]');
    expect(fetchMock).toHaveBeenCalledWith('/api/my-rikishi', expect.objectContaining({ method: 'PUT' }));
  });

  it('retains local favorites when account synchronization fails', async () => {
    localStorage.setItem(MY_RIKISHI_STORAGE_KEY, JSON.stringify([3]));
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (input === '/api/auth/session') {
        return Response.json({ authenticated: true, user: { id: 'user-1', displayName: 'Dai' } });
      }
      return new Response(null, { status: 503 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthSessionProvider>
        <MyRikishiProvider><Probe /></MyRikishiProvider>
      </AuthSessionProvider>,
    );

    await waitFor(() => expect(screen.getByText(JSON.stringify({
      ids: [3],
      authenticated: true,
      syncing: false,
      syncError: true,
    }))).toBeInTheDocument());
    expect(localStorage.getItem(MY_RIKISHI_STORAGE_KEY)).toBe('[3]');
  });

  it('retries a failed merge before pushing local-only favorites', async () => {
    localStorage.setItem(MY_RIKISHI_STORAGE_KEY, JSON.stringify([3]));
    let remoteLoads = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (input === '/api/auth/session') {
        return Response.json({ authenticated: true, user: { id: 'user-1', displayName: 'Dai' } });
      }
      if (input === '/api/my-rikishi' && !init?.method) {
        remoteLoads += 1;
        if (remoteLoads === 1) return new Response(null, { status: 503 });
        return Response.json({ ids: [1, 3] });
      }
      if (input === '/api/my-rikishi' && init?.method === 'PUT') {
        return Response.json(JSON.parse(String(init.body)));
      }
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthSessionProvider>
        <MyRikishiProvider><ToggleProbe /></MyRikishiProvider>
      </AuthSessionProvider>,
    );

    await waitFor(() => expect(screen.getByRole('button')).toHaveTextContent('"syncError":true'));

    await userEvent.setup().click(screen.getByRole('button'));

    await waitFor(() => expect(screen.getByRole('button')).toHaveTextContent('"syncError":false'));
    expect(fetchMock).toHaveBeenCalledWith('/api/my-rikishi', expect.objectContaining({
      method: 'PUT',
      body: JSON.stringify({ ids: [3, 4, 1] }),
    }));
    expect(remoteLoads).toBe(2);
  });

  it('reports a truncated merge without overwriting the account list', async () => {
    const local = Array.from({ length: 20 }, (_, index) => index + 1);
    localStorage.setItem(MY_RIKISHI_STORAGE_KEY, JSON.stringify(local));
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
    vi.stubGlobal('fetch', fetchMock);

    render(
      <AuthSessionProvider>
        <MyRikishiProvider><TruncatedProbe /></MyRikishiProvider>
      </AuthSessionProvider>,
    );

    await waitFor(() => expect(screen.getByText(JSON.stringify({
      count: 20,
      syncTruncated: true,
      syncError: false,
      syncing: false,
    }))).toBeInTheDocument());
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });
});
