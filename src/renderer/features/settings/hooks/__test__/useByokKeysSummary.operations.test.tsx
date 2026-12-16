// @vitest-environment jsdom
// Unit tests for useByokKeysSummary - key operations (copy, delete, select).
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  useByokKeysSummary,
  type UseByokKeysSummaryOutput,
} from '../useByokKeysSummary';

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('useByokKeysSummary - key operations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('copies selected credential through a one-time secret read and clipboard write', async () => {
    const readDefaultCredentialValue = vi
      .fn()
      .mockResolvedValue({ value: 'sk-test' });
    const api = {
      listProfileProviderSnapshots: vi.fn().mockResolvedValue([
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
      readDefaultCredentialValue,
      removeCredential: vi.fn(),
    };
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    vi.stubGlobal('navigator', { clipboard: { writeText } });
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
      await current.copySelectedKey('openai');
    });

    expect(readDefaultCredentialValue).toHaveBeenCalledWith(
      'openai',
      'default',
      'default'
    );
    expect(writeText).toHaveBeenCalledWith('sk-test');

    act(() => {
      root.unmount();
    });
  });

  it('falls back when deleting the last byok key', async () => {
    const listProfileProviderSnapshots = vi
      .fn()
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
      ])
      .mockResolvedValueOnce([]);
    const onByokKeysEmpty = vi.fn();
    const onByokProvidersChange = vi.fn();
    const onByokProvidersByDomainChange = vi.fn();
    const api = {
      listProfileProviderSnapshots,
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn().mockResolvedValue(undefined),
    };
    vi.stubGlobal('window', { App: { byokSecrets: api } });
    let latest: UseByokKeysSummaryOutput | null = null;

    const HookHost = () => {
      const result = useByokKeysSummary({
        activeProfileId: 'default',
        onByokKeysEmpty,
        onByokProvidersChange,
        onByokProvidersByDomainChange,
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
      await current.deleteSelectedKey('openai');
      await flushMicrotasks();
    });

    expect(api.removeCredential).toHaveBeenCalledWith(
      'openai',
      'default',
      'default'
    );
    expect(onByokKeysEmpty).toHaveBeenCalledWith('openai');
    expect(onByokProvidersChange).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ openai: '' })
    );
    expect(onByokProvidersByDomainChange).toHaveBeenCalledWith(
      {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      expect.objectContaining({
        ai: expect.objectContaining({ openai: '' }),
        embedding: expect.objectContaining({ openai: '' }),
      })
    );

    act(() => {
      root.unmount();
    });
  });

  it('删除被多个能力域引用的凭据后，清除所有对应的正式 Binding', async () => {
    const aiBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'shared-credential',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    const embeddingBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'shared-credential',
      modelId: 'text-embedding-3-small',
      validation: 'valid',
    });
    const previousSettings = useSettingsStore.getState();
    useSettingsStore.setState({
      capabilityBindingsById: {
        ...previousSettings.capabilityBindingsById,
        [aiBinding.bindingId]: aiBinding,
        [embeddingBinding.bindingId]: embeddingBinding,
      },
      capabilitySelectionByDomain: {
        ...previousSettings.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: aiBinding.bindingId,
          modelId: 'gpt-4o',
        },
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBinding.bindingId,
          modelId: 'text-embedding-3-small',
        },
      },
    });

    const credentialSummary = {
      credentialId: 'shared-credential',
      displayMask: '****tial',
      createdAt: 1,
      updatedAt: 1,
    };
    const api = {
      listProfileProviderSnapshots: vi
        .fn()
        .mockResolvedValueOnce([
          {
            providerId: 'openai',
            lastUsedCredentialId: 'shared-credential',
            credentialSummaries: [credentialSummary],
          },
        ])
        .mockResolvedValueOnce([]),
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi.fn().mockResolvedValue(undefined),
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
    try {
      await act(async () => {
        root.render(<HookHost />);
        await flushMicrotasks();
      });

      if (!latest) {
        throw new Error('hook result is unavailable');
      }
      await act(async () => {
        await (latest as UseByokKeysSummaryOutput).deleteSelectedKey(
          'openai',
          'ai'
        );
        await flushMicrotasks();
      });

      expect(api.removeCredential).toHaveBeenCalledWith(
        'openai',
        'shared-credential',
        'default'
      );
      const state = useSettingsStore.getState();
      expect(state.capabilitySelectionByDomain.ai).toBeUndefined();
      expect(state.capabilitySelectionByDomain.embedding).toBeUndefined();
      expect(state.capabilityBindingsById[aiBinding.bindingId]).toBeUndefined();
      expect(
        state.capabilityBindingsById[embeddingBinding.bindingId]
      ).toBeUndefined();
    } finally {
      act(() => root.unmount());
      useSettingsStore
        .getState()
        .removeCapabilityBindingsById([
          aiBinding.bindingId,
          embeddingBinding.bindingId,
        ]);
    }
  });

  it('凭据持久删除失败时保留仍然有效的 AI 与 Embedding 路由', async () => {
    const aiBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'shared-credential',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    const embeddingBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'shared-credential',
      modelId: 'text-embedding-3-small',
      validation: 'valid',
    });
    const previousSettings = useSettingsStore.getState();
    useSettingsStore.setState({
      capabilityBindingsById: {
        ...previousSettings.capabilityBindingsById,
        [aiBinding.bindingId]: aiBinding,
        [embeddingBinding.bindingId]: embeddingBinding,
      },
      capabilitySelectionByDomain: {
        ...previousSettings.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: aiBinding.bindingId,
          modelId: 'gpt-4o',
        },
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBinding.bindingId,
          modelId: 'text-embedding-3-small',
        },
      },
    });
    const api = {
      listProfileProviderSnapshots: vi.fn().mockResolvedValue([
        {
          providerId: 'openai',
          lastUsedCredentialId: 'shared-credential',
          credentialSummaries: [
            {
              credentialId: 'shared-credential',
              displayMask: '****tial',
              createdAt: 1,
              updatedAt: 1,
            },
          ],
        },
      ]),
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
      removeCredential: vi
        .fn()
        .mockRejectedValue(new Error('storage unavailable')),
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

    try {
      await act(async () => {
        root.render(<HookHost />);
        await flushMicrotasks();
      });
      if (!latest) {
        throw new Error('hook result is unavailable');
      }

      await act(async () => {
        await expect(
          (latest as UseByokKeysSummaryOutput).deleteSelectedKey(
            'openai',
            'ai'
          )
        ).rejects.toThrow('storage unavailable');
      });

      const state = useSettingsStore.getState();
      expect(state.capabilityBindingsById[aiBinding.bindingId]).toEqual(
        aiBinding
      );
      expect(
        state.capabilityBindingsById[embeddingBinding.bindingId]
      ).toEqual(embeddingBinding);
      expect(state.capabilitySelectionByDomain.ai?.bindingId).toBe(
        aiBinding.bindingId
      );
      expect(state.capabilitySelectionByDomain.embedding?.bindingId).toBe(
        embeddingBinding.bindingId
      );
    } finally {
      act(() => root.unmount());
      useSettingsStore
        .getState()
        .removeCapabilityBindingsById([
          aiBinding.bindingId,
          embeddingBinding.bindingId,
        ]);
    }
  });

  it('凭据删除接口不可用时显式失败，不静默当作删除成功', async () => {
    vi.stubGlobal('window', { App: {} });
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

    try {
      await act(async () => {
        root.render(<HookHost />);
        await flushMicrotasks();
      });
      if (!latest) {
        throw new Error('hook result is unavailable');
      }
      act(() => {
        (latest as UseByokKeysSummaryOutput).setSelectedKeyId(
          'openai',
          'credential-a'
        );
      });

      await expect(
        (latest as UseByokKeysSummaryOutput).deleteSelectedKey('openai')
      ).rejects.toThrow('byok_secrets_unavailable');
    } finally {
      act(() => root.unmount());
    }
  });

  it('persists selected credential id when user switches credentials', async () => {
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
      readDefaultCredentialValue: vi.fn(),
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
      current.setSelectedKeyId('openai', 'beta');
      await flushMicrotasks();
    });

    expect(api.setLastUsedCredentialId).toHaveBeenCalledWith(
      'openai',
      'beta',
      'default'
    );

    act(() => {
      root.unmount();
    });
  });

  it('does not reload profile snapshots when only key selection changes', async () => {
    const listProfileProviderSnapshots = vi.fn().mockResolvedValue([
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
    ]);
    const api = {
      listProfileProviderSnapshots,
      setLastUsedCredentialId: vi.fn().mockResolvedValue(undefined),
      readDefaultCredentialValue: vi.fn(),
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
    await act(async () => {
      (latest as UseByokKeysSummaryOutput).setSelectedKeyId(
        'openai',
        'beta',
        'embedding'
      );
      await flushMicrotasks();
    });

    expect(listProfileProviderSnapshots).toHaveBeenCalledTimes(1);

    act(() => {
      root.unmount();
    });
  });
});
