import { afterEach, describe, expect, it, vi } from 'vitest';

import { syncProviderCatalogOnAuthenticated } from '../providerCatalogSync';
import { createSettingsMock, seedCapabilityRoute } from './helpers';
import {
  createCapabilityBinding,
  createCapabilityBindingId,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

describe('syncProviderCatalogOnAuthenticated - AI Domain', () => {
  afterEach(() => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    useSettingsStore.persist.clearStorage();
  });

  it('同一账户首选暂不可用时不静默换到其他 AI 服务', async () => {
    const settings = createSettingsMock();
    const active = createCapabilityBinding({ domain: 'ai', providerId: 'ollama', serviceId: 'llm', source: 'byok', secretsProfileId: 'default', credentialId: 'ollama-key', modelId: 'gemma3:4b', validation: 'valid' });
    seedCapabilityRoute(settings, active);
    await syncProviderCatalogOnAuthenticated({
      catalog: { aiProviders: ['aliyun'], sttProviders: [], aiProviderConfigs: { aliyun: { allowedModels: ['qwen-plus'], defaultModel: 'qwen-plus' } } },
      settings, authenticatedUserId: 'user_1', resolveByokCredentialId: async () => null,
    });
    expect(settings.setCapabilityRoute).not.toHaveBeenCalledWith(expect.objectContaining({ domain: 'ai', providerId: 'aliyun' }), expect.anything());
    expect(settings.clearCapabilitySelection).not.toHaveBeenCalledWith('ai');
  });

  it('向量首选暂不可用时不静默切换向量模型', async () => {
    const settings = createSettingsMock();
    const active = createCapabilityBinding({ domain: 'embedding', providerId: 'ollama', serviceId: 'embedding', source: 'byok', secretsProfileId: 'default', credentialId: 'ollama-key', modelId: 'nomic-embed-text', validation: 'valid' });
    seedCapabilityRoute(settings, active);
    await syncProviderCatalogOnAuthenticated({
      catalog: { aiProviders: [], sttProviders: [], providersByDomain: { ai: { providers: [], serverManagedProviders: [], providerConfigs: {} }, stt: { providers: [], serverManagedProviders: [], providerConfigs: {} }, ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} }, embedding: { providers: ['aliyun'], serverManagedProviders: ['aliyun'], providerConfigs: { aliyun: { allowedModels: ['text-embedding-v3'], defaultModel: 'text-embedding-v3' } } } } },
      settings, authenticatedUserId: 'user_1', resolveByokCredentialId: async () => null,
    });
    expect(settings.setCapabilityRoute).not.toHaveBeenCalledWith(expect.objectContaining({ domain: 'embedding', providerId: 'aliyun' }), expect.anything());
    expect(settings.clearCapabilitySelection).not.toHaveBeenCalledWith('embedding');
  });

  it('账户记忆恢复必须原子切换正式 AI Binding 与设置页选中路由', async () => {
    useSettingsStore.persist.clearStorage();
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      aiAvailableProviders: ['aliyun', 'openai'],
      aiServerManagedProviders: ['aliyun'],
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['aliyun', 'openai'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['aliyun'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        /** 中文：模拟上个账户残留的 Server 来源镜像与本账户 BYOK 记忆冲突。 */
        ai: { ...DEFAULT_SETTINGS.providerSourceByDomain.ai, openai: 'server' },
      },
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        openai: 1_700_000_000_000,
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          aliyun: 'qwen-plus',
          openai: 'gpt-4o-mini',
        },
      },
      capabilityModelCatalogs: {
        ai: {
          aliyun: { server: ['qwen-plus'] },
          openai: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'work',
                credentialId: 'openai-work-key',
              })]: ['gpt-4o-mini'],
            },
          },
        },
      },
      byokActiveProfileId: 'work',
      domainLastAuthenticatedSelectionByUser: {
        user_1: {
          ai: {
            provider: 'openai',
            source: 'byok',
            model: 'gpt-4o-mini',
          },
          embedding: { provider: null, source: null, model: null },
          stt: { provider: null, source: null, model: null },
          tts: { provider: null, source: null, model: null },
          ocr: { provider: null, source: null, model: null },
        },
      },
    });
    const previousBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(previousBinding);

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        aiProviderConfigs: {
          aliyun: {
            allowedModels: ['qwen-plus'],
            defaultModel: 'qwen-plus',
          },
        },
        providersByDomain: {
          ai: {
            providers: ['aliyun', 'openai'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['qwen-plus'],
                defaultModel: 'qwen-plus',
              },
            },
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings: useSettingsStore.getState(),
      getLatestSettings: useSettingsStore.getState,
      authenticatedUserId: 'user_1',
      resolveByokCredentialId: async ({ providerId, profileId }) =>
        providerId === 'openai' && profileId === 'work'
          ? 'openai-work-key'
          : null,
    });

    const state = useSettingsStore.getState();
    const selection = state.capabilitySelectionByDomain.ai;
    const binding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    const activeSelection = state.capabilitySelectionByDomain.ai;
    expect(
      activeSelection
        ? state.capabilityBindingsById[activeSelection.bindingId]?.providerId
        : undefined
    ).toBe('openai');
    expect(binding).toMatchObject({
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'work',
      credentialId: 'openai-work-key',
      modelId: 'gpt-4o-mini',
    });
  });

  it('账户记忆恢复 Embedding BYOK 时必须冻结正式 Binding 和具体凭据', async () => {
    useSettingsStore.setState({
      ...DEFAULT_SETTINGS,
      byokActiveProfileId: 'work',
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        embedding: ['ollama'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          ollama: 'byok',
        },
      },
      lastValidatedAtByDomain: {
        ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.lastValidatedAtByDomain.embedding,
          ollama: 1_700_000_000_000,
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
        },
      },
      capabilityModelCatalogs: {
        embedding: {
          ollama: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'work',
                credentialId: 'ollama-embedding-key',
              })]: ['embeddinggemma'],
            },
          },
        },
      },
      domainLastAuthenticatedSelectionByUser: {
      user_1: {
        ai: { provider: null, source: null, model: null },
        stt: { provider: null, source: null, model: null },
        embedding: {
          provider: 'ollama',
          source: 'byok',
          model: 'embeddinggemma',
        },
        tts: { provider: null, source: null, model: null },
        ocr: { provider: null, source: null, model: null },
      },
      },
    });

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: [],
        sttProviders: [],
        providersByDomain: {
          ai: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          embedding: {
            providers: ['ollama'],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings: useSettingsStore.getState(),
      getLatestSettings: useSettingsStore.getState,
      authenticatedUserId: 'user_1',
      /** 中文：登录恢复只能冻结该账户档案实际选中的凭据 ID。 */
      resolveByokCredentialId: async ({ providerId, profileId }) =>
        providerId === 'ollama' && profileId === 'work'
          ? 'ollama-embedding-key'
          : null,
    });

    const state = useSettingsStore.getState();
    const selection = state.capabilitySelectionByDomain.embedding;
    const binding = selection
      ? state.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(binding).toMatchObject({
      domain: 'embedding',
      providerId: 'ollama',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'work',
      credentialId: 'ollama-embedding-key',
      modelId: 'embeddinggemma',
      validation: 'valid',
    });
    expect(state.providerSourceByDomain.embedding[binding?.providerId ?? '']).toBe(
      binding?.source
    );
  });

  it('keeps BYOK and Server model catalogs isolated for the same Provider', async () => {
    const settings = createSettingsMock();
    settings.capabilityModelCatalogs = {
      ai: { aliyun: { byok: ['qwen-byok'] } },
    };

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        aiProviderConfigs: {
          aliyun: {
            allowedModels: ['qwen-server'],
            defaultModel: 'qwen-server',
          },
        },
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'u-1',
    });

    expect(settings.capabilityModelCatalogs).toEqual({
      ai: {
        aliyun: {
          byok: ['qwen-byok'],
          server: ['qwen-server'],
        },
      },
    });
    expect(settings.setCapabilityModelCatalog).toHaveBeenCalledWith(
      'ai',
      'aliyun',
      'server',
      ['qwen-server']
    );
  });

  it('更新 Server 能力时保留同一 Provider 的 BYOK 能力快照', async () => {
    const settings = createSettingsMock();
    settings.aiModelCapabilitiesBySource = {
      deepseek: {
        byok: {
          'deepseek-chat': { reasoning: { supported: true } },
        },
      },
    };
    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                modelCapabilities: {
                  'qwen-plus': { reasoning: { supported: true } },
                },
              },
            },
          },
          embedding: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          stt: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: { providers: [], serverManagedProviders: [], providerConfigs: {} },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'u-1',
    });

    expect(settings.setAiModelCapabilitiesBySource).toHaveBeenCalledWith({
      deepseek: {
        byok: {
          'deepseek-chat': { reasoning: { supported: true } },
        },
      },
      aliyun: {
        server: {
          'qwen-plus': { reasoning: { supported: true } },
        },
      },
    });
  });

  it('does not overwrite account memory with an automatic fallback selection', async () => {
    const settings = createSettingsMock();
    settings.domainLastAuthenticatedSelectionByUser = {
      'u-fallback': {
        ai: {
          /** 中文：模拟已失效但仍需保留的用户历史 Server 选择。 */
          provider: 'missing-provider',
          source: 'server',
          model: null,
        },
      },
    };

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'u-fallback',
    });

    expect(
      settings.setDomainLastAuthenticatedSelectionForUser
    ).not.toHaveBeenCalled();
  });

  it('使用正式路由入口提交能力选择，并避免旧 Provider setter 改写活动路由', async () => {
    const settings = createSettingsMock();
    // 中文：给本地测试设置一个已有 Embedding Server 模型，验证正式路由恢复。
    settings.availableProvidersByDomain.embedding = ['aliyun'];
    settings.providerSourceByDomain.embedding.aliyun = 'server';
    settings.selectedModelByDomain.embedding.aliyun = 'text-embedding-v3';
    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: ['tencent-asr'],
        aiProviderConfigs: {
          aliyun: {
            allowedModels: ['qwen-plus'],
            defaultModel: 'qwen-plus',
          },
        },
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['text-embedding-v3'],
                defaultModel: 'text-embedding-v3',
              },
            },
          },
          stt: {
            providers: ['tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'u-1',
    });

    expect(settings.setDomainProviderSource).toHaveBeenCalled();
    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'server',
        modelId: 'text-embedding-v3',
      }),
      'account_restore'
    );
    expect(settings.setAiProviderSource).not.toHaveBeenCalled();
    expect(settings.setEmbeddingProviderSource).not.toHaveBeenCalled();
    expect(settings.setAiProvider).not.toHaveBeenCalled();
    expect(settings.setEmbeddingProvider).not.toHaveBeenCalled();
  });

  it('preserves current domain selections when remembered selection is absent', async () => {
    const settings = createSettingsMock();
    settings.aiAvailableProviders = ['ollama'];
    settings.availableProvidersByDomain.stt = ['macos'];
    settings.availableProvidersByDomain = {
      ai: ['ollama'],
      stt: ['macos'],
      embedding: [],
      tts: [],
      ocr: [],
    };
    settings.providerSourceByDomain.ai.ollama = 'byok';
    settings.providerSourceByDomain.stt.macos = 'local';
    settings.aiLastValidatedAt.ollama = 1_700_000_000_000;
    settings.selectedModelByDomain.ai.ollama = 'llama3.1';
    settings.providerConfigs.ollama.model = 'llama3.1';
    const ollamaBinding = createCapabilityBinding({
      /** 中文：当前已冻结的 Ollama BYOK 能力域。 */
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'ollama-key',
      modelId: 'llama3.1',
      validation: 'valid',
    });
    seedCapabilityRoute(settings, ollamaBinding);
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：模拟已冻结的 macOS 本地 STT 路由。 */
        domain: 'stt',
        providerId: 'macos',
        serviceId: 'macos-native',
        source: 'local',
        validation: 'valid',
      })
    );

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: ['tencent-asr'],
        aiProviderConfigs: {
          aliyun: {
            allowedModels: ['qwen-plus'],
            defaultModel: 'qwen-plus',
          },
        },
        providersByDomain: {
          ai: {
            providers: ['ollama', 'aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            providers: ['macos', 'tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'u-1',
      /** 中文：测试宿主实际装配了 macOS 本地 Service。 */
      runtimeSttServiceKeys: ['macos:macos-native'],
    });

    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'ollama',
        serviceId: 'llm',
        source: 'byok',
        secretsProfileId: 'default',
        credentialId: 'ollama-key',
        modelId: 'llama3.1',
      }),
      'account_restore'
    );
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      /** 中文：STT 选择由完整本地 Binding 表达，不再只写 Provider 镜像。 */
      domain: 'stt',
      bindingId: createCapabilityBindingId({
        domain: 'stt',
        providerId: 'macos',
        serviceId: 'macos-native',
        source: 'local',
      }),
    }, 'account_restore');
    expect(settings.setCapabilitySelection).not.toHaveBeenCalledWith({
      domain: 'stt',
      bindingId: expect.stringContaining('tencent-asr'),
    });
  });

  it('保留用户冻结的 Server 模型，但目录不再包含时将该 Binding 标记为失效', async () => {
    const settings = createSettingsMock();
    settings.aiAvailableProviders = ['aliyun'];
    settings.aiServerManagedProviders = ['aliyun'];
    settings.availableProvidersByDomain = {
      ai: ['aliyun'],
      stt: [],
      embedding: [],
      tts: [],
      ocr: [],
    };
    settings.serverManagedProvidersByDomain = {
      ai: ['aliyun'],
      stt: [],
      embedding: [],
      tts: [],
      ocr: [],
    };
    settings.providerSourceByDomain.ai.aliyun = 'server';
    settings.selectedModelByDomain.ai.aliyun = 'qwen-max';
    settings.providerConfigs.aliyun.model = 'qwen-max';
    const selectedBinding = createCapabilityBinding({
      /** 中文：健康检查必须针对当前正式冻结的 Server 模型。 */
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-max',
      validation: 'valid',
    });
    seedCapabilityRoute(settings, selectedBinding);
    settings.setDomainProviderHealth = vi.fn();

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: [],
        aiProviderConfigs: {
          aliyun: {
            allowedModels: ['qwen-plus'],
            defaultModel: 'qwen-plus',
          },
        },
        providersByDomain: {
          ai: {
            providers: ['aliyun'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['qwen-plus'],
                defaultModel: 'qwen-plus',
              },
            },
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'u-1',
    });

    expect(settings.setProviderRuntimeConfigField).not.toHaveBeenCalledWith(
      'aliyun',
      'model',
      'qwen-plus'
    );
    expect(settings.setCapabilityRoute).not.toHaveBeenCalled();
    expect(settings.capabilityBindingsById[selectedBinding.bindingId]).toEqual(
      selectedBinding
    );
    expect(settings.setDomainProviderHealth).toHaveBeenCalledWith(
      'ai',
      'aliyun',
      expect.objectContaining({
        status: 'invalid',
        code: 'model_unavailable',
        source: 'server',
      })
    );
  });

  it('prefers latest settings snapshot and does not overwrite persisted byok source on hydrate', async () => {
    const staleSettings = createSettingsMock();
    staleSettings.aiAvailableProviders = [];
    staleSettings.availableProvidersByDomain = {
      ai: [],
      stt: [],
      embedding: [],
      tts: [],
      ocr: [],
    };
    const latestSettings = {
      ...staleSettings,
      aiAvailableProviders: ['ollama'],
      availableProvidersByDomain: {
        ai: ['ollama'],
        stt: [],
        embedding: [],
        tts: [],
        ocr: [],
      },
      providerSourceByDomain: {
        ...staleSettings.providerSourceByDomain,
        ai: {
          ...staleSettings.providerSourceByDomain.ai,
          ollama: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...staleSettings.aiLastValidatedAt,
        ollama: 1_700_000_000_000,
      },
      selectedModelByDomain: {
        ...staleSettings.selectedModelByDomain,
        ai: {
          ...staleSettings.selectedModelByDomain.ai,
          ollama: 'llama3.1',
        },
      },
      providerConfigs: {
        ...staleSettings.providerConfigs,
        ollama: {
          model: 'llama3.1',
        },
      },
    };
    const ollamaBinding = createCapabilityBinding({
      /** 中文：最新设置快照中冻结的 Ollama BYOK 路由。 */
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'ollama-key',
      modelId: 'llama3.1',
      validation: 'valid',
    });
    latestSettings.capabilityBindingsById = {
      [ollamaBinding.bindingId]: ollamaBinding,
    };
    latestSettings.capabilitySelectionByDomain = {
      ai: {
        domain: 'ai',
        bindingId: ollamaBinding.bindingId,
        modelId: 'llama3.1',
      },
    };

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['ollama'],
        sttProviders: [],
        aiProviderConfigs: {
          ollama: {
            allowedModels: ['llama3.1'],
            defaultModel: 'llama3.1',
          },
        },
        providersByDomain: {
          ai: {
            providers: ['ollama'],
            serverManagedProviders: ['ollama'],
            providerConfigs: {},
          },
          embedding: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          stt: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: staleSettings as never,
      getLatestSettings: () => latestSettings as never,
      authenticatedUserId: 'u-1',
    });

    expect(staleSettings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'ollama',
        source: 'byok',
        credentialId: 'ollama-key',
      }),
      'account_restore'
    );
    expect(staleSettings.setDomainProviderSource).not.toHaveBeenCalledWith(
      'ai',
      'ollama',
      'server'
    );
  });

  it('restores per-user remembered domain selections and models over stale active state', async () => {
    const settings = createSettingsMock();
    settings.aiAvailableProviders = ['aliyun', 'ollama'];
    settings.availableProvidersByDomain.stt = ['macos', 'tencent-asr'];
    settings.availableProvidersByDomain = {
      ai: ['aliyun', 'ollama'],
      stt: ['macos', 'tencent-asr'],
      embedding: ['aliyun', 'ollama'],
      tts: [],
      ocr: [],
    };
    settings.providerSourceByDomain = {
      ai: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'server',
        ollama: 'byok',
      },
      stt: {
        macos: 'local',
        openai: 'byok',
        'tencent-asr': 'server',
      },
      embedding: {
        openai: 'byok',
        ollama: 'byok',
        aliyun: 'server',
      },
      tts: {},
      ocr: {},
    };
    settings.aiLastValidatedAt = {
      ...settings.aiLastValidatedAt,
      ollama: 1_700_000_000_000,
      aliyun: null,
    };
    settings.lastValidatedAtByDomain = {
      ...settings.lastValidatedAtByDomain,
      embedding: {
        ...settings.lastValidatedAtByDomain.embedding,
        ollama: 1_700_000_000_000,
      },
    };
    settings.selectedModelByDomain = {
      ...settings.selectedModelByDomain,
      ai: {
        ...settings.selectedModelByDomain.ai,
        aliyun: 'qwen-plus',
        ollama: 'llama3.1',
      },
      embedding: {
        ...settings.selectedModelByDomain.embedding,
        ollama: 'embeddinggemma',
      },
    };
    settings.providerConfigs = {
      ...settings.providerConfigs,
      aliyun: { model: 'qwen-plus' },
      ollama: { model: 'llama3.1' },
    };
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：登录前当前活动的阿里云 Server 路由。 */
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
        modelId: 'qwen-plus',
        validation: 'valid',
      })
    );
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：登录前当前活动的腾讯云 Server STT 路由。 */
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-realtime',
        source: 'server',
        validation: 'valid',
      })
    );
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：登录前当前活动的 Ollama Embedding BYOK 路由。 */
        domain: 'embedding',
        providerId: 'ollama',
        serviceId: 'embedding',
        source: 'byok',
        secretsProfileId: 'default',
        credentialId: 'ollama-key',
        modelId: 'embeddinggemma',
        validation: 'valid',
      })
    );
    settings.domainLastAuthenticatedSelectionByUser = {
      user_1: {
        ai: {
          provider: 'ollama',
          source: 'byok',
          model: 'llama3.1',
        },
        stt: {
          provider: 'macos',
          source: 'byok',
          model: null,
        },
        embedding: {
          provider: 'ollama',
          source: 'byok',
          model: 'embeddinggemma',
        },
        tts: { provider: null, source: null, model: null },
        ocr: {
          provider: null,
          source: null,
          model: null,
        },
      },
    };

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: ['tencent-asr'],
        providersByDomain: {
          ai: {
            providers: ['aliyun', 'ollama'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: ['aliyun', 'ollama'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['text-embedding-v4'],
                defaultModel: 'text-embedding-v4',
              },
            },
          },
          stt: {
            providers: ['macos', 'tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user_1',
      /** 中文：模拟安全凭据仓库返回账户记忆路由的凭据引用。 */
      resolveByokCredentialId: async () => 'ollama-key',
      /** 中文：测试宿主实际装配了 macOS 本地 Service。 */
      runtimeSttServiceKeys: ['macos:macos-native'],
    });

    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'ollama',
        source: 'byok',
        credentialId: 'ollama-key',
        modelId: 'llama3.1',
      }),
      'account_restore'
    );
    expect(settings.setCapabilitySelection).toHaveBeenCalledWith({
      /** 中文：账户恢复使用正式的 macOS 本地能力绑定。 */
      domain: 'stt',
      bindingId: createCapabilityBindingId({
        domain: 'stt',
        providerId: 'macos',
        serviceId: 'macos-native',
        source: 'local',
      }),
    }, 'account_restore');
    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'embedding',
        providerId: 'ollama',
        source: 'byok',
        credentialId: 'ollama-key',
        modelId: 'embeddinggemma',
      }),
      'account_restore'
    );
  });

  it('keeps remembered byok ai/embedding provider when runtime model snapshot is temporarily empty', async () => {
    const settings = createSettingsMock();
    settings.aiAvailableProviders = ['aliyun', 'ollama'];
    settings.availableProvidersByDomain = {
      ai: ['aliyun', 'ollama'],
      stt: ['macos', 'tencent-asr'],
      embedding: ['aliyun', 'ollama'],
      tts: [],
      ocr: [],
    };
    settings.providerSourceByDomain = {
      ai: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'server',
        ollama: 'byok',
      },
      stt: {
        macos: 'local',
        openai: 'byok',
        'tencent-asr': 'server',
      },
      embedding: {
        openai: 'byok',
        ollama: 'byok',
        aliyun: 'server',
      },
      tts: {},
      ocr: {},
    };
    settings.aiLastValidatedAt = {
      ...settings.aiLastValidatedAt,
      ollama: 1_700_000_000_000,
    };
    settings.lastValidatedAtByDomain = {
      ...settings.lastValidatedAtByDomain,
      embedding: {
        ...settings.lastValidatedAtByDomain.embedding,
        ollama: 1_700_000_000_000,
      },
    };
    settings.selectedModelByDomain = {
      ...settings.selectedModelByDomain,
      ai: {
        ...settings.selectedModelByDomain.ai,
        aliyun: 'qwen-plus',
        ollama: '',
      },
      embedding: {
        ...settings.selectedModelByDomain.embedding,
        ollama: '',
        aliyun: 'text-embedding-v4',
      },
    };
    settings.providerConfigs = {
      ...settings.providerConfigs,
      aliyun: { model: 'qwen-plus' },
      ollama: { model: '' },
    };
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：模拟登录前的阿里云 Server LLM 路由。 */
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
        modelId: 'qwen-plus',
        validation: 'valid',
      })
    );
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：模拟登录前的 macOS 本地 STT 路由。 */
        domain: 'stt',
        providerId: 'macos',
        serviceId: 'macos-native',
        source: 'local',
        validation: 'valid',
      })
    );
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：模拟登录前的阿里云 Server Embedding 路由。 */
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'server',
        modelId: 'text-embedding-v4',
        validation: 'valid',
      })
    );
    settings.domainLastAuthenticatedSelectionByUser = {
      user_1: {
        ai: {
          provider: 'ollama',
          source: 'byok',
          model: 'llama3.1',
        },
        stt: {
          provider: 'macos',
          source: 'byok',
          model: null,
        },
        embedding: {
          provider: 'ollama',
          source: 'byok',
          model: 'embeddinggemma',
        },
        tts: { provider: null, source: null, model: null },
        ocr: {
          provider: null,
          source: null,
          model: null,
        },
      },
    };

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: ['tencent-asr'],
        providersByDomain: {
          ai: {
            providers: ['aliyun', 'ollama'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: ['aliyun', 'ollama'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['text-embedding-v4'],
                defaultModel: 'text-embedding-v4',
              },
            },
          },
          stt: {
            providers: ['macos', 'tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user_1',
      /** 中文：模拟安全凭据仓库返回账户记忆路由的凭据引用。 */
      resolveByokCredentialId: async () => 'ollama-key',
      /** 中文：测试宿主实际装配了 macOS 本地 Service。 */
      runtimeSttServiceKeys: ['macos:macos-native'],
    });

    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'ollama',
        source: 'byok',
        credentialId: 'ollama-key',
        modelId: 'llama3.1',
      }),
      'account_restore'
    );
    expect(settings.setProviderRuntimeConfigField).not.toHaveBeenCalledWith(
      'ollama',
      'model',
      'llama3.1'
    );
    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'embedding',
        providerId: 'ollama',
        source: 'byok',
        credentialId: 'ollama-key',
        modelId: 'embeddinggemma',
      }),
      'account_restore'
    );
  });

  it('reintroduces remembered byok providers into domain availability when startup snapshot only has server providers', async () => {
    const settings = createSettingsMock();
    settings.aiAvailableProviders = ['aliyun'];
    settings.availableProvidersByDomain = {
      ai: ['aliyun'],
      stt: ['macos', 'tencent-asr'],
      embedding: ['aliyun'],
      tts: [],
      ocr: [],
    };
    settings.providerSourceByDomain = {
      ai: {
        openai: 'byok',
        claude: 'byok',
        aliyun: 'server',
        ollama: 'byok',
      },
      stt: {
        macos: 'local',
        openai: 'byok',
        'tencent-asr': 'server',
      },
      embedding: {
        openai: 'byok',
        ollama: 'byok',
        aliyun: 'server',
      },
      tts: {},
      ocr: {},
    };
    settings.aiLastValidatedAt = {
      ...settings.aiLastValidatedAt,
      ollama: 1_700_000_000_000,
    };
    settings.lastValidatedAtByDomain = {
      ...settings.lastValidatedAtByDomain,
      embedding: {
        ...settings.lastValidatedAtByDomain.embedding,
        ollama: 1_700_000_000_000,
      },
    };
    settings.selectedModelByDomain = {
      ...settings.selectedModelByDomain,
      ai: {
        ...settings.selectedModelByDomain.ai,
        ollama: 'llama3.1',
        aliyun: 'qwen-plus',
      },
      embedding: {
        ...settings.selectedModelByDomain.embedding,
        ollama: 'embeddinggemma',
        aliyun: 'text-embedding-v4',
      },
    };
    settings.providerConfigs = {
      ...settings.providerConfigs,
      ollama: { model: 'llama3.1' },
      aliyun: { model: 'qwen-plus' },
    };
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：登录前正在使用的阿里云 Server LLM 路由。 */
        domain: 'ai',
        providerId: 'aliyun',
        serviceId: 'llm',
        source: 'server',
        modelId: 'qwen-plus',
        validation: 'valid',
      })
    );
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：登录前正在使用的 macOS 本地 STT 路由。 */
        domain: 'stt',
        providerId: 'macos',
        serviceId: 'macos-native',
        source: 'local',
        validation: 'valid',
      })
    );
    seedCapabilityRoute(
      settings,
      createCapabilityBinding({
        /** 中文：登录前正在使用的阿里云 Server Embedding 路由。 */
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'server',
        modelId: 'text-embedding-v4',
        validation: 'valid',
      })
    );
    settings.domainLastAuthenticatedSelectionByUser = {
      user_1: {
        ai: {
          provider: 'ollama',
          source: 'byok',
          model: 'llama3.1',
        },
        stt: {
          provider: 'macos',
          source: 'byok',
          model: null,
        },
        embedding: {
          provider: 'ollama',
          source: 'byok',
          model: 'embeddinggemma',
        },
        tts: { provider: null, source: null, model: null },
        ocr: {
          provider: null,
          source: null,
          model: null,
        },
      },
    };

    await syncProviderCatalogOnAuthenticated({
      catalog: {
        aiProviders: ['aliyun'],
        sttProviders: ['tencent-asr'],
        providersByDomain: {
          ai: {
            providers: ['aliyun', 'ollama'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {},
          },
          embedding: {
            providers: ['aliyun', 'ollama'],
            serverManagedProviders: ['aliyun'],
            providerConfigs: {
              aliyun: {
                allowedModels: ['text-embedding-v4'],
                defaultModel: 'text-embedding-v4',
              },
            },
          },
          stt: {
            providers: ['macos', 'tencent-asr'],
            serverManagedProviders: ['tencent-asr'],
            providerConfigs: {},
          },
          tts: { providers: [], serverManagedProviders: [], providerConfigs: {} },
          ocr: {
            providers: [],
            serverManagedProviders: [],
            providerConfigs: {},
          },
        },
      },
      settings: settings as never,
      authenticatedUserId: 'user_1',
      /** 中文：模拟安全凭据仓库返回账户记忆路由的凭据引用。 */
      resolveByokCredentialId: async () => 'ollama-key',
    });

    expect(settings.setAiAvailableProviders).toHaveBeenCalledWith(
      expect.arrayContaining(['aliyun', 'ollama'])
    );
    expect(settings.setDomainAvailableProviders).toHaveBeenCalledWith(
      'embedding',
      expect.arrayContaining(['aliyun', 'ollama'])
    );
    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'ollama',
        source: 'byok',
        credentialId: 'ollama-key',
        modelId: 'llama3.1',
      }),
      'account_restore'
    );
    expect(settings.setCapabilityRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'embedding',
        providerId: 'ollama',
        source: 'byok',
        credentialId: 'ollama-key',
        modelId: 'embeddinggemma',
      }),
      'account_restore'
    );
  });
});
