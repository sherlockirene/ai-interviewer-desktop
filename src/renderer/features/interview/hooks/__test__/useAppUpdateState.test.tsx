// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import type { UpdateState } from 'shared/update/types';
import { useAppUpdateState } from '../useAppUpdateState';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const renderHookProbe = (updateApi?: typeof window.App.update) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);
  const snapshots: UpdateState[] = [];

  window.App = {
    ...window.App,
    update: updateApi,
  } as typeof window.App;

  function Probe() {
    const state = useAppUpdateState();
    snapshots.push(state);
    return null;
  }

  act(() => {
    root.render(<Probe />);
  });

  return { snapshots };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('useAppUpdateState', () => {
  it('hydrates and subscribes to preload update state', async () => {
    const listenerRefs: Array<(state: UpdateState) => void> = [];
    const updateApi = {
      getState: vi.fn().mockResolvedValue({ status: 'idle' } satisfies UpdateState),
      getSource: vi.fn().mockResolvedValue('github'),
      setSource: vi.fn().mockResolvedValue('github'),
      installUpdate: vi.fn(),
      checkForUpdates: vi.fn(),
      onStateChange: vi.fn((listener: (state: UpdateState) => void) => {
        listenerRefs.push(listener);
        return () => undefined;
      }),
    };

    const { snapshots } = renderHookProbe(updateApi as typeof window.App.update);

    await act(async () => {
      await Promise.resolve();
    });
    await act(async () => {
      listenerRefs[0]?.({ status: 'downloaded', version: '0.1.1' });
    });

    expect(updateApi.getState).toHaveBeenCalledTimes(1);
    expect(updateApi.onStateChange).toHaveBeenCalledTimes(1);
    expect(snapshots.at(-1)).toEqual({
      status: 'downloaded',
      version: '0.1.1',
    });
  });

  it('keeps newer subscribed state when getState resolves stale data later', async () => {
    const listenerRefs: Array<(state: UpdateState) => void> = [];
    let resolveState: ((state: UpdateState) => void) | null = null;
    const updateApi = {
      getState: vi.fn().mockImplementation(
        () =>
          new Promise<UpdateState>(resolve => {
            resolveState = resolve;
          })
      ),
      getSource: vi.fn().mockResolvedValue('github'),
      setSource: vi.fn().mockResolvedValue('github'),
      installUpdate: vi.fn(),
      checkForUpdates: vi.fn(),
      onStateChange: vi.fn((listener: (state: UpdateState) => void) => {
        listenerRefs.push(listener);
        return () => undefined;
      }),
    };

    const { snapshots } = renderHookProbe(updateApi as typeof window.App.update);

    await act(async () => {
      listenerRefs[0]?.({ status: 'downloaded', version: '0.0.2' });
      resolveState?.({ status: 'idle' });
      await Promise.resolve();
    });

    expect(snapshots.at(-1)).toEqual({
      status: 'downloaded',
      version: '0.0.2',
    });
  });

  it('keeps subscribed downloading state when getState resolves stale data later', async () => {
    const listenerRefs: Array<(state: UpdateState) => void> = [];
    let resolveState: ((state: UpdateState) => void) | null = null;
    const updateApi = {
      getState: vi.fn().mockImplementation(
        () =>
          new Promise<UpdateState>(resolve => {
            resolveState = resolve;
          })
      ),
      getSource: vi.fn().mockResolvedValue('github'),
      setSource: vi.fn().mockResolvedValue('github'),
      installUpdate: vi.fn(),
      checkForUpdates: vi.fn(),
      onStateChange: vi.fn((listener: (state: UpdateState) => void) => {
        listenerRefs.push(listener);
        return () => undefined;
      }),
    };

    const { snapshots } = renderHookProbe(updateApi as typeof window.App.update);

    await act(async () => {
      listenerRefs[0]?.({
        status: 'downloading',
        percent: 75,
        transferredBytes: 75,
        totalBytes: 100,
      });
      resolveState?.({ status: 'idle' });
      await Promise.resolve();
    });

    expect(snapshots.at(-1)).toEqual({
      status: 'downloading',
      percent: 75,
      transferredBytes: 75,
      totalBytes: 100,
    });
  });
});
