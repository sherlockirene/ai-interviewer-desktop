// @vitest-environment jsdom
import { act } from 'react';
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { AiProviderId } from 'shared/ai/types';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { PreloadSettingsValidationFacade } from
  'renderer/facade/domain/SettingsFacade';
import { useProviderValidation } from './useProviderValidation';
import { capabilityHealthRegistry } from 'renderer/application/domain/providers/capabilityHealthRegistry';
import { capabilityRuntimeHealthKey } from '../capabilityRuntimeHealthKey';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

const flushMicrotasks = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('useProviderValidation server model sync', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    Reflect.deleteProperty(window, 'App');
    vi.restoreAllMocks();
  });

  it('loads ollama models when only server capability is available', async () => {
    const listSpy = vi
      .spyOn(PreloadSettingsValidationFacade.prototype, 'listProviderModels')
      .mockResolvedValue({
        ok: true,
        models: ['llama3', 'qwen2.5'],
        modelCatalogsByDomain: { ai: ['llama3', 'qwen2.5'] },
      });
    const setOllamaAvailableModels = vi.fn();
    const aiAvailableProviders: AiProviderId[] = ['ollama'];
    const aiServerManagedProviders: AiProviderId[] = ['ollama'];
    const aiLastValidatedAt = {
      ollama: null,
    };
    const aiProviderSource: Partial<Record<AiProviderId, 'byok' | 'server'>> = {
      ollama: 'server',
    };

    const HookHost = () => {
      const [, setTick] = useState(0);
      useEffect(() => {
        setTick(1);
      }, []);
      useProviderValidation({
        aiAvailableProviders,
        aiServerManagedProviders,
        aiLastValidatedAt,
        providerRuntimeConfigs: {
          openai: { baseUrl: '', model: '' },
          ollama: {
            baseUrl: 'http://localhost:11434',
            model: 'llama3',
          },
        },
        providerServerBaseUrls: {
          ollama: 'http://server-ollama:11434',
        },
        aiProviderSourceByDomain: aiProviderSource,
        capabilityModelCatalogs: {},
        setProviderRuntimeConfigField: () => undefined,
        setCapabilityModelCatalog: setOllamaAvailableModels,
        setDomainProviderSource: () => undefined,
        setAiLastValidatedAt: () => undefined,
      });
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

    expect(listSpy).toHaveBeenCalledWith('ollama', {
      providerConfigs: {
        ollama: { baseUrl: 'http://server-ollama:11434' },
      },
    });
    expect(listSpy).toHaveBeenCalledTimes(1);
    expect(setOllamaAvailableModels).toHaveBeenNthCalledWith(
      1,
      'ai',
      'ollama',
      'server',
      ['llama3', 'qwen2.5'],
      undefined
    );
    expect(setOllamaAvailableModels).toHaveBeenCalledTimes(1);
  });

  it('syncs server-side allowed models when input catalog changes after mount', async () => {
    let currentModels: string[] | undefined;
    const aiAvailableProviders: AiProviderId[] = ['aliyun'];
    const aiServerManagedProviders: AiProviderId[] = ['aliyun'];
    const aiLastValidatedAt = { aliyun: null };
    const aiProviderSource: Partial<Record<AiProviderId, 'byok' | 'server'>> = {
      aliyun: 'server',
    };
    const providerRuntimeConfigs = {
      aliyun: {
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: 'qwen-plus',
      },
    };
    const providerServerBaseUrls = {
      aliyun: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    };
    let providerModelsState: {
      ai: { aliyun: { server: string[] } };
    } = {
      ai: { aliyun: { server: ['qwen-flash', 'qwen-plus', 'qwen-max'] } },
    };
    const HookHost = () => {
      const result = useProviderValidation({
        aiAvailableProviders,
        aiServerManagedProviders,
        aiLastValidatedAt,
        providerRuntimeConfigs,
        providerServerBaseUrls,
        aiProviderSourceByDomain: aiProviderSource,
        capabilityModelCatalogs: providerModelsState,
        setProviderRuntimeConfigField: () => undefined,
        setCapabilityModelCatalog: () => undefined,
        setDomainProviderSource: () => undefined,
        setAiLastValidatedAt: () => undefined,
      });
      useEffect(() => {
        currentModels =
          result.capabilityModelCatalogs.ai?.aliyun?.server;
      }, [result.capabilityModelCatalogs]);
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
    expect(currentModels).toEqual(['qwen-flash', 'qwen-plus', 'qwen-max']);

    providerModelsState = {
      ai: {
        aliyun: { server: ['qwen-flash', 'qwen-plus'] },
      },
    };
    await act(async () => {
      root.render(<HookHost />);
      await flushMicrotasks();
    });
    expect(currentModels).toEqual(['qwen-flash', 'qwen-plus']);
  });

  it('revalidates the active BYOK Provider with its frozen credential and no Store secret', async () => {
    const validateSpy = vi
      .spyOn(PreloadSettingsValidationFacade.prototype, 'validateProvider')
      .mockResolvedValue({ ok: true, models: ['gpt-4.1-mini'] });
    const byokSecrets = {
      getLastUsedCredentialId: vi.fn().mockResolvedValue('key-new'),
      revealCredentialField: vi
        .fn()
        .mockResolvedValue({ value: 'key-frozen-secret' }),
    };
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { byokSecrets },
    });
    useSettingsStore.setState(state => ({
      ...state,
      byokActiveProfileId: 'profile-current',
      aiAvailableProviders: ['openai'],
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: { domain: 'ai', bindingId: 'binding-openai' },
      },
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        'binding-openai': {
          bindingId: 'binding-openai',
          domain: 'ai',
          providerId: 'openai',
          serviceId: 'openai-chat',
          source: 'byok',
          secretsProfileId: 'profile-frozen',
          credentialId: 'key-frozen',
          modelId: 'gpt-4.1-mini',
          validation: 'valid',
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        openai: { baseUrl: 'https://api.openai.com/v1', model: '' },
      },
    }));

    const aiAvailableProviders: AiProviderId[] = ['openai'];
    let validatePromise: Promise<{ ok: boolean; errorCode?: string }> | null = null;
    const HookHost = () => {
      const validateStarted = useRef(false);
      const result = useProviderValidation({
        aiAvailableProviders,
        aiServerManagedProviders: [],
        aiLastValidatedAt: { openai: null },
        providerRuntimeConfigs: {
          openai: {
            baseUrl: 'https://api.openai.com/v1',
            model: 'gpt-4.1-mini',
          },
        },
        providerServerBaseUrls: {},
        aiProviderSourceByDomain: { openai: 'byok' },
        capabilityModelCatalogs: {},
        setProviderRuntimeConfigField: () => undefined,
        setCapabilityModelCatalog: () => undefined,
        setDomainProviderSource: () => undefined,
        setAiLastValidatedAt: () => undefined,
      });
      useEffect(() => {
        if (validateStarted.current) {
          return;
        }
        validateStarted.current = true;
        validatePromise = result.validateProvider('openai');
      }, [result.validateProvider]);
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
      await validatePromise;
    });

    expect(validateSpy).toHaveBeenCalledWith('openai', {
      providerConfigs: {
        openai: {
          apiKey: 'key-frozen-secret',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4.1-mini',
        },
      },
    });
    expect(byokSecrets.getLastUsedCredentialId).not.toHaveBeenCalled();
    expect(byokSecrets.revealCredentialField).toHaveBeenCalledWith(
      'openai',
      'key-frozen',
      'apiKey',
      'profile-frozen'
    );
    expect(useSettingsStore.getState()).not.toHaveProperty('openAiApiKey');
    expect(useSettingsStore.getState().providerConfigs.openai).not.toHaveProperty(
      'apiKey'
    );
  });

  it.each(['embedding', 'tts'] as const)('refreshes an empty %s catalog using only the explicitly selected credential', async domain => {
    const resolveAiRuntimeCredential = vi.fn().mockResolvedValue({
      apiKey: 'credential-b-secret',
      baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
    });
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { byokSecrets: { resolveAiRuntimeCredential } },
    });
    const listSpy = vi
      .spyOn(PreloadSettingsValidationFacade.prototype, 'listProviderModels')
      .mockResolvedValue({
        ok: true,
        models: ['qwen-plus', 'text-embedding-v4'],
        modelCatalogsByDomain: {
          ai: ['qwen-plus'],
          [domain]: [domain === 'tts' ? 'qwen3-tts-flash' : 'text-embedding-v4'],
        },
      });
    const setCapabilityModelCatalog = vi.fn();
    const aiAvailableProviders: AiProviderId[] = ['aliyun'];
    const aiServerManagedProviders: AiProviderId[] = [];
    const aiLastValidatedAt = { aliyun: null };
    const providerRuntimeConfigs = { aliyun: { baseUrl: '', model: '' } };
    const providerServerBaseUrls = {};
    const aiProviderSourceByDomain: Partial<
      Record<AiProviderId, 'byok' | 'server'>
    > = { aliyun: 'byok' };
    const emptyCatalogs = {};
    const noop = () => undefined;
    let refreshCatalog:
      | ((
          providerId: AiProviderId,
          credentialId: string,
          secretsProfileId: string,
          domain: 'ai' | 'embedding' | 'tts'
        ) => Promise<void>)
      | null = null;

    const HookHost = () => {
      const result = useProviderValidation({
        aiAvailableProviders,
        aiServerManagedProviders,
        aiLastValidatedAt,
        providerRuntimeConfigs,
        providerServerBaseUrls,
        aiProviderSourceByDomain,
        capabilityModelCatalogs: emptyCatalogs,
        setProviderRuntimeConfigField: noop,
        setCapabilityModelCatalog,
        setDomainProviderSource: noop,
        setAiLastValidatedAt: noop,
      });
      useEffect(() => {
        refreshCatalog = result.refreshByokModelCatalog;
      }, [result.refreshByokModelCatalog]);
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
    if (!refreshCatalog) {
      throw new Error('catalog refresh handler is unavailable');
    }
    await act(async () => {
      await refreshCatalog?.(
        'aliyun',
        'credential-b',
        'profile-embedding',
        domain
      );
    });

    expect(resolveAiRuntimeCredential).toHaveBeenCalledWith(
      'aliyun',
      'credential-b',
      'https://dashscope.aliyuncs.com/api/v1',
      'profile-embedding'
    );
    expect(listSpy).toHaveBeenCalledWith('aliyun', {
      providerConfigs: {
        aliyun: {
          apiKey: 'credential-b-secret',
          baseUrl: 'https://dashscope.aliyuncs.com/api/v1',
          model: '',
        },
      },
    });
    expect(setCapabilityModelCatalog).toHaveBeenCalledWith(
      domain,
      'aliyun',
      'byok',
      [domain === 'tts' ? 'qwen3-tts-flash' : 'text-embedding-v4'],
      {
        secretsProfileId: 'profile-embedding',
        credentialId: 'credential-b',
      }
    );
  });

  it('重新验证 Embedding 时只读取其正式 Binding 的凭据并检查 Embedding 目录', async () => {
    const resolveAiRuntimeCredential = vi.fn().mockResolvedValue({
      apiKey: 'embedding-credential-secret',
      baseUrl: 'https://workspace.dashscope.aliyuncs.com/api/v1',
    });
    const getLastUsedCredentialId = vi.fn();
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: {
        byokSecrets: { resolveAiRuntimeCredential, getLastUsedCredentialId },
      },
    });
    const listSpy = vi
      .spyOn(PreloadSettingsValidationFacade.prototype, 'listProviderModels')
      .mockResolvedValue({
        ok: true,
        models: ['qwen3.6-flash', 'text-embedding-v4'],
        modelCatalogsByDomain: {
          ai: ['qwen3.6-flash'],
          embedding: ['text-embedding-v4'],
        },
      });
    const setCapabilityModelCatalog = vi.fn();
    const aiAvailableProviders: AiProviderId[] = ['aliyun'];
    const aiServerManagedProviders: AiProviderId[] = [];
    const aiLastValidatedAt = { aliyun: null };
    const providerRuntimeConfigs = {
      aliyun: {
        baseUrl: 'https://legacy.dashscope.aliyuncs.com/api/v1',
        model: '',
      },
    };
    const providerServerBaseUrls = {};
    const aiProviderSourceByDomain = { aliyun: 'byok' as const };
    const capabilityModelCatalogs = {};
    /** 中文：同一阿里云 Provider 的 AI 与 Embedding Binding 使用不同冻结凭据。 */
    useSettingsStore.setState(state => ({
      ...state,
      byokActiveProfileId: 'profile-current',
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: 'binding-llm',
          modelId: 'qwen3.6-flash',
        },
        embedding: {
          domain: 'embedding',
          bindingId: 'binding-embedding',
          modelId: 'text-embedding-v4',
        },
      },
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        'binding-llm': {
          bindingId: 'binding-llm',
          domain: 'ai',
          providerId: 'aliyun',
          serviceId: 'dashscope-chat',
          source: 'byok',
          secretsProfileId: 'profile-llm',
          credentialId: 'llm-credential',
          modelId: 'qwen3.6-flash',
          validation: 'valid',
        },
        'binding-embedding': {
          bindingId: 'binding-embedding',
          domain: 'embedding',
          providerId: 'aliyun',
          serviceId: 'dashscope-embedding',
          source: 'byok',
          secretsProfileId: 'profile-embedding',
          credentialId: 'embedding-credential',
          modelId: 'text-embedding-v4',
          validation: 'valid',
        },
      },
    }));

    let revalidateModelProvider:
      | ((providerId: 'aliyun', target: import('shared/capabilities/capabilitySelection').CapabilityBinding) => Promise<{ status: string }>)
      | null = null;
    const HookHost = () => {
      const result = useProviderValidation({
        aiAvailableProviders,
        aiServerManagedProviders,
        aiLastValidatedAt,
        providerRuntimeConfigs,
        providerServerBaseUrls,
        aiProviderSourceByDomain,
        capabilityModelCatalogs,
        setProviderRuntimeConfigField: () => undefined,
        setCapabilityModelCatalog,
        setDomainProviderSource: () => undefined,
        setAiLastValidatedAt: () => undefined,
      });
      useEffect(() => {
        revalidateModelProvider = result.revalidateModelProvider;
      }, [result.revalidateModelProvider]);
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
    if (!revalidateModelProvider) {
      throw new Error('Embedding revalidation handler is unavailable');
    }
    await act(async () => {
      await expect(revalidateModelProvider?.('aliyun', useSettingsStore.getState().capabilityBindingsById['binding-embedding'])).resolves.toEqual({
        status: 'valid',
      });
    });
    expect(useSettingsStore.getState().capabilityBindingsById['binding-embedding']).toHaveProperty('lastVerifiedAt', expect.any(Number));
    const currentSettings = useSettingsStore.getState();
    const currentBinding = currentSettings.capabilityBindingsById['binding-embedding'];
    const currentHealthKey = capabilityRuntimeHealthKey(currentBinding, currentBinding.modelId, currentSettings.providerConfigs);
    expect(capabilityHealthRegistry.get(currentHealthKey, Date.now()).status).toBe('healthy');
    expect(useSettingsStore.getState().capabilityBindingsById['binding-llm']).not.toHaveProperty('lastVerifiedAt');

    expect(resolveAiRuntimeCredential).toHaveBeenCalledWith(
      'aliyun',
      'embedding-credential',
      'https://legacy.dashscope.aliyuncs.com/api/v1',
      'profile-embedding'
    );
    expect(getLastUsedCredentialId).not.toHaveBeenCalled();
    expect(listSpy).toHaveBeenCalledWith('aliyun', {
      modelDomain: 'embedding',
      providerConfigs: {
        aliyun: {
          apiKey: 'embedding-credential-secret',
          baseUrl: 'https://workspace.dashscope.aliyuncs.com/api/v1',
          model: '',
        },
      },
    });
    expect(setCapabilityModelCatalog).toHaveBeenCalledWith(
      'embedding',
      'aliyun',
      'byok',
      ['text-embedding-v4'],
      {
        secretsProfileId: 'profile-embedding',
        credentialId: 'embedding-credential',
      }
    );
    const settingsAfterRevalidation = useSettingsStore.getState();
    expect(
      settingsAfterRevalidation.capabilitySelectionByDomain.embedding?.bindingId
    ).toBe('binding-embedding');
    expect(
      Object.hasOwn(
        settingsAfterRevalidation.providerConfigs.aliyun ?? {},
        'apiKey'
      )
    ).toBe(false);

    listSpy.mockResolvedValueOnce({
      ok: true,
      models: ['text-embedding-v4'],
      modelCatalogsByDomain: {
        ai: ['text-embedding-v4'],
        embedding: [],
      },
    });
    await act(async () => {
      await expect(revalidateModelProvider?.('aliyun', useSettingsStore.getState().capabilityBindingsById['binding-embedding'])).resolves.toEqual({
        status: 'catalog_empty',
      });
    });
    const target = useSettingsStore.getState().capabilityBindingsById['binding-embedding'];
    useSettingsStore.getState().clearCapabilitySelection('embedding');
    listSpy.mockResolvedValueOnce({ ok: true, modelCatalogsByDomain: { ai: ['qwen3.6-flash'], embedding: ['text-embedding-v4'] } });
    await act(async () => {
      await expect(revalidateModelProvider?.('aliyun', target)).resolves.toEqual({ status: 'valid' });
    });
    expect(useSettingsStore.getState().capabilitySelectionByDomain.embedding).toBeUndefined();
  });

  // BUG FIX TEST: AI providers should be cleared immediately after logout
  // Issue: After logout, model cards remain visible until page refresh
  // Root cause: providerState.availableProviders is React state that syncs via useEffect,
  // causing a render delay when store changes
  it('immediately reflects availableProviders when aiAvailableProviders prop changes', async () => {
    let availableProviders: AiProviderId[] | null = null;
    const providerRuntimeConfigs = {
      openai: {
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
      },
    };

    useSettingsStore.setState(state => ({
      ...state,
      aiAvailableProviders: ['openai'],
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          openai: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...state.aiLastValidatedAt,
        openai: 1_700_000_000_000,
      },
    }));

    const HookHost = ({ providers }: { providers: AiProviderId[] }) => {
      const result = useProviderValidation({
        aiAvailableProviders: providers,
        aiServerManagedProviders: [],
        aiLastValidatedAt: { openai: 1_700_000_000_000 },
        providerRuntimeConfigs,
        providerServerBaseUrls: {},
        aiProviderSourceByDomain: { openai: 'byok' },
        capabilityModelCatalogs: {},
        setProviderRuntimeConfigField: () => undefined,
        setCapabilityModelCatalog: () => undefined,
        setDomainProviderSource: () => undefined,
        setAiLastValidatedAt: () => undefined,
      });
      useEffect(() => {
        availableProviders = result.providerState.availableProviders;
      }, [result.providerState.availableProviders]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    // Initial mount with openai provider
    await act(async () => {
      root.render(<HookHost providers={['openai']} />);
      await flushMicrotasks();
    });
    expect(availableProviders).toEqual(['openai']);

    // Simulate logout: store changes to empty array
    // The providerState.availableProviders should immediately reflect this change
    await act(async () => {
      root.render(<HookHost providers={[]} />);
      await flushMicrotasks();
    });

    // BUG: Currently this fails because providerState.availableProviders
    // is React state that syncs via useEffect, not derived directly from props.
    // After the fix, this should pass immediately without needing extra render cycles.
    expect(availableProviders).toEqual([]);
  });
});
