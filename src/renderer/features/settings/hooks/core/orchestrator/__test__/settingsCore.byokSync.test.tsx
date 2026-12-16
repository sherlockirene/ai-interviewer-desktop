// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiProviderId } from 'shared/ai/types';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createSettingsActions } from 'renderer/store/settings/settingsStore.actions';
import {
  DEFAULT_SETTINGS,
  type SettingsSnapshot,
} from 'renderer/store/settings/settingsStoreDefaults';

import { useSettingCoreByokSync } from '../settingsCore.byokSync';

type IsRequiredProperty<T, K extends keyof T> = {} extends Pick<T, K>
  ? false
  : true;
type AssertTrue<T extends true> = T;

/** 中文：BYOK 同步必须具备正式路由提交动作，不能静默跳过 Binding 更新。 */
export type ByokSyncRouteCommitIsRequired = AssertTrue<
  IsRequiredProperty<
    Parameters<typeof useSettingCoreByokSync>[0],
    'setCapabilityRoute'
  >
>;

const mockUseByokProfileSwitcher = vi.hoisted(() => vi.fn());
const mockUseByokKeysSummary = vi.hoisted(() => vi.fn());
const mockUseSettingsStoreGetState = vi.hoisted(() => vi.fn());

vi.mock('../../../useByokProfileSwitcher', () => ({
  useByokProfileSwitcher: (...args: unknown[]) =>
    mockUseByokProfileSwitcher(...args),
}));

vi.mock('../../../useByokKeysSummary', () => ({
  useByokKeysSummary: (...args: unknown[]) => mockUseByokKeysSummary(...args),
}));

vi.mock('renderer/store/settings/useSettingsStore', () => ({
  useSettingsStore: {
    // 中文：保留真实设置快照的必备字段，单例测试仅覆盖需要变化的字段。
    getState: () => ({ ...DEFAULT_SETTINGS, ...mockUseSettingsStoreGetState() }),
  },
}));

