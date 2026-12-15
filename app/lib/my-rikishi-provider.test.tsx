import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionProvider, useAuthSession } from './auth-session';
import {
  MY_RIKISHI_STORAGE_KEY,
  MyRikishiProvider,
  useMyRikishi,
} from './my-rikishi';

function Probe() {
  const { ids, authenticated, syncing, syncError } = useMyRikishi();
  return <span>{JSON.stringify({ ids, authenticated, syncing, syncError })}</span>;
}

function SyncProbe() {
  const { logout } = useAuthSession();
  const { ids, toggle, clear, syncTruncated, syncError, syncing } = useMyRikishi();
  return <>
    <output aria-label="Sync state">{JSON.stringify({ ids, syncTruncated, syncError, syncing })}</output>
    <button onClick={() => toggle(1)}>Toggle 1</button>
    <button onClick={() => toggle(2)}>Toggle 2</button>
    <button onClick={() => toggle(3)}>Toggle 3</button>
    <button onClick={clear}>Clear</button>
    <button onClick={() => void logout()}>Log out</button>
  </>;
}

const deviceIds = Array.from({ length: 20 }, (_, index) => index + 1);

function setupOverflow() {
  localStorage.setItem(MY_RIKISHI_STORAGE_KEY, JSON.stringify(deviceIds));
  let accountIds = [21, 22];
  const writes: number[][] = [];
  const load = vi.fn(async () => Response.json({ ids: accountIds }));
  const replace = vi.fn(async (ids: number[]) => {
    accountIds = ids;
    return Response.json({ ids });
  });
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (input === '/api/auth/session') {
      return Response.json({ authenticated: true, user: { id: 'user-1', displayName: 'Dai' } });
    }
    if (input === '/api/auth/logout') return new Response(null, { status: 204 });
    if (input === '/api/my-rikishi' && !init?.method) return load();
    if (input === '/api/my-rikishi' && init?.method === 'PUT') {
      const { ids } = JSON.parse(String(init.body)) as { ids: number[] };
      writes.push(ids);
      return replace(ids);
    }
    return new Response(null, { status: 404 });
  });
  render(<AuthSessionProvider><MyRikishiProvider><SyncProbe /></MyRikishiProvider></AuthSessionProvider>);
  return { load, replace, writes, user: userEvent.setup() };
}

async function expectSyncState(ids: number[], syncTruncated: boolean, syncError = false) {
  await waitFor(() => {
    const state = screen.getByLabelText('Sync state');
    expect(JSON.parse(state.textContent ?? '')).toEqual({ ids, syncTruncated, syncError, syncing: false });
    expect(localStorage.getItem(MY_RIKISHI_STORAGE_KEY)).toBe(JSON.stringify(ids));
  });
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

  it('blocks replacements until the full union fits and preserves account-only favorites', async () => {
    const { load, writes, user } = setupOverflow();
    await expectSyncState(deviceIds, true);
    expect(writes).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Toggle 1' }));
    await expectSyncState(deviceIds.slice(1), true);
    expect(load).toHaveBeenCalledTimes(2);
    expect(writes).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Toggle 2' }));
    const merged = [...deviceIds.slice(2), 21, 22];
    await expectSyncState(merged, false);
    expect(load).toHaveBeenCalledTimes(3);
    expect(writes).toEqual([merged]);

    await user.click(screen.getByRole('button', { name: 'Toggle 3' }));
    await expectSyncState(merged.slice(1), false);
    expect(load).toHaveBeenCalledTimes(3);
    expect(writes).toEqual([merged, merged.slice(1)]);
  });

  it('keeps the device edits and retries against the account after a failed replacement', async () => {
    const { load, replace, writes, user } = setupOverflow();
    await expectSyncState(deviceIds, true);
    await user.click(screen.getByRole('button', { name: 'Toggle 1' }));
    await expectSyncState(deviceIds.slice(1), true);

    replace.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await user.click(screen.getByRole('button', { name: 'Toggle 2' }));
    await expectSyncState(deviceIds.slice(2), true, true);

    load.mockResolvedValueOnce(Response.json({ ids: [21, 22, 23] }));
    await user.click(screen.getByRole('button', { name: 'Toggle 3' }));
    const merged = [...deviceIds.slice(3), 21, 22, 23];
    await expectSyncState(merged, false);
    expect(load).toHaveBeenCalledTimes(4);
    expect(writes).toEqual([[...deviceIds.slice(2), 21, 22], merged]);
  });

  it('clears only the device favorites while the merge is unresolved', async () => {
    const { writes, user } = setupOverflow();
    await expectSyncState(deviceIds, true);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await expectSyncState([21, 22], false);
    expect(writes).toEqual([[21, 22]]);
  });

  it('folds edits made during a retry load into a single replacement', async () => {
    const { load, writes, user } = setupOverflow();
    await expectSyncState(deviceIds, true);
    let finishLoad!: (response: Response) => void;
    load.mockImplementationOnce(() => new Promise((resolve) => { finishLoad = resolve; }));

    await user.click(screen.getByRole('button', { name: 'Toggle 1' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'Toggle 2' }));
    await act(async () => finishLoad(Response.json({ ids: [21, 22] })));

    const merged = [...deviceIds.slice(2), 21, 22];
    await expectSyncState(merged, false);
    expect(load).toHaveBeenCalledTimes(2);
    expect(writes).toEqual([merged]);
  });

  it('does not resurrect a device favorite removed while the first PUT is pending', async () => {
    const { load, replace, writes, user } = setupOverflow();
    await expectSyncState(deviceIds, true);
    await user.click(screen.getByRole('button', { name: 'Toggle 1' }));
    await expectSyncState(deviceIds.slice(1), true);

    let finishWrite!: (response: Response) => void;
    replace.mockImplementationOnce(() => new Promise((resolve) => { finishWrite = resolve; }));
    await user.click(screen.getByRole('button', { name: 'Toggle 2' }));
    await waitFor(() => expect(replace).toHaveBeenCalledTimes(1));
    await user.click(screen.getByRole('button', { name: 'Toggle 3' }));

    const firstWrite = [...deviceIds.slice(2), 21, 22];
    load.mockResolvedValueOnce(Response.json({ ids: firstWrite }));
    await act(async () => finishWrite(Response.json({ ids: firstWrite })));
    const merged = [...deviceIds.slice(3), 21, 22];
    await expectSyncState(merged, false);
    expect(writes).toEqual([firstWrite, merged]);
  });

  it('ignores a delayed account load after logout', async () => {
    const { load, writes, user } = setupOverflow();
    await expectSyncState(deviceIds, true);
    let finishLoad!: (response: Response) => void;
    load.mockImplementationOnce(() => new Promise((resolve) => { finishLoad = resolve; }));

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await user.click(screen.getByRole('button', { name: 'Log out' }));
    await expectSyncState([], false);
    await act(async () => finishLoad(Response.json({ ids: [21, 22] })));
    await expectSyncState([], false);
    expect(writes).toEqual([]);
  });
});
