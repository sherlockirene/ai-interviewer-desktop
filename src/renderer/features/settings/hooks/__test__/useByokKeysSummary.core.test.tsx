// @vitest-environment jsdom
// Unit tests for useByokKeysSummary - core loading and refresh behavior.
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  useByokKeysSummary,
  type UseByokKeysSummaryOutput,
} from '../useByokKeysSummary';

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('useByokKeysSummary - core', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('exposes the canonical credential summary without remapping its identity', async () => {
    const listProfileProviderSnapshots = vi.fn().mockResolvedValue([
      {
        providerId: 'openai',
        lastUsedCredentialId: 'default',
        credentialSummaries: [
          {
            credentialId: 'default',
            displayMask: '****test',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
    ]);
    const onByokProvidersChange = vi.fn();
    const onByokProvidersByDomainChange = vi.fn();
    const api = {
      listProfileProviderSnapshots,
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn(),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    const observed: UseByokKeysSummaryOutput[] = [];

    const HookHost = () => {
      const result = useByokKeysSummary({
        activeProfileId: 'default',
        onByokProvidersChange,
        onByokProvidersByDomainChange,
      });
      useEffect(() => {
        observed.push(result);
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(listProfileProviderSnapshots).toHaveBeenCalledTimes(1);
    expect(listProfileProviderSnapshots).toHaveBeenCalledWith('default');
    expect(onByokProvidersChange).toHaveBeenCalledWith(
      ['openai'],
      expect.objectContaining({ openai: 'default' })
    );
    expect(onByokProvidersByDomainChange).toHaveBeenCalledWith(
      expect.objectContaining({ ai: ['openai'] }),
      expect.objectContaining({
        ai: expect.objectContaining({ openai: 'default' }),
        embedding: expect.objectContaining({ openai: 'default' }),
      })
    );
    expect(observed.at(-1)?.summaries.openai).toEqual([
      expect.objectContaining({
        credentialId: 'default',
      }),
    ]);

    act(() => {
      root.unmount();
    });
  });

  it('surfaces a Keychain read failure instead of treating saved keys as absent', async () => {
    const api = {
      listProfileProviderSnapshots: vi
        .fn()
        .mockRejectedValue({ code: 'encryption_unavailable' }),
      setLastUsedCredentialId: vi.fn(),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn(),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    const latest: { current?: UseByokKeysSummaryOutput } = {};

    const HookHost = () => {
      const result = useByokKeysSummary({ activeProfileId: 'default' });
      useEffect(() => {
        latest.current = result;
      }, [result]);
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(latest.current?.credentialSnapshotError).toBe(
      'credential_storage_unavailable'
    );

    act(() => {
      root.unmount();
    });
  });

  it('distinguishes a general credential read error from unavailable secure storage', async () => {
    const api = {
      listProfileProviderSnapshots: vi
        .fn()
        .mockRejectedValue({ code: 'io_error' }),
      setLastUsedCredentialId: vi.fn(),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn(),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    const latest: { current?: UseByokKeysSummaryOutput } = {};

    const HookHost = () => {
      const result = useByokKeysSummary({ activeProfileId: 'default' });
      useEffect(() => {
        latest.current = result;
      }, [result]);
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(latest.current?.credentialSnapshotError).toBe(
      'credential_read_failed'
    );

    act(() => {
      root.unmount();
    });
  });

  it('reloads snapshots when refreshNonce changes', async () => {
    const api = {
      listProfileProviderSnapshots: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([
          {
            providerId: 'openai',
            lastUsedCredentialId: 'default',
            credentialSummaries: [
              {
                credentialId: 'default',
                displayMask: '****test',
                createdAt: 1,
                updatedAt: 1,
              },
            ],
          },
        ]),
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn(),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokKeysSummaryOutput | null = null;

    const HookHost = (props: { refreshNonce: number }) => {
      const result = useByokKeysSummary({
        activeProfileId: 'default',
        refreshNonce: props.refreshNonce,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<HookHost refreshNonce={0} />);
      await flushMicrotasks();
    });

    await act(async () => {
      root.render(<HookHost refreshNonce={1} />);
      await flushMicrotasks();
    });

    expect(api.listProfileProviderSnapshots).toHaveBeenCalledTimes(2);
    const latestSnapshot = latest as unknown as UseByokKeysSummaryOutput;
    expect(latestSnapshot).toBeTruthy();
    expect(latestSnapshot.summaries.openai).toHaveLength(1);

    act(() => {
      root.unmount();
    });
  });

  it('ignores stale profile snapshot result when profile switches quickly', async () => {
    const createDeferred = <T,>() => {
      let resolve!: (value: T | PromiseLike<T>) => void;
      const promise = new Promise<T>(innerResolve => {
        resolve = innerResolve;
      });
      return { promise, resolve };
    };

    const profileA = createDeferred<Array<Record<string, unknown>>>();
    const profileC = createDeferred<Array<Record<string, unknown>>>();
    const listProfileProviderSnapshots = vi
      .fn()
      .mockImplementation((profileId: string) => {
        if (profileId === 'a') {
          return profileA.promise;
        }
        if (profileId === 'c') {
          return profileC.promise;
        }
        return Promise.resolve([]);
      });
    const api = {
      listProfileProviderSnapshots,
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn(),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokKeysSummaryOutput | null = null;

    const HookHost = (props: { profileId: string }) => {
      const result = useByokKeysSummary({
        activeProfileId: props.profileId,
      });
      useEffect(() => {
        latest = result;
      }, [result]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<HookHost profileId="a" />);
      await flushMicrotasks();
    });
    await act(async () => {
      root.render(<HookHost profileId="c" />);
      await flushMicrotasks();
    });

    profileC.resolve([]);
    await act(async () => {
      await flushMicrotasks();
    });

    profileA.resolve([
      {
        providerId: 'openai',
        lastUsedCredentialId: 'a2',
        credentialSummaries: [
          {
            credentialId: 'a2',
            displayMask: '****a2',
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
    ]);
    await act(async () => {
      await flushMicrotasks();
    });

    const latestSnapshot = latest as unknown as UseByokKeysSummaryOutput;
    expect(latestSnapshot).toBeTruthy();
    expect(latestSnapshot.summaries.openai).toEqual([]);

    act(() => {
      root.unmount();
    });
  });
});