describe('useSettingCoreByokSync source isolation', () => {
  const mountedRoots: ReturnType<typeof createRoot>[] = [];

  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('does not inherit server source from previous profile when switching', () => {
    let latestOnByokProvidersChange:
      | ((
          providers: AiProviderId[],
          selectedKeyIds: Record<AiProviderId, string>
        ) => void)
      | null = null;
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockImplementation(
      (input: {
        onByokProvidersChange?: (
          providers: AiProviderId[],
          selectedKeyIds: Record<AiProviderId, string>
        ) => void;
      }) => {
        latestOnByokProvidersChange = input.onByokProvidersChange ?? null;
        return {
          summaries: {
            openai: [],
            claude: [],
            ollama: [{ credentialId: 'b1' }],
          },
          selectedKeyIdByAiProvider: { openai: '', claude: '', ollama: 'b1' },
          selectedKeyIdByEmbeddingProvider: {
            openai: '',
            claude: '',
            aliyun: '',
            ollama: 'b1',
          },
          setSelectedKeyId: vi.fn(),
          copySelectedKey: vi.fn(),
          deleteSelectedKey: vi.fn(),
        };
      }
    );

    const setAiProviderSource = vi.fn();
    const setDomainProviderSource = vi.fn();
    mockUseSettingsStoreGetState.mockReturnValue({
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      providerSourceByDomain: {
        ai: {
          openai: 'byok',
          claude: 'byok',
          aliyun: 'byok',
          ollama: 'server',
        },
        embedding: {
          openai: 'byok',
          ollama: 'byok',
          aliyun: 'byok',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      setAiAvailableProviders: vi.fn(),
      setAiProviderSource,
      setAiProvider: vi.fn(),
      setDomainProviderSource,
      setEmbeddingProviderSource: vi.fn(),
    });

    const baseInput = {
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: null,
      aiProviderSourceByDomain: {
        openai: 'byok' as const,
        claude: 'byok' as const,
        aliyun: 'byok' as const,
        ollama: 'server' as const,
      },
      embeddingProviderSourceByDomain: {
        openai: 'byok' as const,
        ollama: 'byok' as const,
      },
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingProvider: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {
          openai: { byok: false, server: false },
          claude: { byok: false, server: false },
          aliyun: { byok: false, server: false },
          ollama: { byok: true, server: true },
        },
        onAvailableProviderRemove: vi.fn(),
      },
    };

    const HookHost = (props: { profileId: string }) => {
      useSettingCoreByokSync({
        ...baseInput,
        persistedActiveProfileId: props.profileId,
      });
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost profileId="a" />);
    });
    act(() => {
      root.render(<HookHost profileId="b" />);
    });
    if (!latestOnByokProvidersChange) {
      throw new Error('missing onByokProvidersChange callback');
    }
    const onByokProvidersChange = latestOnByokProvidersChange as (
      providers: AiProviderId[],
      selectedKeyIds: Record<AiProviderId, string>
    ) => void;
    onByokProvidersChange(['ollama'], { ollama: 'b1' } as Record<AiProviderId, string>);

    expect(setDomainProviderSource).toHaveBeenCalledWith(
      'ai',
      'ollama',
      'byok'
    );
    expect(setAiProviderSource).not.toHaveBeenCalled();
  });

  it('does not force ai source from stale hook input snapshot', () => {
    let latestOnByokProvidersChange:
      | ((
          providers: AiProviderId[],
          selectedKeyIds: Record<AiProviderId, string>
        ) => void)
      | null = null;
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockImplementation(
      (input: {
        onByokProvidersChange?: (
          providers: AiProviderId[],
          selectedKeyIds: Record<AiProviderId, string>
        ) => void;
      }) => {
        latestOnByokProvidersChange = input.onByokProvidersChange ?? null;
        return {
          summaries: {
            openai: [],
            deepseek: [],
            claude: [],
            ollama: [],
            aliyun: [{ credentialId: 'ali-1' }],
          },
          selectedKeyIdByAiProvider: {
          openai: '',
          deepseek: '',
          claude: '',
            ollama: '',
            aliyun: 'ali-1',
          },
          selectedKeyIdByEmbeddingProvider: {
            openai: '',
            claude: '',
            aliyun: '',
            ollama: '',
          },
          setSelectedKeyId: vi.fn(),
          copySelectedKey: vi.fn(),
          deleteSelectedKey: vi.fn(),
        };
      }
    );

    const setAiProviderSource = vi.fn();
    const setDomainProviderSource = vi.fn();
    mockUseSettingsStoreGetState.mockReturnValue({
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      providerSourceByDomain: {
        ai: {
          openai: 'byok',
          deepseek: 'byok',
          claude: 'byok',
          ollama: 'byok',
          volcengine: 'byok',
          aliyun: 'byok',
          'aliyun-mock': 'server',
        },
        embedding: {
          openai: 'byok',
          ollama: 'byok',
          aliyun: 'byok',
        },
      },
      availableProvidersByDomain: {
        ai: ['aliyun'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: ['aliyun'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      setAiAvailableProviders: vi.fn(),
      setAiProviderSource,
      setAiProvider: vi.fn(),
      setDomainProviderSource,
      setEmbeddingProviderSource: vi.fn(),
    });

    const baseInput = {
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: ['aliyun'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: ['aliyun'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: null,
      aiProviderSourceByDomain: {
        openai: 'byok' as const,
        deepseek: 'byok' as const,
        claude: 'byok' as const,
        ollama: 'byok' as const,
        volcengine: 'byok' as const,
        aliyun: 'server' as const,
        'aliyun-mock': 'server' as const,
      },
      embeddingProviderSourceByDomain: {
        openai: 'byok' as const,
        ollama: 'byok' as const,
      },
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingProvider: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {
          openai: { byok: false, server: false },
          claude: { byok: false, server: false },
          ollama: { byok: false, server: false },
          aliyun: { byok: true, server: true },
        },
        onAvailableProviderRemove: vi.fn(),
      },
    };

    const HookHost = (props: { profileId: string }) => {
      useSettingCoreByokSync({
        ...baseInput,
        persistedActiveProfileId: props.profileId,
      });
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost profileId="a" />);
    });
    act(() => {
      root.render(<HookHost profileId="b" />);
    });
    baseInput.aiProviderSourceByDomain = {
      ...baseInput.aiProviderSourceByDomain,
    };
    act(() => {
      root.render(<HookHost profileId="b" />);
    });
    if (!latestOnByokProvidersChange) {
      throw new Error('missing onByokProvidersChange callback');
    }
    const onByokProvidersChange = latestOnByokProvidersChange as (
      providers: AiProviderId[],
      selectedKeyIds: Record<AiProviderId, string>
    ) => void;
    onByokProvidersChange(['aliyun'], { aliyun: 'ali-1' } as Record<AiProviderId, string>);

    expect(setDomainProviderSource).not.toHaveBeenCalled();
    expect(setAiProviderSource).not.toHaveBeenCalled();
  });

  it('设置页凭据选择显示必须与 AI 和 Embedding 正式 Binding 一致', () => {
    mockUseByokProfileSwitcher.mockReturnValue({
      activeProfileId: 'default',
      profiles: ['default'],
      errorMessage: null,
      switchProfile: vi.fn(),
      createProfile: vi.fn(),
      renameProfile: vi.fn(),
      deleteProfile: vi.fn(),
    });
    mockUseByokKeysSummary.mockReturnValue({
      summaries: {
        openai: [{ credentialId: 'ai-binding-key' }],
        ollama: [{ credentialId: 'embedding-binding-key' }],
      },
      /** 中文：模拟旧共享 last-used 指针与两个正式 Binding 均不一致。 */
      selectedKeyIdByAiProvider: { openai: 'stale-ai-key' },
      selectedKeyIdByEmbeddingProvider: { ollama: 'stale-embedding-key' },
      setSelectedKeyId: vi.fn(),
      copySelectedKey: vi.fn(),
      deleteSelectedKey: vi.fn(),
    });

    const aiBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'ai-binding-key',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    const embeddingBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'embedding-binding-key',
      modelId: 'embeddinggemma:latest',
      validation: 'valid',
    });
    mockUseSettingsStoreGetState.mockReturnValue({
      byokActiveProfileId: 'default',
      providerSourceByDomain: {
        ai: { openai: 'byok' },
        embedding: { ollama: 'byok' },
      },
      capabilitySelectionByDomain: {
        ai: { domain: 'ai', bindingId: aiBinding.bindingId },
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBinding.bindingId,
        },
      },
      capabilityBindingsById: {
        [aiBinding.bindingId]: aiBinding,
        [embeddingBinding.bindingId]: embeddingBinding,
      },
      setDomainProviderSource: vi.fn(),
      setCapabilityRoute: vi.fn(),
    });

    const input = {
      persistedActiveProfileId: 'default',
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: ['openai'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: 'ollama',
      aiProviderSourceByDomain: { openai: 'byok' },
      embeddingProviderSourceByDomain: { ollama: 'byok' },
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {
          openai: { byok: true, server: false },
        },
        onAvailableProviderRemove: vi.fn(),
      },
    } satisfies Parameters<typeof useSettingCoreByokSync>[0];

    const resultRef: { current?: ReturnType<typeof useSettingCoreByokSync> } = {};
    const HookHost = () => {
      resultRef.current = useSettingCoreByokSync(input);
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost />);
    });

    expect(
      resultRef.current?.byokKeysSummary.selectedKeyIdByAiProvider.openai
    ).toBe('ai-binding-key');
    expect(
      resultRef.current?.byokKeysSummary.selectedKeyIdByEmbeddingProvider.ollama
    ).toBe('embedding-binding-key');
  });

  it('移除 Provider 的 BYOK 凭据后清理 AI/Embedding 引用并保留 Server Binding', async () => {
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    const credentialSummary = {
      credentialId: 'shared-openai-key',
      displayMask: '****key',
      createdAt: 1,
      updatedAt: 1,
    };
    mockUseByokKeysSummary.mockReturnValue({
      summaries: { openai: [credentialSummary] },
      selectedKeyIdByAiProvider: { openai: 'shared-openai-key' },
      selectedKeyIdByEmbeddingProvider: { openai: 'shared-openai-key' },
      setSelectedKeyId: vi.fn(),
      copySelectedKey: vi.fn(),
      deleteSelectedKey: vi.fn(),
    });

    const aiByokBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'shared-openai-key',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    const embeddingByokBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'shared-openai-key',
      modelId: 'text-embedding-3-small',
      validation: 'valid',
    });
    const aiServerBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'default',
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['openai'],
        embedding: ['openai'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['openai'],
        embedding: ['openai'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { openai: 'byok' },
        embedding: { openai: 'byok' },
      },
      capabilityBindingsById: {
        [aiByokBinding.bindingId]: aiByokBinding,
        [embeddingByokBinding.bindingId]: embeddingByokBinding,
        [aiServerBinding.bindingId]: aiServerBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: aiByokBinding.bindingId,
          modelId: 'gpt-4o',
        },
        embedding: {
          domain: 'embedding',
          bindingId: embeddingByokBinding.bindingId,
          modelId: 'text-embedding-3-small',
        },
      },
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });
    mockUseSettingsStoreGetState.mockImplementation(() => ({
      ...state,
      ...actions,
    }));

    const listCredentialSummaries = vi.fn().mockResolvedValue([
      { credentialId: 'shared-openai-key' },
    ]);
    const removeCredential = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', {
      confirm: vi.fn().mockReturnValue(true),
      App: { byokSecrets: { listCredentialSummaries, removeCredential } },
    });
    const onAvailableProviderRemove = vi.fn();
    const onByokKeysRefresh = vi.fn();
    const input = {
      persistedActiveProfileId: 'default',
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh,
      availableProvidersByDomain: {
        ai: ['openai'],
        embedding: ['openai'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: ['openai'],
        embedding: ['openai'],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: 'openai' as const,
      aiProviderSourceByDomain: { openai: 'byok' as const },
      embeddingProviderSourceByDomain: { openai: 'byok' as const },
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: actions.setCapabilityRoute,
      providerValidation: {
        aiProviderSourceCapabilities: {
          openai: { byok: true, server: true },
        },
        onAvailableProviderRemove,
      },
    } satisfies Parameters<typeof useSettingCoreByokSync>[0];

    const resultRef: { current?: ReturnType<typeof useSettingCoreByokSync> } = {};
    const HookHost = () => {
      resultRef.current = useSettingCoreByokSync(input);
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
    });
    await act(async () => {
      await resultRef.current?.handleAvailableProviderRemove('openai');
    });

    expect(listCredentialSummaries).toHaveBeenCalledWith('openai', 'default');
    expect(removeCredential).toHaveBeenCalledWith(
      'openai',
      'shared-openai-key',
      'default'
    );
    expect(state.capabilityBindingsById[aiByokBinding.bindingId]).toBeUndefined();
    expect(
      state.capabilityBindingsById[embeddingByokBinding.bindingId]
    ).toBeUndefined();
    expect(state.capabilityBindingsById[aiServerBinding.bindingId]).toEqual(
      aiServerBinding
    );
    expect(state.capabilitySelectionByDomain.ai).toBeUndefined();
    expect(state.capabilitySelectionByDomain.embedding).toBeUndefined();
    expect(onAvailableProviderRemove).toHaveBeenCalledWith('openai');
    expect(onByokKeysRefresh).toHaveBeenCalledOnce();
  });

  it('clears current embedding selection when current byok embedding provider is removed', () => {
    let latestOnByokProvidersByDomainChange:
      | ((providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void)
      | null = null;
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockImplementation(
      (input: {
        onByokProvidersByDomainChange?: (providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void;
      }) => {
        latestOnByokProvidersByDomainChange =
          input.onByokProvidersByDomainChange ?? null;
        return {
          summaries: {},
          selectedKeyIdByAiProvider: {},
          selectedKeyIdByEmbeddingProvider: {},
          setSelectedKeyId: vi.fn(),
          copySelectedKey: vi.fn(),
          deleteSelectedKey: vi.fn(),
        };
      }
    );

    const setEmbeddingProvider = vi.fn();
    const setEmbeddingModel = vi.fn();
    const setDomainProviderSource = vi.fn();
    mockUseSettingsStoreGetState.mockReturnValue({
      selectedModelByDomain: {
        embedding: {
          aliyun: 'text-embedding-v3',
          ollama: '',
          openai: '',
        },
      },
      setDomainProviderSource,
      setEmbeddingProviderSource: vi.fn(),
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      providerSourceByDomain: {
        ai: {},
        embedding: {
          openai: 'byok',
          ollama: 'byok',
          aliyun: 'server',
        },
      },
      availableProvidersByDomain: {
        ai: [],
        embedding: ['ollama', 'aliyun'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: ['aliyun'],
        stt: [],
        tts: [],
        ocr: [],
      },
      setAiAvailableProviders: vi.fn(),
      setAiProviderSource: vi.fn(),
      setAiProvider: vi.fn(),
    });

    const baseInput = {
      persistedActiveProfileId: 'default',
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: [],
        embedding: ['ollama', 'aliyun'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: ['aliyun'],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: 'ollama' as const,
      aiProviderSourceByDomain: {},
      embeddingProviderSourceByDomain: {
        ollama: 'byok' as const,
        aliyun: 'server' as const,
      },
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingProvider,
      setEmbeddingModel,
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {},
        onAvailableProviderRemove: vi.fn(),
      },
    };

    const HookHost = () => {
      useSettingCoreByokSync(baseInput);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost />);
    });
    if (!latestOnByokProvidersByDomainChange) {
      throw new Error('missing onByokProvidersByDomainChange callback');
    }
    const onByokProvidersByDomainChange =
      latestOnByokProvidersByDomainChange as (providers: {
        ai: string[];
        embedding: string[];
        stt: string[];
        tts: string[];
        ocr: string[];
      }) => void;
    onByokProvidersByDomainChange({
      ai: [],
      embedding: [],
      stt: [],
      tts: [],
      ocr: [],
    });

    expect(setEmbeddingProvider).not.toHaveBeenCalled();
    expect(setDomainProviderSource).not.toHaveBeenCalledWith(
      'embedding',
      'aliyun',
      'server'
    );
    expect(setEmbeddingModel).not.toHaveBeenCalled();
  });

  it('does not force embedding source from stale hook input snapshot', () => {
    let latestOnByokProvidersByDomainChange:
      | ((providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void)
      | null = null;
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockImplementation(
      (input: {
        onByokProvidersByDomainChange?: (providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void;
      }) => {
        latestOnByokProvidersByDomainChange =
          input.onByokProvidersByDomainChange ?? null;
        return {
          summaries: {},
          selectedKeyIdByAiProvider: {},
          selectedKeyIdByEmbeddingProvider: {},
          setSelectedKeyId: vi.fn(),
          copySelectedKey: vi.fn(),
          deleteSelectedKey: vi.fn(),
        };
      }
    );

    const setDomainProviderSource = vi.fn();
    const setEmbeddingProviderSource = vi.fn();
    mockUseSettingsStoreGetState.mockReturnValue({
      selectedModelByDomain: {
        embedding: {
          ollama: 'embeddinggemma',
        },
      },
      setDomainProviderSource,
      setEmbeddingProviderSource,
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      providerSourceByDomain: {
        ai: {},
        embedding: {
          openai: 'byok',
          ollama: 'server',
          aliyun: 'byok',
          'aliyun-mock': 'byok',
        },
      },
      availableProvidersByDomain: {
        ai: [],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      setAiAvailableProviders: vi.fn(),
      setAiProviderSource: vi.fn(),
      setAiProvider: vi.fn(),
    });

    const baseInput = {
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: [],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: 'ollama' as const,
      aiProviderSourceByDomain: {},
      embeddingProviderSourceByDomain: {
        ollama: 'server' as 'byok' | 'server',
        aliyun: 'byok' as const,
      },
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingProvider: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {},
        onAvailableProviderRemove: vi.fn(),
      },
    };

    const HookHost = (props: { profileId: string }) => {
      useSettingCoreByokSync({
        ...baseInput,
        persistedActiveProfileId: props.profileId,
      });
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost profileId="a" />);
    });
    act(() => {
      root.render(<HookHost profileId="b" />);
    });
    baseInput.embeddingProviderSourceByDomain = {
      ollama: 'byok' as const,
      aliyun: 'byok' as const,
    };
    act(() => {
      root.render(<HookHost profileId="b" />);
    });
    if (!latestOnByokProvidersByDomainChange) {
      throw new Error('missing onByokProvidersByDomainChange callback');
    }
    const onByokProvidersByDomainChange =
      latestOnByokProvidersByDomainChange as (providers: {
        ai: string[];
        embedding: string[];
        stt: string[];
        tts: string[];
        ocr: string[];
      }) => void;
    onByokProvidersByDomainChange({
      ai: [],
      embedding: ['ollama'],
      stt: [],
      tts: [],
      ocr: [],
    });

    expect(setDomainProviderSource).not.toHaveBeenCalled();
    expect(setEmbeddingProviderSource).not.toHaveBeenCalled();
  });

  it('uses latest settings server-managed embedding providers instead of stale hook input', () => {
    let latestOnByokProvidersByDomainChange:
      | ((providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void)
      | null = null;
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockImplementation(
      (input: {
        onByokProvidersByDomainChange?: (providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void;
      }) => {
        latestOnByokProvidersByDomainChange =
          input.onByokProvidersByDomainChange ?? null;
        return {
          summaries: {},
          selectedKeyIdByAiProvider: {},
          selectedKeyIdByEmbeddingProvider: {},
          setSelectedKeyId: vi.fn(),
          copySelectedKey: vi.fn(),
          deleteSelectedKey: vi.fn(),
        };
      }
    );

    const setDomainProviderSource = vi.fn();
    mockUseSettingsStoreGetState.mockReturnValue({
      selectedModelByDomain: {
        embedding: {
          ollama: 'embeddinggemma',
        },
      },
      providerSourceByDomain: {
        ai: {},
        embedding: {
          openai: 'byok',
          aliyun: 'byok',
          ollama: 'byok',
        },
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      availableProvidersByDomain: {
        ai: [],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      setDomainProviderSource,
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      setAiAvailableProviders: vi.fn(),
      setAiProviderSource: vi.fn(),
      setAiProvider: vi.fn(),
    });

    const baseInput = {
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: [],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      // stale snapshots from previous auth state
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: ['aliyun'],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: 'ollama' as const,
      aiProviderSourceByDomain: {},
      embeddingProviderSourceByDomain: {
        ollama: 'server' as 'byok' | 'server',
        aliyun: 'byok' as const,
        'aliyun-mock': 'server' as const,
      },
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingProvider: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {},
        onAvailableProviderRemove: vi.fn(),
      },
    };

    const HookHost = (props: { profileId: string }) => {
      useSettingCoreByokSync({
        ...baseInput,
        persistedActiveProfileId: props.profileId,
      });
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost profileId="a" />);
    });
    act(() => {
      root.render(<HookHost profileId="b" />);
    });
    baseInput.embeddingProviderSourceByDomain = {
      ...baseInput.embeddingProviderSourceByDomain,
    };
    // second render on the same profile allows hook effects to cache source map
    act(() => {
      root.render(<HookHost profileId="b" />);
    });

    if (!latestOnByokProvidersByDomainChange) {
      throw new Error('missing onByokProvidersByDomainChange callback');
    }
    const onByokProvidersByDomainChange =
      latestOnByokProvidersByDomainChange as (providers: {
        ai: string[];
        embedding: string[];
        stt: string[];
        tts: string[];
        ocr: string[];
      }) => void;
    onByokProvidersByDomainChange({
      ai: [],
      embedding: ['ollama'],
      stt: [],
      tts: [],
      ocr: [],
    });

    expect(baseInput.setDomainAvailableProviders).toHaveBeenCalledWith(
      'embedding',
      ['ollama']
    );
    expect(setDomainProviderSource).not.toHaveBeenCalledWith(
      'embedding',
      'ollama',
      'server'
    );
  });

  it('does not switch the selected AI route while BYOK summaries are empty', () => {
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockReturnValue({
      summaries: {
        'aliyun-mock': [],
      },
      selectedKeyIdByAiProvider: {
        'aliyun-mock': '',
      },
      selectedKeyIdByEmbeddingProvider: {},
      setSelectedKeyId: vi.fn(),
      copySelectedKey: vi.fn(),
      deleteSelectedKey: vi.fn(),
    });

    const setDomainProviderSource = vi.fn();
    mockUseSettingsStoreGetState.mockReturnValue({
      aiAvailableProviders: ['aliyun-mock'],
      aiServerManagedProviders: ['aliyun-mock'],
      providerSourceByDomain: {
        ai: {
          'aliyun-mock': 'byok',
        },
        embedding: {},
      },
      availableProvidersByDomain: {
        ai: ['aliyun-mock'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: ['aliyun-mock'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      setAiAvailableProviders: vi.fn(),
      setAiProviderSource: vi.fn(),
      setAiProvider: vi.fn(),
      setDomainProviderSource,
      setEmbeddingProviderSource: vi.fn(),
    });

    const baseInput = {
      persistedActiveProfileId: 'default',
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: ['aliyun-mock'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: ['aliyun-mock'],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: null,
      aiProviderSourceByDomain: {
        'aliyun-mock': 'byok' as const,
      },
      embeddingProviderSourceByDomain: {},
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingProvider: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {},
        onAvailableProviderRemove: vi.fn(),
      },
    };

    const HookHost = () => {
      useSettingCoreByokSync(baseInput);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost />);
    });

    // 中文：摘要为空可能只是设置页刚挂载、密钥档案尚未返回；读取状态不能改写正式路由。
    expect(setDomainProviderSource).not.toHaveBeenCalled();
  });

  it('does not rewrite the formal STT source when BYOK becomes available', () => {
    let latestOnByokProvidersByDomainChange:
      | ((providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void)
      | null = null;
    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: [input.persistedActiveProfileId],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockImplementation(
      (input: {
        onByokProvidersByDomainChange?: (providers: {
          ai: string[];
          embedding: string[];
          stt: string[];
          tts: string[];
          ocr: string[];
        }) => void;
      }) => {
        latestOnByokProvidersByDomainChange =
          input.onByokProvidersByDomainChange ?? null;
        return {
          summaries: {},
          selectedKeyIdByAiProvider: {},
          selectedKeyIdByEmbeddingProvider: {},
          setSelectedKeyId: vi.fn(),
          copySelectedKey: vi.fn(),
          deleteSelectedKey: vi.fn(),
        };
      }
    );

    const setDomainProviderSource = vi.fn();
    mockUseSettingsStoreGetState.mockReturnValue({
      providerSourceByDomain: {
        ai: {},
        embedding: {},
        stt: {
          /** 中文：旧的 Server 选择必须在 BYOK 凭据出现后收敛到 BYOK。 */
          'tencent-asr': 'server',
        },
      },
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: ['tencent-asr'],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      setDomainProviderSource,
      setDomainAvailableProviders: vi.fn(),
      setAiAvailableProviders: vi.fn(),
      setAiProviderSource: vi.fn(),
      setAiProvider: vi.fn(),
      setEmbeddingProviderSource: vi.fn(),
    });

    const baseInput = {
      persistedActiveProfileId: 'default',
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: ['tencent-asr'],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: null,
      aiProviderSourceByDomain: {},
      embeddingProviderSourceByDomain: {},
      setDomainAvailableProviders: vi.fn(),
      setEmbeddingProvider: vi.fn(),
      setEmbeddingModel: vi.fn(),
      setCapabilityRoute: vi.fn(),
      providerValidation: {
        aiProviderSourceCapabilities: {},
        onAvailableProviderRemove: vi.fn(),
      },
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);
    const HookHost = () => {
      useSettingCoreByokSync(baseInput);
      return null;
    };

    act(() => {
      root.render(<HookHost />);
    });
    if (!latestOnByokProvidersByDomainChange) {
      throw new Error('missing onByokProvidersByDomainChange callback');
    }
    const onByokProvidersByDomainChange =
      latestOnByokProvidersByDomainChange as (providers: {
        ai: string[];
        embedding: string[];
        stt: string[];
        tts: string[];
        ocr: string[];
      }) => void;
    onByokProvidersByDomainChange({
      ai: [],
      embedding: [],
      stt: ['tencent-asr'],
      tts: [],
      ocr: [],
    });

    expect(setDomainProviderSource).not.toHaveBeenCalledWith(
      'stt',
      'tencent-asr',
      'byok'
    );
  });

  it('profile switch keeps the formal AI provider and freezes new exact credentials', () => {
    let latestOnByokProvidersChange:
      | ((
          providers: AiProviderId[],
          selectedKeyIds: Record<AiProviderId, string>
        ) => void)
      | null = null;
    let latestOnByokProvidersByDomainChange:
      | ((
          providers: {
            ai: string[];
            embedding: string[];
            stt: string[];
            tts: string[];
            ocr: string[];
          },
          selectedKeyIds: {
            ai: Record<AiProviderId, string>;
            embedding: Record<AiProviderId, string>;
          }
        ) => void)
      | null = null;

    mockUseByokProfileSwitcher.mockImplementation(
      (input: { persistedActiveProfileId: string }) => ({
        activeProfileId: input.persistedActiveProfileId,
        profiles: ['account-a', 'account-b'],
        errorMessage: null,
        switchProfile: vi.fn(),
        createProfile: vi.fn(),
        renameProfile: vi.fn(),
        deleteProfile: vi.fn(),
      })
    );
    mockUseByokKeysSummary.mockImplementation(
      (input: {
        onByokProvidersChange?: (
          providers: AiProviderId[],
          selectedKeyIds: Record<AiProviderId, string>
        ) => void;
        onByokProvidersByDomainChange?: (
          providers: {
            ai: string[];
            embedding: string[];
            stt: string[];
            tts: string[];
            ocr: string[];
          },
          selectedKeyIds: {
            ai: Record<AiProviderId, string>;
            embedding: Record<AiProviderId, string>;
          }
        ) => void;
      }) => {
        latestOnByokProvidersChange = input.onByokProvidersChange ?? null;
        latestOnByokProvidersByDomainChange =
          input.onByokProvidersByDomainChange ?? null;
        return {
          summaries: {},
          selectedKeyIdByAiProvider: {},
          selectedKeyIdByEmbeddingProvider: {},
          setSelectedKeyId: vi.fn(),
          copySelectedKey: vi.fn(),
          deleteSelectedKey: vi.fn(),
        };
      }
    );

    const aiBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'account-a',
      credentialId: 'ai-key-a',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    const embeddingBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'account-a',
      credentialId: 'embedding-key-a',
      modelId: 'text-embedding-3-small',
      validation: 'valid',
    });
    let state: SettingsSnapshot = {
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'account-a',
      aiAvailableProviders: ['openai', 'ollama'],
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['openai', 'ollama'],
        embedding: ['openai', 'ollama'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: [],
        embedding: [],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: { openai: 'byok', ollama: 'byok' },
        embedding: { openai: 'byok', ollama: 'byok' },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: { openai: 'gpt-4o', ollama: 'gemma3:4b' },
        embedding: {
          openai: 'text-embedding-3-small',
          ollama: 'embeddinggemma',
        },
      },
      capabilityBindingsById: {
        [aiBinding.bindingId]: aiBinding,
        [embeddingBinding.bindingId]: embeddingBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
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
    };
    const actions = createSettingsActions(updater => {
      const next =
        typeof updater === 'function' ? updater(state as never) : updater;
      state = { ...state, ...next };
    });
    mockUseSettingsStoreGetState.mockImplementation(() => ({
      ...state,
      ...actions,
    }));

    const baseInput = {
      onPersistActiveProfileIdChange: vi.fn(),
      byokKeysRefreshNonce: 0,
      onByokKeysRefresh: vi.fn(),
      availableProvidersByDomain: {
        ai: ['openai', 'ollama'],
        embedding: ['openai', 'ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      embeddingProvider: 'ollama' as const,
      aiProviderSourceByDomain: {
        openai: 'byok' as const,
        ollama: 'byok' as const,
      },
      embeddingProviderSourceByDomain: {
        openai: 'byok' as const,
        ollama: 'byok' as const,
      },
      setDomainAvailableProviders: actions.setDomainAvailableProviders,
      setEmbeddingModel: actions.setEmbeddingModel,
      setCapabilityRoute: actions.setCapabilityRoute,
      providerValidation: {
        aiProviderSourceCapabilities: {
          openai: { byok: true, server: false },
          ollama: { byok: true, server: false },
        },
        onAvailableProviderRemove: vi.fn(),
      },
    } satisfies Omit<
      Parameters<typeof useSettingCoreByokSync>[0],
      'persistedActiveProfileId'
    >;
    const HookHost = (props: { profileId: string }) => {
      useSettingCoreByokSync({
        ...baseInput,
        persistedActiveProfileId: props.profileId,
      });
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    act(() => {
      root.render(<HookHost profileId="account-a" />);
    });
    act(() => {
      root.render(<HookHost profileId="account-b" />);
    });
    act(() => {
      root.render(<HookHost profileId="account-b" />);
    });

    if (!latestOnByokProvidersChange || !latestOnByokProvidersByDomainChange) {
      throw new Error('missing BYOK profile synchronization callbacks');
    }
    act(() => {
      latestOnByokProvidersChange?.(
        ['openai', 'ollama'],
        { openai: 'ai-key-b', ollama: 'ollama-key-b' } as Record<
          AiProviderId,
          string
        >
      );
      latestOnByokProvidersByDomainChange?.(
        {
          ai: ['openai', 'ollama'],
          embedding: ['openai', 'ollama'],
          stt: [],
          tts: [],
          ocr: [],
        },
        {
          ai: {
            openai: 'ai-key-b',
            ollama: 'ollama-key-b',
          } as Record<AiProviderId, string>,
          embedding: {
            openai: 'embedding-key-b',
            ollama: 'embedding-ollama-key-b',
          } as Record<AiProviderId, string>,
        }
      );
    });

    const updatedAiSelection = state.capabilitySelectionByDomain.ai;
    const updatedAiBinding = updatedAiSelection
      ? state.capabilityBindingsById[updatedAiSelection.bindingId]
      : undefined;
    expect(updatedAiBinding).toMatchObject({
      domain: 'ai',
      providerId: 'openai',
      source: 'byok',
      secretsProfileId: 'account-b',
      credentialId: 'ai-key-b',
      modelId: 'gpt-4o',
    });

    const updatedEmbeddingSelection =
      state.capabilitySelectionByDomain.embedding;
    const updatedEmbeddingBinding = updatedEmbeddingSelection
      ? state.capabilityBindingsById[updatedEmbeddingSelection.bindingId]
      : undefined;
    expect(updatedEmbeddingBinding).toMatchObject({
      domain: 'embedding',
      providerId: 'openai',
      source: 'byok',
      secretsProfileId: 'account-b',
      credentialId: 'embedding-key-b',
      modelId: 'text-embedding-3-small',
    });
  });
});
