// @vitest-environment jsdom
// Unit tests for useByokKeysSummary - profile isolation.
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

describe('useByokKeysSummary - profile isolation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps key selection isolated across profiles for ai and embedding', async () => {
    const lastUsedByProfile: Record<string, string | null> = {
      a: 'a1',
      b: 'b2',
      c: null,
    };
    const keysByProfile: Record<
      string,
      Array<{ credentialId: string; displayMask: string; createdAt: number; updatedAt: number }>
    > = {
      a: [
        { credentialId: 'a1', displayMask: '****a1', createdAt: 1, updatedAt: 1 },
        { credentialId: 'a2', displayMask: '****a2', createdAt: 2, updatedAt: 2 },
      ],
      b: [
        { credentialId: 'b2', displayMask: '****b2', createdAt: 3, updatedAt: 3 },
      ],
      c: [],
    };
    const listProfileProviderSnapshots = vi.fn().mockImplementation(
      async (profileId: string) => [
        {
          providerId: 'openai',
          lastUsedCredentialId: lastUsedByProfile[profileId] ?? null,
          credentialSummaries: keysByProfile[profileId] ?? [],
        },
      ]
    );
    const setLastUsedCredentialId = vi
      .fn()
      .mockImplementation(async (_providerId: string, keyId: string, profileId: string) => {
        lastUsedByProfile[profileId] = keyId;
      });
    const api = {
      listProfileProviderSnapshots,
      setLastUsedCredentialId,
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
    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    expect((latest as UseByokKeysSummaryOutput).selectedKeyIdByAiProvider.openai)
      .toBe('a1');
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('a1');

    await act(async () => {
      (latest as UseByokKeysSummaryOutput).setSelectedKeyId('openai', 'a2', 'ai');
      await flushMicrotasks();
    });

    await act(async () => {
      root.render(<HookHost profileId="b" />);
      await flushMicrotasks();
    });
    expect((latest as UseByokKeysSummaryOutput).selectedKeyIdByAiProvider.openai)
      .toBe('b2');
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('b2');

    await act(async () => {
      root.render(<HookHost profileId="c" />);
      await flushMicrotasks();
    });
    expect((latest as UseByokKeysSummaryOutput).summaries.openai).toEqual([]);
    expect((latest as UseByokKeysSummaryOutput).selectedKeyIdByAiProvider.openai)
      .toBe('');
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('');

    await act(async () => {
      root.render(<HookHost profileId="a" />);
      await flushMicrotasks();
    });
    expect((latest as UseByokKeysSummaryOutput).selectedKeyIdByAiProvider.openai)
      .toBe('a2');
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('a1');

    act(() => {
      root.unmount();
    });
  });

  it('exposes non-AI provider labels from the canonical secure-store summaries', async () => {
    const tencentSummary = {
      credentialId: 'tencent-account-a',
      label: 'Tencent production key',
      displayMask: '****1234',
      createdAt: 1,
      updatedAt: 2,
    };
    const api = {
      listProfileProviderSnapshots: vi.fn().mockResolvedValue([
        {
          providerId: 'tencent-asr',
          lastUsedCredentialId: 'tencent-account-a',
          credentialSummaries: [tencentSummary],
        },
      ]),
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn(),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokKeysSummaryOutput | null = null;

    const HookHost = () => {
      const result = useByokKeysSummary({ activeProfileId: 'default' });
      useEffect(() => {
        latest = result;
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

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    expect(Reflect.get((latest as UseByokKeysSummaryOutput).summaries, 'tencent-asr'))
      .toEqual([tencentSummary]);

    act(() => {
      root.unmount();
    });
  });

  it('keeps per-profile embedding key selection independent after switching profiles', async () => {
    const lastUsedByProfile: Record<string, string | null> = {
      a: 'a1',
      b: 'b1',
    };
    const keysByProfile: Record<
      string,
      Array<{ credentialId: string; displayMask: string; createdAt: number; updatedAt: number }>
    > = {
      a: [
        { credentialId: 'a1', displayMask: '****a1', createdAt: 1, updatedAt: 1 },
        { credentialId: 'a2', displayMask: '****a2', createdAt: 2, updatedAt: 2 },
      ],
      b: [
        { credentialId: 'b1', displayMask: '****b1', createdAt: 3, updatedAt: 3 },
      ],
    };
    const api = {
      listProfileProviderSnapshots: vi.fn().mockImplementation(
        async (profileId: string) => [
          {
            providerId: 'openai',
            lastUsedCredentialId: lastUsedByProfile[profileId] ?? null,
            credentialSummaries: keysByProfile[profileId] ?? [],
          },
        ]
      ),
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
    if (!latest) {
      throw new Error('hook result is unavailable');
    }

    await act(async () => {
      (latest as UseByokKeysSummaryOutput).setSelectedKeyId(
        'openai',
        'a2',
        'embedding'
      );
      await flushMicrotasks();
    });
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('a2');

    await act(async () => {
      root.render(<HookHost profileId="b" />);
      await flushMicrotasks();
    });
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('b1');

    await act(async () => {
      root.render(<HookHost profileId="a" />);
      await flushMicrotasks();
    });
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('a2');

    act(() => {
      root.unmount();
    });
  });

  it('notifies the catalog owner for the exact credential selected for embedding', async () => {
    const onCredentialSelected = vi.fn();
    const api = {
      listProfileProviderSnapshots: vi.fn().mockResolvedValue([
        {
          providerId: 'aliyun',
          lastUsedCredentialId: 'aliyun-key-a',
          credentialSummaries: [
            {
              credentialId: 'aliyun-key-a',
              displayMask: '****a',
              createdAt: 1,
              updatedAt: 1,
            },
            {
              credentialId: 'aliyun-key-b',
              displayMask: '****b',
              createdAt: 2,
              updatedAt: 2,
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

    const HookHost = () => {
      const result = useByokKeysSummary({
        activeProfileId: 'profile-embedding',
        onCredentialSelected,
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
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(onCredentialSelected).toHaveBeenCalledWith(
      'aliyun',
      'aliyun-key-a',
      'profile-embedding',
      'embedding'
    );

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    await act(async () => {
      (latest as UseByokKeysSummaryOutput).setSelectedKeyId(
        'aliyun',
        'aliyun-key-b',
        'embedding'
      );
      await flushMicrotasks();
    });

    expect(onCredentialSelected).toHaveBeenLastCalledWith(
      'aliyun',
      'aliyun-key-b',
      'profile-embedding',
      'embedding'
    );

    act(() => {
      root.unmount();
    });
  });
});
