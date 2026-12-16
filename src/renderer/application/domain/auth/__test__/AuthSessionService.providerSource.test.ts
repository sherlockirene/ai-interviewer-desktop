import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  getTestSelectedCapabilityBinding,
  resetSettingsBeforeEach,
  setRuntimeSttServiceKeys,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import {
  createCapabilityBinding,
  createCapabilityBindingId,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';

resetSettingsBeforeEach();

/** 中文：通过正式 Store 动作设置登录恢复测试所需的 AI Binding。 */
const selectAiRoute = (input: {
  /** 中文：测试路由使用的 Provider。 */
  providerId: 'ollama' | 'openai';
  /** 中文：本次设置冻结的能力来源。 */
  source: 'byok' | 'server';
  /** 中文：正式 Binding 中冻结的模型。 */
  modelId: string;
}) => {
  const binding = createCapabilityBinding({
    domain: 'ai',
    providerId: input.providerId,
    serviceId: 'llm',
    source: input.source,
    ...(input.source === 'byok'
      ? {
          secretsProfileId: 'default',
          credentialId: `${input.providerId}-byok-key`,
        }
      : {}),
    modelId: input.modelId,
    validation: 'valid',
  });
  useSettingsStore.getState().setCapabilityRoute(binding);
  return binding;
};

describe('AuthSessionService - providerSource', () => {
  it('syncs server ollama provider endpoint from provider catalog', async () => {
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
      aiProviders: ['ollama'],
      aiProviderConfigs: {
        ollama: {
          url: 'http://server-ollama:11434',
          allowedModels: ['llama3.1'],
          defaultModel: 'llama3.1',
        },
      },
    });
    useSettingsStore.setState({
      aiAvailableProviders: [],
      aiServerManagedProviders: [],
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'byok',
        },
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        ollama: {
          ...DEFAULT_SETTINGS.providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
      ollamaServerBaseUrl: '',
    });
    selectAiRoute({
      providerId: 'ollama',
      source: 'server',
      modelId: 'llama3.1',
    });
    const service = new AuthSessionService(facade);

    const state = await service.hydrateSession();
    const settings = useSettingsStore.getState();

    expect(state.session.status).toBe('authenticated');
    expect(settings.aiAvailableProviders).toContain('ollama');
    expect(settings.aiServerManagedProviders).toEqual(['ollama']);
    expect(settings.providerSourceByDomain.ai.ollama).toBe('server');
    const selection = settings.capabilitySelectionByDomain.ai;
    expect(
      selection ? settings.capabilityBindingsById[selection.bindingId] : null
    ).toMatchObject({
      providerId: 'ollama',
      source: 'server',
      modelId: 'llama3.1',
    });
    expect(settings.providerConfigs.ollama?.baseUrl).toBe('http://localhost:11434');
    expect(settings.ollamaServerBaseUrl).toBe('http://server-ollama:11434');
  });

  it('preserves the selected byok source on authenticated sync', async () => {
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
      aiProviders: ['ollama'],
      aiProviderConfigs: {
        ollama: {
          url: 'http://server-ollama:11434',
        },
      },
    });
    useSettingsStore.setState({
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: [],
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'byok',
        },
      },
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: 1_700_000_000_000,
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        ollama: {
          ...DEFAULT_SETTINGS.providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
          model: 'llama3.1',
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          ollama: 'llama3.1',
        },
      },
      ollamaServerBaseUrl: '',
    });
    selectAiRoute({
      providerId: 'ollama',
      source: 'byok',
      modelId: 'llama3.1',
    });
    const service = new AuthSessionService(facade);

    await service.hydrateSession();
    const settings = useSettingsStore.getState();

    expect(settings.providerSourceByDomain.ai.ollama).toBe('byok');
    const selection = settings.capabilitySelectionByDomain.ai;
    expect(
      selection ? settings.capabilityBindingsById[selection.bindingId] : null
    ).toMatchObject({
      providerId: 'ollama',
      source: 'byok',
      credentialId: 'ollama-byok-key',
      modelId: 'llama3.1',
    });
    expect(settings.aiServerManagedProviders).toEqual(['ollama']);
    expect(settings.providerConfigs.ollama?.baseUrl).toBe('http://localhost:11434');
    expect(settings.ollamaServerBaseUrl).toBe('http://server-ollama:11434');
  });

  it('restores server source after re-login when pre-expiry selection was server', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'server',
        },
      },
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: 1_700_000_000_000,
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        ollama: {
          ...DEFAULT_SETTINGS.providerConfigs.ollama,
          model: 'llama3.1',
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          ollama: 'llama3.1',
        },
      },
      ollamaServerBaseUrl: 'http://server-ollama:11434',
    });
    selectAiRoute({
      providerId: 'ollama',
      source: 'server',
      modelId: 'llama3.1',
    });
    facade.refreshSession = vi.fn().mockRejectedValue({
      code: 'session_revoked',
    });

    await service.refreshSession();
    let settings = useSettingsStore.getState();
    expect(settings.capabilitySelectionByDomain.ai).toBeUndefined();
    expect(
      settings.domainLastAuthenticatedSelectionByUser.user_1?.ai
    ).toMatchObject({
      provider: 'ollama',
      source: 'server',
    });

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
      aiProviders: ['ollama'],
      aiProviderConfigs: {
        ollama: {
          url: 'http://server-ollama:11434',
          allowedModels: ['llama3.1'],
          defaultModel: 'llama3.1',
        },
      },
    });

    await service.hydrateSession();
    settings = useSettingsStore.getState();
    const restoredSelection = settings.capabilitySelectionByDomain.ai;
    expect(
      restoredSelection
        ? settings.capabilityBindingsById[restoredSelection.bindingId]
        : null
    ).toMatchObject({
      providerId: 'ollama',
      source: 'server',
      modelId: 'llama3.1',
    });
  });

  it('restores byok source after re-login when pre-expiry selection was byok', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'byok',
        },
      },
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: 1_700_000_000_000,
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        ollama: {
          ...DEFAULT_SETTINGS.providerConfigs.ollama,
          model: 'llama3.1',
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          ollama: 'llama3.1',
        },
      },
      ollamaServerBaseUrl: 'http://server-ollama:11434',
    });
    selectAiRoute({
      providerId: 'ollama',
      source: 'byok',
      modelId: 'llama3.1',
    });
    facade.refreshSession = vi.fn().mockRejectedValue({
      code: 'session_revoked',
    });

    await service.refreshSession();
    let settings = useSettingsStore.getState();
    expect(
      settings.domainLastAuthenticatedSelectionByUser.user_1?.ai
    ).toMatchObject({
      provider: 'ollama',
      source: 'byok',
    });
    const selectionBeforeHydrate = settings.capabilitySelectionByDomain.ai;
    expect(
      selectionBeforeHydrate
        ? settings.capabilityBindingsById[selectionBeforeHydrate.bindingId]
        : null
    ).toMatchObject({
      providerId: 'ollama',
      source: 'byok',
      credentialId: 'ollama-byok-key',
      modelId: 'llama3.1',
    });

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
      aiProviders: ['ollama'],
      aiProviderConfigs: {
        ollama: {
          url: 'http://server-ollama:11434',
        },
      },
    });

    await service.hydrateSession();
    settings = useSettingsStore.getState();
    const restoredSelection = settings.capabilitySelectionByDomain.ai;
    expect(
      restoredSelection
        ? settings.capabilityBindingsById[restoredSelection.bindingId]
        : null
    ).toMatchObject({
      providerId: 'ollama',
      source: 'byok',
      credentialId: 'ollama-byok-key',
      modelId: 'llama3.1',
    });
  });

  it('does not apply remembered provider source across different accounts', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'server',
        },
      },
      aiAvailableProviders: ['ollama'],
      aiServerManagedProviders: ['ollama'],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: 1_700_000_000_000,
      },
      providerConfigs: {
        ...DEFAULT_SETTINGS.providerConfigs,
        ollama: {
          ...DEFAULT_SETTINGS.providerConfigs.ollama,
          model: 'llama3.1',
        },
      },
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        ai: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.ai,
          ollama: 'llama3.1',
        },
      },
      ollamaServerBaseUrl: 'http://server-ollama:11434',
    });
    selectAiRoute({
      providerId: 'ollama',
      source: 'server',
      modelId: 'llama3.1',
    });
    facade.refreshSession = vi.fn().mockRejectedValue({
      code: 'session_revoked',
    });

    await service.refreshSession();
    let settings = useSettingsStore.getState();
    expect(
      settings.domainLastAuthenticatedSelectionByUser.user_1?.ai
    ).toMatchObject({
      provider: 'ollama',
      source: 'server',
    });

    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_2',
      sessionId: 'session_2',
      deviceId: 'device_2',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProfile = vi.fn().mockResolvedValue({
      userId: 'user_2',
      email: 'demo2@example.com',
      planId: 'pro',
      isBanned: false,
      bannedAt: null,
      banReason: null,
      balance: 20,
      recentLedger: [],
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          ollama: 'byok',
        },
      },
      aiAvailableProviders: ['ollama'],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        ollama: 1_700_000_000_000,
      },
    });
    selectAiRoute({
      providerId: 'ollama',
      source: 'byok',
      modelId: 'llama3.1',
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['ollama'],
      aiProviderConfigs: {
        ollama: {
          url: 'http://server-ollama:11434',
        },
      },
    });

    await service.hydrateSession();
    settings = useSettingsStore.getState();
    expect(getTestSelectedCapabilityBinding('ai')?.providerId).toBe('ollama');
    expect(settings.providerSourceByDomain.ai.ollama).toBe('byok');
    expect(
      settings.domainLastAuthenticatedSelectionByUser.user_2?.ai
    ).toMatchObject({
      provider: 'ollama',
      source: 'byok',
    });
  });

  it('captures remembered ai selection from domain state on logout cleanup', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        ai: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.ai,
          openai: 'byok',
          ollama: 'server',
        },
      },
      aiAvailableProviders: ['openai', 'ollama'],
      aiServerManagedProviders: [],
      aiLastValidatedAt: {
        ...DEFAULT_SETTINGS.aiLastValidatedAt,
        openai: 1_700_000_000_100,
        ollama: 1_700_000_000_000,
      },
    });
    selectAiRoute({
      providerId: 'openai',
      source: 'byok',
      modelId: 'gpt-4o-mini',
    });

    await service.logout();

    const settings = useSettingsStore.getState();
    expect(
      settings.domainLastAuthenticatedSelectionByUser.user_1?.ai
    ).toMatchObject({
      provider: 'openai',
      source: 'byok',
    });
  });

  it('restores remembered STT server source for the same account only', async () => {
    const facade = createFacade();
    const service = new AuthSessionService(facade);
    /** 中文：测试宿主已装配 macOS 本地 STT，账户同步才允许保留该选择。 */
    setRuntimeSttServiceKeys(['macos:macos-native']);
    /** 中文：该测试用完整 Server STT 绑定模拟设置页已经冻结的执行路由。 */
    const rememberedSttServerBinding: CapabilityBinding = {
      /** 中文：绑定 ID 必须由能力域、Provider、Service 和来源稳定生成。 */
      bindingId: createCapabilityBindingId({
        domain: 'stt',
        providerId: 'tencent-asr',
        serviceId: 'tencent-sentence',
        source: 'server',
      }),
      /** 中文：该绑定属于 STT 能力域。 */
      domain: 'stt',
      /** 中文：测试中的 Server STT Provider。 */
      providerId: 'tencent-asr',
      /** 中文：服务端目录声明的一句话识别 Service。 */
      serviceId: 'tencent-sentence',
      /** 中文：Server 来源进入公共计费执行链。 */
      source: 'server',
      /** 中文：服务端目录已验证该 Service 可执行。 */
      validation: 'valid',
    };
    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        stt: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.stt,
          'tencent-asr': 'server',
        },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        stt: ['macos', 'tencent-asr'],
      },
      sttLastValidatedAt: {
        ...DEFAULT_SETTINGS.sttLastValidatedAt,
        'tencent-asr': 1_700_000_000_000,
      },
      capabilityBindingsById: {
        ...DEFAULT_SETTINGS.capabilityBindingsById,
        [rememberedSttServerBinding.bindingId]: rememberedSttServerBinding,
      },
      capabilitySelectionByDomain: {
        ...DEFAULT_SETTINGS.capabilitySelectionByDomain,
        stt: {
          domain: 'stt',
          bindingId: rememberedSttServerBinding.bindingId,
        },
      },
    });
    facade.refreshSession = vi.fn().mockRejectedValue({
      code: 'session_revoked',
    });

    await service.refreshSession();
    let settings = useSettingsStore.getState();
    expect(getTestSelectedCapabilityBinding('stt')?.providerId).toBe('macos');
    expect(settings.availableProvidersByDomain.stt).not.toContain(
      'tencent-asr'
    );
    expect(
      settings.domainLastAuthenticatedSelectionByUser.user_1?.stt
    ).toMatchObject({
      provider: 'tencent-asr',
      source: 'server',
    });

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
      aiProviders: ['ollama'],
      /** 中文：服务端目录必须声明本次可执行的具体 STT Service。 */
      providersByDomain: {
        stt: {
          providers: ['tencent-asr'],
          serverManagedProviders: ['tencent-asr'],
          providerConfigs: {
            'tencent-asr': { serviceIds: ['tencent-sentence'] },
          },
        },
      },
    });

    await service.hydrateSession();
    settings = useSettingsStore.getState();
    expect(getTestSelectedCapabilityBinding('stt')?.providerId).toBe(
      'tencent-asr'
    );
    expect(settings.providerSourceByDomain.stt['tencent-asr']).toBe('server');

    facade.getSessionSnapshot = vi.fn().mockResolvedValue({
      status: 'authenticated',
      userId: 'user_2',
      sessionId: 'session_2',
      deviceId: 'device_2',
      accessTokenExpiresAt: 1_700_000_000_000,
      lastAuthAt: 1_699_999_000_000,
    });
    facade.getProfile = vi.fn().mockResolvedValue({
      userId: 'user_2',
      email: 'demo2@example.com',
      planId: 'pro',
      isBanned: false,
      bannedAt: null,
      banReason: null,
      balance: 20,
      recentLedger: [],
    });
    useSettingsStore.setState({
      providerSourceByDomain: {
        ...DEFAULT_SETTINGS.providerSourceByDomain,
        stt: {
          ...DEFAULT_SETTINGS.providerSourceByDomain.stt,
          'tencent-asr': 'byok',
        },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        stt: ['macos'],
      },
    });
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['ollama'],
    });

    await service.hydrateSession();
    settings = useSettingsStore.getState();
    // 中文：新账户没有 user_1 的记忆，保留当前账户的本地 STT 选择。
    expect(getTestSelectedCapabilityBinding('stt')?.providerId).toBe('macos');
    expect(settings.providerSourceByDomain.stt.macos).toBe('local');
  });
});
