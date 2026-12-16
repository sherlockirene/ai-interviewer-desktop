// @vitest-environment jsdom
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  useByokProfileSwitcher,
  type UseByokProfileSwitcherOutput,
} from '../useByokProfileSwitcher';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('useByokProfileSwitcher', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads profiles and aligns with persisted profile when available', async () => {
    const onPersistActiveProfileIdChange = vi.fn();
    const api = {
      listProfiles: vi.fn().mockResolvedValue(['default', 'work']),
      createProfile: vi.fn().mockResolvedValue(undefined),
      renameProfile: vi.fn().mockResolvedValue(undefined),
      deleteProfile: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokProfileSwitcherOutput | null = null;

    const HookHost = () => {
      const result = useByokProfileSwitcher({
        persistedActiveProfileId: 'work',
        onPersistActiveProfileIdChange,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    const current = latest as UseByokProfileSwitcherOutput;
    expect(onPersistActiveProfileIdChange).not.toHaveBeenCalled();
    expect(current.activeProfileId).toBe('work');
    expect(current.profiles).toEqual([
      'default',
      'work',
    ]);
  });

  it('switches profile and persists selected id', async () => {
    const onPersistActiveProfileIdChange = vi.fn();
    const api = {
      listProfiles: vi.fn().mockResolvedValue(['default', 'work']),
      createProfile: vi.fn().mockResolvedValue(undefined),
      renameProfile: vi.fn().mockResolvedValue(undefined),
      deleteProfile: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokProfileSwitcherOutput | null = null;

    const HookHost = () => {
      const result = useByokProfileSwitcher({
        persistedActiveProfileId: 'default',
        onPersistActiveProfileIdChange,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    const current = latest as UseByokProfileSwitcherOutput;
    await act(async () => {
      await current.switchProfile('work');
      await flushMicrotasks();
    });

    expect(onPersistActiveProfileIdChange).toHaveBeenCalledWith('work');
    expect((latest as UseByokProfileSwitcherOutput).activeProfileId).toBe(
      'work'
    );
  });

  it('falls back to default profile when byok api is unavailable', async () => {
    const onPersistActiveProfileIdChange = vi.fn();
    vi.stubGlobal('window', { App: {} });
    let latest: UseByokProfileSwitcherOutput | null = null;

    const HookHost = () => {
      const result = useByokProfileSwitcher({
        persistedActiveProfileId: 'work',
        onPersistActiveProfileIdChange,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    const current = latest as UseByokProfileSwitcherOutput;
    expect(onPersistActiveProfileIdChange).toHaveBeenCalledWith('default');
    expect(current.activeProfileId).toBe('default');
  });

  it('repairs an invalid persisted profile from the available profile list', async () => {
    const onPersistActiveProfileIdChange = vi.fn();
    const api = {
      listProfiles: vi.fn().mockResolvedValue(['default', 'work']),
      createProfile: vi.fn().mockResolvedValue(undefined),
      renameProfile: vi.fn().mockResolvedValue(undefined),
      deleteProfile: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokProfileSwitcherOutput | null = null;

    const HookHost = () => {
      const result = useByokProfileSwitcher({
        persistedActiveProfileId: 'removed-profile',
        onPersistActiveProfileIdChange,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(latest).not.toBeNull();
    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    expect(latest).toMatchObject({ activeProfileId: 'default' });
    expect(onPersistActiveProfileIdChange).toHaveBeenLastCalledWith('default');
  });

  it('creates, renames and deletes profiles through byok api', async () => {
    const onPersistActiveProfileIdChange = vi.fn();
    const listProfiles = vi
      .fn()
      .mockResolvedValueOnce(['default'])
      .mockResolvedValueOnce(['default', 'work'])
      .mockResolvedValueOnce(['default', 'work-renamed'])
      .mockResolvedValueOnce(['default']);
    const api = {
      listProfiles,
      createProfile: vi.fn().mockResolvedValue(undefined),
      renameProfile: vi.fn().mockResolvedValue(undefined),
      deleteProfile: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokProfileSwitcherOutput | null = null;

    const HookHost = () => {
      const result = useByokProfileSwitcher({
        persistedActiveProfileId: 'default',
        onPersistActiveProfileIdChange,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    await act(async () => {
      await latest?.createProfile('work');
      await flushMicrotasks();
    });
    expect(api.createProfile).toHaveBeenCalledWith('work');
    expect((latest as UseByokProfileSwitcherOutput).activeProfileId).toBe('work');

    await act(async () => {
      await latest?.renameProfile('work', 'work-renamed');
      await flushMicrotasks();
    });
    expect(api.renameProfile).toHaveBeenCalledWith('work', 'work-renamed');

    await act(async () => {
      await latest?.deleteProfile('work-renamed');
      await flushMicrotasks();
    });
    expect(api.deleteProfile).toHaveBeenCalledWith('work-renamed');
  });

  it('keeps newly-created profile active instead of falling back to persisted id', async () => {
    const onPersistActiveProfileIdChange = vi.fn();
    const listProfiles = vi
      .fn()
      .mockResolvedValueOnce(['default'])
      .mockResolvedValueOnce(['default', 'c-profile']);
    const api = {
      listProfiles,
      createProfile: vi.fn().mockResolvedValue(undefined),
      renameProfile: vi.fn().mockResolvedValue(undefined),
      deleteProfile: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokProfileSwitcherOutput | null = null;

    const HookHost = () => {
      const result = useByokProfileSwitcher({
        persistedActiveProfileId: 'default',
        onPersistActiveProfileIdChange,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    await act(async () => {
      await latest?.createProfile('c profile');
      await flushMicrotasks();
    });

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    expect((latest as UseByokProfileSwitcherOutput).activeProfileId).toBe(
      'c-profile'
    );
    expect(onPersistActiveProfileIdChange).toHaveBeenLastCalledWith('c-profile');
  });
});
