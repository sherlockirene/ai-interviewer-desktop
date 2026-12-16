// @vitest-environment jsdom
// Unit tests for useByokKeysSummary - domain isolation (AI/Embedding).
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

describe('useByokKeysSummary - domain isolation', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps ai and embedding key selection independent', async () => {
    const readDefaultCredentialValue = vi
      .fn()
      .mockResolvedValue({ value: 'sk-beta' });
    const api = {
      listProfileProviderSnapshots: vi.fn().mockResolvedValue([
        {
          providerId: 'openai',
          lastUsedCredentialId: 'alpha',
          credentialSummaries: [
            {
              credentialId: 'alpha',
              displayMask: '****lpha',
              createdAt: 1,
              updatedAt: 1,
            },
            {
              credentialId: 'beta',
              displayMask: '****beta',
              createdAt: 2,
              updatedAt: 2,
            },
          ],
        },
      ]),
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue,
      removeCredential: vi.fn(),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokKeysSummaryOutput | null = null;

    const HookHost = () => {
      const result = useByokKeysSummary({
        activeProfileId: 'default',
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

    if (!latest) {
      throw new Error('hook result is unavailable');
    }
    const current = latest as UseByokKeysSummaryOutput;
    await act(async () => {
      current.setSelectedKeyId('openai', 'beta', 'ai');
      await flushMicrotasks();
    });
    await act(async () => {
      await current.copySelectedKey('openai', 'embedding');
    });

    expect((latest as UseByokKeysSummaryOutput).selectedKeyIdByAiProvider.openai)
      .toBe('beta');
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('alpha');
    expect(readDefaultCredentialValue).toHaveBeenCalledWith(
      'openai',
      'alpha',
      'default'
    );

    act(() => {
      root.unmount();
    });
  });

  it('keeps a non-AI STT provider in the STT domain after snapshot refresh', async () => {
    const onByokProvidersByDomainChange = vi.fn();
    const api = {
      // 中文：凭据快照中的 Tencent Provider 属于 STT 域，不属于 AI 密钥摘要。
      listProfileProviderSnapshots: vi.fn().mockResolvedValue([
        {
          providerId: 'tencent-asr',
          lastUsedCredentialId: 'default',
          credentialSummaries: [
            {
              credentialId: 'default',
              displayMask: '****cret',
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

    const HookHost = () => {
      useByokKeysSummary({
        activeProfileId: 'default',
        onByokProvidersByDomainChange,
      });
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });

    expect(onByokProvidersByDomainChange).toHaveBeenCalledWith(
      expect.objectContaining({ stt: ['tencent-asr'] }),
      expect.objectContaining({
        ai: expect.any(Object),
        embedding: expect.any(Object),
      })
    );

    act(() => {
      root.unmount();
    });
  });

  it('keeps embedding key selection after ai key switch and snapshot refresh', async () => {
    const lastUsedByProfile: Record<string, string | null> = {
      default: 'alpha',
    };
    const keys = [
      {
      credentialId: 'alpha',
        displayMask: '****lpha',
        createdAt: 1,
        updatedAt: 1,
      },
      {
      credentialId: 'beta',
        displayMask: '****beta',
        createdAt: 2,
        updatedAt: 2,
      },
    ];
    const api = {
      listProfileProviderSnapshots: vi.fn().mockImplementation(async () => [
        {
          providerId: 'openai',
          lastUsedCredentialId: lastUsedByProfile.default,
          credentialSummaries: keys,
        },
      ]),
      setLastUsedCredentialId: vi
        .fn()
        .mockImplementation(async (_providerId: string, keyId: string) => {
          lastUsedByProfile.default = keyId;
        }),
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
    if (!latest) {
      throw new Error('hook result is unavailable');
    }

    await act(async () => {
      (latest as UseByokKeysSummaryOutput).setSelectedKeyId(
        'openai',
        'beta',
        'ai'
      );
      await flushMicrotasks();
    });
    await act(async () => {
      root.render(<HookHost refreshNonce={1} />);
      await flushMicrotasks();
    });

    expect((latest as UseByokKeysSummaryOutput).selectedKeyIdByAiProvider.openai)
      .toBe('beta');
    expect(
      (latest as UseByokKeysSummaryOutput).selectedKeyIdByEmbeddingProvider.openai
    ).toBe('alpha');

    act(() => {
      root.unmount();
    });
  });
});
