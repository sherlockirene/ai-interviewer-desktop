import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  getTestSelectedCapabilityBinding,
  resetSettingsBeforeEach,
  setTestCapabilityRoute,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

resetSettingsBeforeEach();

/** 中文：读取实际冻结的 AI Binding，避免只断言兼容的 Provider 投影。 */
const getSelectedAiBinding = () => {
  const settings = useSettingsStore.getState();
  const selection = settings.capabilitySelectionByDomain.ai;
  return selection
    ? settings.capabilityBindingsById[selection.bindingId]
    : undefined;
};

describe('AuthSessionService - rememberedProviders', () => {
  it('restores remembered byok ai/embedding providers when startup availability only contains server providers', async () => {
    useSettingsStore.setState({
      aiAvailableProviders: ['aliyun'],
      aiServerManagedProviders: ['aliyun'],
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['aliyun'],
        embedding: ['aliyun'],
        stt: ['macos', 'tencent-asr'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['aliyun'],
        embedding: ['aliyun'],
        stt: ['tencent-asr'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          aliyun: 'server',
          ollama: 'byok',
        },
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          aliyun: 'server',
          ollama: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: 1_700_000_000_000,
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
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          aliyun: 'qwen-plus',
          ollama: '',
        },
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          aliyun: 'text-embedding-v4',
          ollama: '',
        },
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        aliyun: {
          ...DEFAULT_SETTINGS.providerConfigs.aliyun,
          model: 'qwen-plus',
        },
        ollama: {
          ...DEFAULT_SETTINGS.providerConfigs.ollama,
          model: '',
        },
      },
      domainLastAuthenticatedSelectionByUser: {
        user_1: {
          ai: {
            provider: 'ollama',
            source: 'byok',
            model: 'llama3.1',
          },
          embedding: {
            provider: 'ollama',
            source: 'byok',
            model: 'embeddinggemma',
          },
          stt: {
            provider: 'macos',
            source: 'byok',
            model: null,
          },
          tts: { provider: null, source: null, model: null },
          ocr: {
            provider: null,
            source: null,
            model: null,
          },
        },
      },
    });
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['aliyun'],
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
        tts: [],
        ocr: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
      },
    });
    const service = new AuthSessionService(facade, undefined, undefined, {
      /** 中文：模拟安全存储为账户记忆的 Ollama 路由返回具体凭据引用。 */
      resolveByokCredentialId: async input =>
        input.providerId === 'ollama' ? 'ollama-byok-key' : null,
    });

    await service.hydrateSession();

    const settings = useSettingsStore.getState();
    expect(settings.aiAvailableProviders).toEqual(
      expect.arrayContaining(['aliyun', 'ollama'])
    );
    expect(settings.availableProvidersByDomain.embedding).toEqual(
      expect.arrayContaining(['aliyun', 'ollama'])
    );
    expect(getSelectedAiBinding()?.providerId).toBe('ollama');
    expect(settings.providerSourceByDomain.ai.ollama).toBe('byok');
    expect(getSelectedAiBinding()).toMatchObject({
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      credentialId: 'ollama-byok-key',
      modelId: 'llama3.1',
    });
    expect(getTestSelectedCapabilityBinding('embedding')?.providerId).toBe(
      'ollama'
    );
    expect(settings.providerSourceByDomain.embedding.ollama).toBe('byok');
  });

  it('keeps remembered byok ai/embedding selection without requiring lastValidatedAt', async () => {
    useSettingsStore.setState({
      aiAvailableProviders: ['aliyun', 'ollama'],
      aiServerManagedProviders: ['aliyun'],
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        ai: ['aliyun', 'ollama'],
        embedding: ['aliyun', 'ollama'],
        stt: ['macos', 'tencent-asr'],
      },
      serverManagedProvidersByDomain: {
        ...DEFAULT_SETTINGS.serverManagedProvidersByDomain,
        ai: ['aliyun'],
        embedding: ['aliyun'],
        stt: ['tencent-asr'],
      },
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          aliyun: 'server',
          ollama: 'byok',
        },
        embedding: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.embedding,
          aliyun: 'server',
          ollama: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: null,
      },
      lastValidatedAtByDomain: {
        ...DEFAULT_SETTINGS.lastValidatedAtByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.lastValidatedAtByDomain.embedding,
          ollama: null,
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          aliyun: 'qwen-plus',
          ollama: '',
        },
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          aliyun: 'text-embedding-v4',
          ollama: '',
        },
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        aliyun: {
          ...DEFAULT_SETTINGS.providerConfigs.aliyun,
          model: 'qwen-plus',
        },
        ollama: {
          ...DEFAULT_SETTINGS.providerConfigs.ollama,
          model: '',
        },
      },
      domainLastAuthenticatedSelectionByUser: {
        user_1: {
          ai: {
            provider: 'ollama',
            source: 'byok',
            model: 'llama3.1',
          },
          embedding: {
            provider: 'ollama',
            source: 'byok',
            model: 'embeddinggemma',
          },
          stt: {
            provider: 'macos',
            source: 'byok',
            model: null,
          },
          tts: { provider: null, source: null, model: null },
          ocr: {
            provider: null,
            source: null,
            model: null,
          },
        },
      },
    });
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['aliyun'],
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
        tts: [],
        ocr: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
      },
    });
    const service = new AuthSessionService(facade, undefined, undefined, {
      /** 中文：模拟安全存储为账户记忆的 Ollama 路由返回具体凭据引用。 */
      resolveByokCredentialId: async input =>
        input.providerId === 'ollama' ? 'ollama-byok-key' : null,
    });

    await service.hydrateSession();

    const settings = useSettingsStore.getState();
    expect(getSelectedAiBinding()?.providerId).toBe('ollama');
    expect(settings.providerSourceByDomain.ai.ollama).toBe('byok');
    expect(getSelectedAiBinding()).toMatchObject({
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'byok',
      credentialId: 'ollama-byok-key',
      modelId: 'llama3.1',
    });
    expect(getTestSelectedCapabilityBinding('embedding')?.providerId).toBe(
      'ollama'
    );
    expect(settings.providerSourceByDomain.embedding.ollama).toBe('byok');
  });

  it('falls back to recent available byok provider when server provider is unavailable', async () => {
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: [],
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'server',
        },
      },
      aiAvailableProviders: ['openai', 'claude'],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {
        openai: 1_700_000_000_000,
        claude: 1_700_000_000_500,
        aliyun: 1_700_000_000_500,
        ollama: null,
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        openai: {
          ...DEFAULT_SETTINGS.providerConfigs.openai,
          model: 'gpt-4o-mini',
        },
        claude: {
          ...DEFAULT_SETTINGS.providerConfigs.claude,
          model: 'claude-3-5-sonnet-20240620',
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          openai: 'gpt-4o-mini',
          claude: 'claude-3-5-sonnet-20240620',
        },
      },
    });
    setTestCapabilityRoute({
      domain: 'ai',
      providerId: 'ollama',
      serviceId: 'llm',
      source: 'server',
      modelId: 'llama3.1',
    });
    const service = new AuthSessionService(facade, undefined, undefined, {
      /** 中文：模拟最近有效的 Claude BYOK 路由具有可冻结的具体凭据。 */
      resolveByokCredentialId: async input =>
        input.providerId === 'claude' ? 'claude-byok-key' : null,
    });

    await service.hydrateSession();
    const settings = useSettingsStore.getState();

    expect(getSelectedAiBinding()?.providerId).toBe('claude');
    expect(settings.providerSourceByDomain.ai.claude).toBe('byok');
    expect(getSelectedAiBinding()).toMatchObject({
      providerId: 'claude',
      serviceId: 'llm',
      source: 'byok',
      credentialId: 'claude-byok-key',
      modelId: 'claude-3-5-sonnet-20240620',
    });
  });

  it('shows fallback warning when no server provider and no byok provider are available', async () => {
    const facade = createFacade();
    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_1',
      sessionId: 'session_1',
      deviceId: 'device_1',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: [],
      aiProviders: [],
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'server',
        },
      },
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {
        openai: null,
        claude: null,
        aliyun: null,
        ollama: null,
      },
    });
    const notificationCenter = new (await import('../../notification/core/NotificationCenter')).NotificationCenter();
    const service = new AuthSessionService(facade, notificationCenter);

    await service.hydrateSession();
    const settings = useSettingsStore.getState();
    const notifications = notificationCenter.getState().messages;

    expect(settings.capabilitySelectionByDomain.ai).toBeUndefined();
    expect(
      notifications.some(
        item => item.reason === 'no_available_provider_after_login'
      )
    ).toBe(true);
  });
});
