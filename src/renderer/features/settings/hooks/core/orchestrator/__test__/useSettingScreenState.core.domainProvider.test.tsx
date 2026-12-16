// @vitest-environment jsdom
import { act } from 'react';
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { getSelectedSttCapabilityRoute } from 'renderer/application/runtime/factories/sttCapabilityRoute';
import {
  cacheValidatedSttCredentialSnapshot,
  resetSttCredentialRuntimeForStories,
} from 'renderer/application/runtime/bootstrap/sttCredentialRuntime';
import { resetNotificationRuntimeForStories } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import {
  createCapabilityBinding,
  createCapabilityBindingId,
} from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import type { AiProviderId } from 'shared/ai/types';
import { resolveAiTaskRoute } from 'preload/ai/request/aiTaskModelResolver';
import { STT_LIVE_CAPABILITY_REQUIREMENT } from 'shared/stt/capabilityRoute';
import { SettingsPageSections } from 'renderer/features/settings/ui/SettingsPage/SettingsPageSections';
import { useSettingScreenStateCore } from '../useSettingScreenState.core';
import type {
  ByokAddFieldBindingKey,
  ByokAddProviderId,
} from 'renderer/features/settings/model/settingsProviderUiRegistry';

// Mutable state for testing reactive embedding providers
let testEmbeddingAvailableProviders: string[] = [];

/** 中文：测试写入 BYOK 模型目录时必须显式绑定到一份凭据。 */
const setTestByokModelCatalog = (
  domain: 'ai' | 'embedding',
  providerId: string,
  models: string[],
  credentialId = providerId === 'aliyun' ? 'aliyun-key' : 'ollama-key'
) =>
  useSettingsStore.getState().setCapabilityModelCatalog(
    domain,
    providerId,
    'byok',
    models,
    { secretsProfileId: 'default', credentialId }
  );

/** 中文：只通过正式 Selection/Binding 读取当前活动 Provider。 */
const getActiveProviderForTest = (
  /** 中文：当前要读取活动路由的能力域。 */
  domain: 'ai' | 'embedding' | 'stt' | 'ocr'
): string | null => {
  const state = useSettingsStore.getState();
  const selection = state.capabilitySelectionByDomain[domain];
  return selection
    ? (state.capabilityBindingsById[selection.bindingId]?.providerId ?? null)
    : null;
};

const {
  validateProviderMock,
  handleValidateOllamaMock,
  validateOllamaModelMock,
  validateSttProviderByIdMock,
  revalidateModelProviderMock,
  handleAvailableProviderRemoveMock,
  handleSttRemoveMock,
  testByokSummaries,
  testSelectedKeyIdByAiProvider,
} = vi.hoisted(() => ({
  validateProviderMock: vi.fn(async (..._args: unknown[]) => ({ ok: true })),
  handleValidateOllamaMock: vi.fn(async (..._args: unknown[]) => ({ ok: true })),
  validateOllamaModelMock: vi.fn(async (..._args: unknown[]) => ({ ok: true })),
  validateSttProviderByIdMock: vi.fn(async () => ({ ok: true })),
  revalidateModelProviderMock: vi.fn(async () => ({ status: 'valid' })),
  handleAvailableProviderRemoveMock: vi.fn(),
  handleSttRemoveMock: vi.fn(),
  testByokSummaries: {} as Record<
    string,
    Array<{
      credentialId: string;
      label?: string;
      displayMask: string;
      createdAt: number;
      updatedAt: number;
      lastVerifiedAt?: number;
    }>
  >,
  /** 中文：模拟安全摘要查询同时返回的 AI 凭据选择状态。 */
  testSelectedKeyIdByAiProvider: {} as Record<string, string>,
}));

vi.mock('../../validation/useSettingsValidation', () => ({
  useSettingsValidation: () => ({
    providerValidation: {
      providerState: {
        validation: {},
        lastValidatedAt: useSettingsStore.getState().aiLastValidatedAt,
        availableProviders: useSettingsStore.getState().aiAvailableProviders,
        activeProvider: getActiveProviderForTest('ai'),
      },
      capabilityModelCatalogs: useSettingsStore.getState().capabilityModelCatalogs,
      validateProvider: validateProviderMock,
      handleValidateOllama: handleValidateOllamaMock,
      validateOllamaModel: validateOllamaModelMock,
      revalidateModelProvider: revalidateModelProviderMock,
      refreshByokModelCatalog: async () => undefined,
      onAvailableProviderRemove: () => undefined,
      onAiProviderChange: () => undefined,
      onAiProviderSourceChange: () => undefined,
      aiProviderOrigins: {},
      aiProviderSourceCapabilities: {},
    },
    sttValidation: {
      sttValidationState: { lastValidatedAt: {} },
      activeSttValidation: { status: 'idle', errorCode: null },
      macosAuthStatus: 'unknown',
      macosAuthErrorCode: null,
      sttValidationProvider: 'openai',
      tencentSecretId: '',
      tencentSecretKey: '',
      validateSttProviderById: validateSttProviderByIdMock,
      handleSttRemove: handleSttRemoveMock,
      handleSttValidate: async () => ({ ok: true }),
      refreshMacosAuthStatus: async () => undefined,
      requestMacosAuthorization: async () => undefined,
      handleSttValidationProviderChange: () => undefined,
      handleTencentSecretIdChange: () => undefined,
      handleTencentSecretKeyChange: () => undefined,
    },
  }),
}));

vi.mock('../coreOrchestrator', () => ({
  buildSettingCoreOrchestration: () => ({
    derived: {
      aiModelOptions: {},
      aiSelectedModels: {},
      // Use test override if set, otherwise fallback to store state
      embeddingAvailableProviders:
        testEmbeddingAvailableProviders.length > 0
          ? testEmbeddingAvailableProviders
          : useSettingsStore.getState().availableProvidersByDomain.embedding,
      embeddingModelOptions: {},
      embeddingSelectedModels: {},
    },
    handlers: {
      handleAiModelSelect: () => undefined,
      handleEmbeddingProviderSelect: () => undefined,
      handleEmbeddingModelSelect: () => undefined,
      handleOverlayOpacityChange: () => undefined,
      handleToggleAlwaysOnTop: () => undefined,
      handleToggleLongTermMemory: () => undefined,
      handleToggleKnowledgeBaseSearch: () => undefined,
      handleRemoveKnowledgeBase: () => undefined,
      handleUpdateKnowledgeBaseName: () => undefined,
      handleImportKnowledgeBaseFiles: () => undefined,
    },
  }),
}));

vi.mock('../io/useSettingScreenState.io', () => ({
  useSettingScreenIoEffects: () => undefined,
}));

vi.mock('../settingsCore.byokSync', () => ({
  useSettingCoreByokSync: () => ({
    byokProfileSwitcher: {
      profiles: [],
      activeProfileId: null,
      errorMessage: null,
      switchProfile: () => undefined,
      createProfile: async () => undefined,
      renameProfile: async () => undefined,
      deleteProfile: async () => undefined,
    },
    byokKeysSummary: {
      summaries: testByokSummaries,
      selectedKeyIdByAiProvider: testSelectedKeyIdByAiProvider,
      selectedKeyIdByEmbeddingProvider: {},
      setSelectedKeyId: () => undefined,
      copySelectedKey: async () => undefined,
      deleteSelectedKey: async () => undefined,
    },
    aiProviderSourceCapabilities: {},
    aiProviderOrigins: {},
    handleAvailableProviderRemove: handleAvailableProviderRemoveMock,
    embeddingProviderSourceCapabilities: {},
    embeddingProviderOrigins: {},
  }),
}));

vi.mock('../settingsCore.viewBindings', () => ({
  createByokAddBindings: (input: {
    setByokAddProvider: (providerId: ByokAddProviderId) => void;
  }) => ({
    onByokAddProviderChange: input.setByokAddProvider,
    onByokAddLabelChange: () => undefined,
  }),
  createByokProfileBindings: () => ({
    onByokActiveProfileChange: () => undefined,
    onByokProfileCreate: async () => undefined,
    onByokProfileRename: async () => undefined,
    onByokProfileDelete: async () => undefined,
  }),
  createEmbeddingSourceBindings: () => ({
    onEmbeddingProviderSourceChange: () => undefined,
  }),
}));

vi.mock('../useSettingsHandlers', () => ({
  useSettingsHandlers: () => ({
    longTermMemoryEnabled: false,
    autoSendEnabled: false,
    shortTermMemoryEnabled: false,
    shortTermMemoryCount: 0,
    longTermMemoryTopK: 0,
    toggleLongTermMemory: () => undefined,
    toggleAutoSend: () => undefined,
    toggleShortTermMemory: () => undefined,
    setShortTermMemoryCount: () => undefined,
    setLongTermMemoryTopK: () => undefined,
  }),
}));

const mountedRoots: ReturnType<typeof createRoot>[] = [];

describe('useSettingScreenStateCore domain provider priority', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    testEmbeddingAvailableProviders = [];
    for (const providerId of Object.keys(testByokSummaries)) {
      delete testByokSummaries[providerId];
    }
    for (const providerId of Object.keys(testSelectedKeyIdByAiProvider)) {
      delete testSelectedKeyIdByAiProvider[providerId];
    }
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
    resetSttCredentialRuntimeForStories();
    resetNotificationRuntimeForStories();
    validateProviderMock.mockClear();
    handleValidateOllamaMock.mockClear();
    validateOllamaModelMock.mockClear();
    validateSttProviderByIdMock.mockClear();
    revalidateModelProviderMock.mockClear();
    handleAvailableProviderRemoveMock.mockReset();
    handleSttRemoveMock.mockReset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses the clicked Tencent realtime Service when the next STT route is resolved', async () => {
    const previousApp = (window as any).App;
    /** 中文：测试设置页已经验证并发布的 Tencent 持续识别完整绑定。 */
    const tencentRealtimeBindingId = createCapabilityBindingId({
      domain: 'stt',
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      source: 'byok',
      secretsProfileId: 'test-tencent',
      credentialId: 'test-credential',
    });
    useSettingsStore.setState(state => ({
      ...state,
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        stt: ['macos', 'tencent-asr'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        stt: {
          ...state.providerSourceByDomain.stt,
          'tencent-asr': 'byok',
        },
      },
      selectedServiceByDomain: {
        ...state.selectedServiceByDomain,
        stt: {
          ...state.selectedServiceByDomain.stt,
          'tencent-asr': 'tencent-sentence',
        },
      },
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [tencentRealtimeBindingId]: {
          /** 中文：绑定属于 STT 能力域。 */
          bindingId: tencentRealtimeBindingId,
          /** 中文：绑定指向 Tencent ASR Provider。 */
          domain: 'stt',
          providerId: 'tencent-asr',
          /** 中文：绑定指向用户选择的持续识别 Service。 */
          serviceId: 'tencent-realtime',
          /** 中文：测试使用用户自有 BYOK 凭据。 */
          source: 'byok',
          secretsProfileId: 'test-tencent',
          credentialId: 'test-credential',
          /** 中文：只有验证通过的 Binding 才能成为正式选择。 */
          validation: 'valid',
        },
      },
      /** 中文：旧全局凭据故意放入不同值，禁止它覆盖 Binding 精确档案。 */
      tencentAsrAppId: 'stale-app-id',
      tencentAsrSecretId: 'stale-secret-id',
      tencentAsrSecretKey: 'stale-secret-key',
    }));
    cacheValidatedSttCredentialSnapshot({
      /** 中文：缓存归属 Tencent ASR Provider。 */
      providerId: 'tencent-asr',
      /** 中文：必须与完整 Binding 的凭据档案 ID 一致。 */
      secretsProfileId: 'test-tencent',
      /** 中文：必须与完整 Binding 的具体凭据 ID 一致。 */
      credentialId: 'test-credential',
      /** 中文：模拟该凭据档案已由安全存储恢复的真实运行配置。 */
      config: {
        appId: '1234567890',
        secretId: 'secret-id',
        secretKey: 'secret-key',
      },
    });
    (window as any).App = {
      ...previousApp,
      capabilities: {
        getSnapshot: () => ({
          providersByDomain: { ai: [], embedding: [], ocr: [] },
          sttServiceKeys: [
            'tencent-asr:tencent-sentence',
            'tencent-asr:tencent-realtime',
          ],
        }),
      },
    };

    let onSttServiceChange:
      | ((providerId: 'tencent-asr', serviceId: string, source?: 'byok' | 'server', bindingId?: string) => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onSttServiceChange = viewModel.onSttServiceChange as
          | typeof onSttServiceChange
          | undefined;
      }, [viewModel]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    await act(async () => {
      onSttServiceChange?.(
        'tencent-asr',
        'tencent-realtime',
        'byok',
        tencentRealtimeBindingId
      );
      await Promise.resolve();
    });

    expect(useSettingsStore.getState().selectedServiceByDomain.stt).toMatchObject(
      { 'tencent-asr': 'tencent-realtime' }
    );
    expect(
      getSelectedSttCapabilityRoute(STT_LIVE_CAPABILITY_REQUIREMENT)
    ).toMatchObject({
      providerId: 'tencent-asr',
      serviceId: 'tencent-realtime',
      executionKind: 'streaming',
      providerConfig: { appId: '1234567890' },
    });

    (window as any).App = previousApp;
  });

  it('切换 AI Provider 后 UI、请求路由和账户记忆都使用新的正式选择', async () => {
    let displayedAiProvider: string | null = null;
    let onAiProviderChange:
      | ((providerId: 'openai' | 'ollama' | 'claude' | 'volcengine' | 'aliyun') => void)
      | null = null;
    const previousApp = (window as any).App;
    const aiBinding = {
      /** 中文：测试账户已经迁移出的正式 AI Binding。 */
      bindingId: 'ai:openai:llm:byok:default:gpt-4o-mini',
      domain: 'ai' as const,
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok' as const,
      secretsProfileId: 'default',
      credentialId: 'openai-key',
      modelId: 'gpt-4o-mini',
      validation: 'valid' as const,
    };
    const nextAiBinding = {
      /** 中文：被现有 AI 卡片选择的新 Provider 正式 Binding。 */
      bindingId: 'ai:aliyun:llm:server:qwen-plus',
      domain: 'ai' as const,
      providerId: 'aliyun' as const,
      serviceId: 'llm',
      source: 'server' as const,
      modelId: 'qwen-plus',
      validation: 'valid' as const,
    };
    useSettingsStore.setState(state => ({
      ...state,
      aiAvailableProviders: ['openai', 'aliyun'],
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        ai: ['openai', 'aliyun'],
      },
      serverManagedProvidersByDomain: {
        ...state.serverManagedProvidersByDomain,
        ai: ['aliyun'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          openai: 'byok',
          aliyun: 'server',
        },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...state.selectedModelByDomain.ai,
          openai: 'gpt-4o-mini',
          aliyun: 'qwen-plus',
        },
      },
      /** 中文：按 AI 域和实际来源保存已验证模型，供正式选择事务校验。 */
      capabilityModelCatalogs: {
        ...state.capabilityModelCatalogs,
        ai: {
          ...state.capabilityModelCatalogs.ai,
          openai: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'default',
                credentialId: 'openai-key',
              })]: ['gpt-4o-mini'],
            },
          },
          aliyun: { server: ['qwen-plus'] },
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        openai: {
          ...state.providerConfigs.openai,
          model: 'gpt-4o-mini',
        },
        aliyun: {
          ...state.providerConfigs.aliyun,
          model: 'qwen-plus',
        },
      },
      /** 中文：模拟已验证的两个能力绑定，当前正式选择仍是 OpenAI。 */
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [aiBinding.bindingId]: aiBinding,
        [nextAiBinding.bindingId]: nextAiBinding,
      },
      /** 中文：运行时只从正式 Selection 读取账户记忆，不再从旧镜像猜路由。 */
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: aiBinding.bindingId,
          modelId: aiBinding.modelId,
        },
      },
    }));
    (window as any).App = {
      ...((window as any).App ?? {}),
      auth: {
        ...((window as any).App?.auth ?? {}),
        getSessionSnapshot: async () => ({
          status: 'authenticated',
          userId: 'user_1',
          sessionId: 'session_1',
          deviceId: 'device_1',
          accessTokenExpiresAt: 1_700_000_000_000,
          lastAuthAt: 1_699_000_000_000,
        }),
      },
    };

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onAiProviderChange = viewModel.onAiProviderChange as (
          providerId:
            | 'openai'
            | 'ollama'
            | 'claude'
            | 'volcengine'
            | 'aliyun'
        ) => void;
        displayedAiProvider = viewModel.activeAiProvider ?? null;
      }, [viewModel.activeAiProvider, viewModel.onAiProviderChange]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(onAiProviderChange).not.toBeNull();
    await act(async () => {
      onAiProviderChange?.('aliyun');
      await Promise.resolve();
    });

    const settings = useSettingsStore.getState();
    expect(displayedAiProvider).toBe('aliyun');
    const selection = settings.capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      providerId: 'aliyun',
      source: 'server',
      modelId: 'qwen-plus',
    });
    expect(
      resolveAiTaskRoute({ snapshot: settings, taskType: 'interview-answer' })
    ).toMatchObject({
      providerId: 'aliyun',
      providerSource: 'server',
    });
    expect(
      resolveAiTaskRoute({
        snapshot: {
          ...settings,
        },
        taskType: 'interview-answer',
      })
    ).toMatchObject({ providerId: 'aliyun', providerSource: 'server' });
    expect(settings.domainLastAuthenticatedSelectionByUser.user_1?.ai).toMatchObject({
      provider: 'aliyun',
      source: 'server',
      model: 'qwen-plus',
    });
    (window as any).App = previousApp;
  });

  it('route selection callback uses the latest formal Binding after rerender', async () => {
    const previousApp = (window as any).App;
    (window as any).App = {
      ...previousApp,
      byokSecrets: {
        ...previousApp?.byokSecrets,
        getLastUsedCredentialId: async () => 'aliyun-byok-key',
      },
    };

    const initialBinding = createCapabilityBinding({
      /** 中文：页面首次挂载时的正式 AI 路由。 */
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'openai-key',
      modelId: 'gpt-4o-mini',
      validation: 'valid',
    });
    const currentServerBinding = createCapabilityBinding({
      /** 中文：外部 Store 更新后当前正式选择的 Server 路由。 */
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'server',
      modelId: 'qwen-plus',
      validation: 'valid',
    });

    useSettingsStore.setState(state => ({
      ...state,
      aiAvailableProviders: ['openai', 'aliyun'],
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        ai: ['openai', 'aliyun'],
      },
      serverManagedProvidersByDomain: {
        ...state.serverManagedProvidersByDomain,
        ai: ['aliyun'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          openai: 'byok',
          /** 中文：旧来源偏好与当前正式 Server Binding 故意不同。 */
          aliyun: 'byok',
        },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: {
          ...state.selectedModelByDomain.ai,
          openai: 'gpt-4o-mini',
          aliyun: 'qwen-turbo',
        },
      },
      capabilityModelCatalogs: {
        ...state.capabilityModelCatalogs,
        ai: {
          ...state.capabilityModelCatalogs.ai,
          openai: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'default',
                credentialId: 'openai-key',
              })]: ['gpt-4o-mini'],
            },
          },
          aliyun: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'default',
                credentialId: 'aliyun-byok-key',
              })]: ['qwen-turbo'],
            },
            server: ['qwen-plus'],
          },
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        openai: { ...state.providerConfigs.openai, model: 'gpt-4o-mini' },
        aliyun: { ...state.providerConfigs.aliyun, model: 'qwen-turbo' },
      },
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [initialBinding.bindingId]: initialBinding,
        [currentServerBinding.bindingId]: currentServerBinding,
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: initialBinding.bindingId,
          modelId: initialBinding.modelId,
        },
      },
    }));

    let onAiProviderChange:
      | ((providerId: AiProviderId) => void | Promise<void>)
      | undefined;
    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onAiProviderChange = viewModel.onAiProviderChange as
          | typeof onAiProviderChange
          | undefined;
      }, [viewModel.activeAiProvider, viewModel.onAiProviderChange]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    try {
      await act(async () => {
        root.render(<HookHost />);
        await Promise.resolve();
      });

      await act(async () => {
        useSettingsStore.getState().setCapabilityRoute(currentServerBinding);
        useSettingsStore.setState(state => ({
          ...state,
          providerSourceByDomain: {
            ...state.providerSourceByDomain,
            ai: {
              ...state.providerSourceByDomain.ai,
              /** 中文：旧来源投影残留 BYOK，正式 Server Binding 必须优先。 */
              aliyun: 'byok',
            },
          },
        }));
        await Promise.resolve();
      });

      expect(onAiProviderChange).toBeDefined();
      await act(async () => {
        await onAiProviderChange?.('aliyun');
        await Promise.resolve();
      });

      const settings = useSettingsStore.getState();
      const selection = settings.capabilitySelectionByDomain.ai;
      const activeBinding = selection
        ? settings.capabilityBindingsById[selection.bindingId]
        : undefined;
      expect(activeBinding).toEqual(currentServerBinding);
    } finally {
      (window as any).App = previousApp;
    }
  });

  it('clears formal task bindings when the selected AI Provider changes', async () => {
    let onAiProviderChange:
      | ((providerId: 'openai' | 'ollama' | 'claude' | 'volcengine' | 'aliyun') => void)
      | null = null;
    const currentAiBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'server',
      modelId: 'openai-model',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(currentAiBinding);
    useSettingsStore
      .getState()
      .setAiTaskCapabilityModel('replay-card-review', 'review-model');
    useSettingsStore
      .getState()
      .setAiTaskCapabilityModel('replay-session-review', 'session-model');
    useSettingsStore.setState(state => ({
      ...state,
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        ai: ['openai', 'ollama'],
      },
      serverManagedProvidersByDomain: {
        ...state.serverManagedProvidersByDomain,
        ai: ['ollama'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          ollama: 'server',
        },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: { ...state.selectedModelByDomain.ai, ollama: 'ollama-model' },
      },
      capabilityModelCatalogs: {
        ...state.capabilityModelCatalogs,
        ai: {
          ...state.capabilityModelCatalogs.ai,
          ollama: { server: ['ollama-model'] },
        },
      },
    }));

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onAiProviderChange = viewModel.onAiProviderChange as (
          providerId:
            | 'openai'
            | 'ollama'
            | 'claude'
            | 'volcengine'
            | 'aliyun'
        ) => void;
      }, [viewModel.onAiProviderChange]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(onAiProviderChange).not.toBeNull();
    await act(async () => {
      onAiProviderChange?.('ollama');
      await Promise.resolve();
    });

    expect(useSettingsStore.getState().capabilitySelectionByTask).toEqual({});
  });

  it('exposes provider health and revalidate callbacks through view model', async () => {
    /** 中文：重验入口必须基于当前已选中的 Embedding BYOK Binding。 */
    const embeddingBinding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'openai-embedding',
      source: 'byok',
      secretsProfileId: 'profile-embedding',
      credentialId: 'embedding-key',
      modelId: 'text-embedding-3-small',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(embeddingBinding);
    useSettingsStore.setState(state => ({
      ...state,
      providerHealthByDomain: {
        ...state.providerHealthByDomain,
        ai: {
          ...state.providerHealthByDomain.ai,
          ollama: {
            status: 'invalid',
            code: 'catalog_empty',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
        embedding: {
          ...state.providerHealthByDomain.embedding,
          openai: {
            status: 'invalid',
            code: 'model_unavailable',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
        stt: {
          ...state.providerHealthByDomain.stt,
          'tencent-asr': {
            status: 'invalid',
            code: 'credentials_missing',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
    }));

    let observedHealth:
      | ReturnType<typeof useSettingScreenStateCore>['aiProviderHealth']
      | undefined;
    let onAiProviderRevalidate:
      | ((providerId: 'openai' | 'ollama' | 'claude' | 'volcengine' | 'aliyun') => void)
      | undefined;
    let onEmbeddingProviderRevalidate:
      | ((providerId: 'openai' | 'ollama' | 'aliyun') => void)
      | undefined;
    let onSttProviderRevalidate:
      | ((providerId: 'macos' | 'openai' | 'tencent-asr') => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        observedHealth = viewModel.aiProviderHealth;
        onAiProviderRevalidate = viewModel.onAiProviderRevalidate as
          | typeof onAiProviderRevalidate
          | undefined;
        onEmbeddingProviderRevalidate =
          viewModel.onEmbeddingProviderRevalidate as
            | typeof onEmbeddingProviderRevalidate
            | undefined;
        onSttProviderRevalidate = viewModel.onSttProviderRevalidate as
          | typeof onSttProviderRevalidate
          | undefined;
      }, [viewModel]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(observedHealth?.ollama?.status).toBe('invalid');

    await act(async () => {
      onAiProviderRevalidate?.('ollama');
      onEmbeddingProviderRevalidate?.('openai');
      onSttProviderRevalidate?.('tencent-asr');
      await Promise.resolve();
    });

    expect(revalidateModelProviderMock).toHaveBeenCalledWith('ollama', expect.objectContaining({ domain: 'ai', providerId: 'ollama' }));
    expect(validateProviderMock).not.toHaveBeenCalledWith('ollama');
    expect(revalidateModelProviderMock).toHaveBeenCalledWith('openai', expect.objectContaining({ domain: 'embedding', providerId: 'openai' }));
    expect(validateProviderMock).not.toHaveBeenCalledWith('openai');
    expect(validateSttProviderByIdMock).toHaveBeenCalledWith('tencent-asr');
  });

  it.each(['model_unavailable', 'validation_failed'] as const)('Embedding 重验 %s 时保留 Binding 并更新独立失败原因', async status => {
    /** 中文：模拟用户当前明确选中的 BYOK Embedding 服务及其模型。 */
    const binding = createCapabilityBinding({
      domain: 'embedding',
      providerId: 'openai',
      serviceId: 'openai-embedding',
      source: 'byok',
      secretsProfileId: 'profile-embedding',
      credentialId: 'embedding-key',
      modelId: 'text-embedding-3-small',
      validation: 'valid',
    });
    useSettingsStore.getState().setCapabilityRoute(binding);
    revalidateModelProviderMock.mockResolvedValueOnce({
      status,
    });
    const aiHealthBefore = useSettingsStore.getState().providerHealthByDomain.ai;

    let onEmbeddingProviderRevalidate:
      | ((providerId: 'openai') => void)
      | undefined;
    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onEmbeddingProviderRevalidate =
          viewModel.onEmbeddingProviderRevalidate as
            | typeof onEmbeddingProviderRevalidate
            | undefined;
      }, [viewModel]);
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });
    await act(async () => {
      onEmbeddingProviderRevalidate?.('openai');
      await new Promise(resolve => setTimeout(resolve, 0));
    });

    const state = useSettingsStore.getState();
    expect(revalidateModelProviderMock).toHaveBeenCalledWith('openai', expect.objectContaining({ domain: 'embedding', providerId: 'openai' }));
    expect(state.capabilitySelectionByDomain.embedding?.bindingId).toBe(
      binding.bindingId
    );
    expect(state.providerHealthByDomain.embedding.openai).toMatchObject({
      status: 'invalid',
      code: status,
      source: 'byok',
      canRevalidate: true,
    });
    expect(state.providerHealthByDomain.ai).toEqual(aiHealthBefore);
  });

  it('clears invalid ollama health after dedicated revalidate succeeds', async () => {
    useSettingsStore.setState(state => ({
      ...state,
      aiAvailableProviders: ['ollama'],
      providerHealthByDomain: {
        ...state.providerHealthByDomain,
        ai: {
          ...state.providerHealthByDomain.ai,
          ollama: {
            status: 'invalid',
            code: 'validation_required',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
    }));
    revalidateModelProviderMock.mockImplementationOnce(async () => {
      useSettingsStore
        .getState()
        .setCapabilityModelCatalog('ai', 'ollama', 'byok', ['llama3.1'], {
          secretsProfileId: 'default',
          credentialId: 'ollama-key',
        });
      return { status: 'valid' };
    });

    let observedHealth: unknown = 'initial';
    let onAiProviderRevalidate:
      | ((providerId: 'openai' | 'ollama' | 'claude' | 'volcengine' | 'aliyun') => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        observedHealth = viewModel.aiProviderHealth?.ollama ?? null;
        onAiProviderRevalidate = viewModel.onAiProviderRevalidate as
          | typeof onAiProviderRevalidate
          | undefined;
      }, [viewModel]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(observedHealth).toMatchObject({ status: 'invalid' });

    await act(async () => {
      onAiProviderRevalidate?.('ollama');
      await Promise.resolve();
    });

    expect(revalidateModelProviderMock).toHaveBeenCalledWith('ollama', expect.objectContaining({ domain: 'ai' }));
    expect(observedHealth).toMatchObject({ status: 'valid' });
  });

  it('repairs a local-only STT selection without credential validation', async () => {
    useSettingsStore.setState(state => ({
      ...state,
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        stt: ['local-sherpa-onnx'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        stt: {
          ...state.providerSourceByDomain.stt,
          // 中文：模拟旧状态把本地模型错误记成 BYOK 来源。
          'local-sherpa-onnx': 'byok',
        },
      },
      providerHealthByDomain: {
        ...state.providerHealthByDomain,
        stt: {
          ...state.providerHealthByDomain.stt,
          'local-sherpa-onnx': {
            status: 'invalid',
            code: 'validation_required',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
    }));

    let onSttProviderRevalidate:
      | ((providerId: 'local-sherpa-onnx') => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onSttProviderRevalidate = viewModel.onSttProviderRevalidate as
          | typeof onSttProviderRevalidate
          | undefined;
      }, [viewModel]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    await act(async () => {
      onSttProviderRevalidate?.('local-sherpa-onnx');
      await Promise.resolve();
    });

    expect(validateSttProviderByIdMock).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().providerSourceByDomain.stt).toMatchObject(
      // 中文：本地重新验证只更新健康状态，不再写入旧的 Provider 来源镜像。
      { 'local-sherpa-onnx': 'byok' }
    );
    expect(
      useSettingsStore.getState().providerHealthByDomain.stt[
        'local-sherpa-onnx'
      ]
    ).toMatchObject({ status: 'valid', source: 'local' });
  });

  it('clears ai selection and invalid health from view model after delete callback', async () => {
    const aiBindingId = 'ai:ollama:llm:byok:default:llama3.1';
    useSettingsStore.setState(state => ({
      ...state,
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [aiBindingId]: {
          /** 中文：删除测试展示正式 AI 选择，不依赖旧 Provider 镜像。 */
          bindingId: aiBindingId,
          domain: 'ai',
          providerId: 'ollama',
          serviceId: 'llm',
          source: 'byok',
          secretsProfileId: 'default',
          /** 中文：正式 BYOK Binding 必须冻结具体安全凭据 ID。 */
          credentialId: 'ollama-key',
          modelId: 'llama3.1',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: aiBindingId,
          modelId: 'llama3.1',
        },
      },
      providerHealthByDomain: {
        ...state.providerHealthByDomain,
        ai: {
          ...state.providerHealthByDomain.ai,
          ollama: {
            status: 'invalid',
            code: 'catalog_empty',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
    }));
    handleAvailableProviderRemoveMock.mockImplementation(() => {
      useSettingsStore.setState(state => ({
        ...state,
        providerHealthByDomain: {
          ...state.providerHealthByDomain,
          ai: {},
        },
      }));
      useSettingsStore.getState().clearCapabilitySelection('ai');
    });

    let observedAiProvider: string | null = 'initial';
    let observedAiHealth: unknown = 'initial';
    let onAvailableProviderRemove:
      | ((providerId: 'openai' | 'ollama' | 'claude' | 'volcengine' | 'aliyun') => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        observedAiProvider = viewModel.activeAiProvider;
        observedAiHealth = viewModel.aiProviderHealth?.ollama ?? null;
        onAvailableProviderRemove = viewModel.onAvailableProviderRemove as
          | typeof onAvailableProviderRemove
          | undefined;
      }, [
        viewModel.activeAiProvider,
        viewModel.aiProviderHealth,
        viewModel.onAvailableProviderRemove,
      ]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(observedAiProvider).toBe('ollama');
    expect(observedAiHealth).toMatchObject({ status: 'invalid' });

    await act(async () => {
      onAvailableProviderRemove?.('ollama');
      await Promise.resolve();
    });

    expect(handleAvailableProviderRemoveMock).toHaveBeenCalledWith('ollama');
    expect(observedAiProvider).toBeNull();
    expect(observedAiHealth).toBeNull();
  });

  it('clears stt selection and invalid health from view model after delete callback', async () => {
    useSettingsStore.setState(state => ({
      ...state,
      providerHealthByDomain: {
        ...state.providerHealthByDomain,
        stt: {
          ...state.providerHealthByDomain.stt,
          'tencent-asr': {
            status: 'invalid',
            code: 'credentials_missing',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
    }));
    handleSttRemoveMock.mockImplementation(() => {
      useSettingsStore.setState(state => ({
        ...state,
        providerHealthByDomain: {
          ...state.providerHealthByDomain,
          stt: {},
        },
      }));
    });

    let observedSttHealth: unknown = 'initial';
    let onSttProviderRemove:
      | ((
          providerId: 'macos' | 'openai' | 'tencent-asr',
          serviceId: string
        ) => void | Promise<void>)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        observedSttHealth = viewModel.sttProviderHealth?.['tencent-asr'] ?? null;
        onSttProviderRemove = viewModel.onSttProviderRemove as
          | typeof onSttProviderRemove
          | undefined;
      }, [
        viewModel.sttProviderHealth,
        viewModel.onSttProviderRemove,
      ]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(observedSttHealth).toMatchObject({ status: 'invalid' });

    await act(async () => {
      await onSttProviderRemove?.('tencent-asr', 'tencent-sentence');
      await Promise.resolve();
    });

    expect(handleSttRemoveMock).toHaveBeenCalledWith(
      'tencent-asr',
      'tencent-sentence'
    );
    expect(observedSttHealth).toBeNull();
  });

  it('clears embedding selection and invalid health from view model after delete callback', async () => {
    handleAvailableProviderRemoveMock.mockImplementation(() => {
      useSettingsStore.setState(state => ({
        ...state,
        providerHealthByDomain: {
          ...state.providerHealthByDomain,
          embedding: {},
        },
      }));
      // 中文：删除能力时必须同时清理正式 Selection，避免只清空旧 Provider 镜像。
      useSettingsStore.getState().clearCapabilitySelection('embedding');
    });

    const embeddingBindingId = 'embedding:openai:embedding:byok:default';
    useSettingsStore.setState(state => ({
      ...state,
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        embedding: ['openai'],
      },
      providerHealthByDomain: {
        ...state.providerHealthByDomain,
        embedding: {
          ...state.providerHealthByDomain.embedding,
          openai: {
            status: 'invalid',
            code: 'model_unavailable',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [embeddingBindingId]: {
          /** 中文：测试删除流程引用的正式 Embedding Binding。 */
          bindingId: embeddingBindingId,
          domain: 'embedding',
          providerId: 'openai',
          serviceId: 'embedding',
          source: 'byok',
          secretsProfileId: 'default',
          /** 中文：正式 BYOK Binding 必须冻结具体安全凭据 ID。 */
          credentialId: 'openai-key',
          validation: 'valid',
        },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        embedding: {
          domain: 'embedding',
          bindingId: embeddingBindingId,
        },
      },
    }));

    let observedEmbeddingProvider: string | null = 'initial';
    let observedEmbeddingHealth: unknown = 'initial';
    let onAvailableProviderRemove:
      | ((providerId: 'openai' | 'ollama' | 'claude' | 'volcengine' | 'aliyun') => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        observedEmbeddingProvider = viewModel.activeEmbeddingProvider;
        observedEmbeddingHealth = viewModel.embeddingProviderHealth?.openai ?? null;
        onAvailableProviderRemove = viewModel.onAvailableProviderRemove as
          | typeof onAvailableProviderRemove
          | undefined;
      }, [
        viewModel.activeEmbeddingProvider,
        viewModel.embeddingProviderHealth,
        viewModel.onAvailableProviderRemove,
      ]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    expect(observedEmbeddingProvider).toBe('openai');
    expect(observedEmbeddingHealth).toMatchObject({ status: 'invalid' });

    await act(async () => {
      onAvailableProviderRemove?.('openai');
      await Promise.resolve();
    });

    expect(handleAvailableProviderRemoveMock).toHaveBeenCalledWith('openai');
    expect(observedEmbeddingProvider).toBeNull();
    expect(observedEmbeddingHealth).toBeNull();
  });

  it('provider-card revalidation refreshes Ollama models without changing capability selections', async () => {
    const initialAiSelection =
      useSettingsStore.getState().capabilitySelectionByDomain.ai;
    const initialEmbeddingSelection =
      useSettingsStore.getState().capabilitySelectionByDomain.embedding;
    revalidateModelProviderMock.mockImplementationOnce(async () => {
      const models = ['llama3.1', 'embeddinggemma'];
      setTestByokModelCatalog('ai', 'ollama', models);
      setTestByokModelCatalog('embedding', 'ollama', models);
      return { status: 'valid' };
    });

    let onAiProviderRevalidate:
      | ((providerId: AiProviderId) => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onAiProviderRevalidate = viewModel.onAiProviderRevalidate;
      }, [viewModel]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    await act(async () => {
      onAiProviderRevalidate?.('ollama');
      await Promise.resolve();
    });

    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.ai
    ).toBe(initialAiSelection);
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.embedding
    ).toBe(initialEmbeddingSelection);
    expect(
      useSettingsStore.getState().capabilityModelCatalogs.ai?.ollama?.byok
    ).toEqual({
      [createCapabilityCredentialKey({
        secretsProfileId: 'default',
        credentialId: 'ollama-key',
      })]: ['llama3.1', 'embeddinggemma'],
    });
  });

  it('selects the first validated AI model through the formal selection path after BYOK save', async () => {
    vi.stubGlobal('App', {
      byokSecrets: {
        /** 中文：模拟验证保存后安全存储返回的最近凭据标识。 */
        getLastUsedCredentialId: vi.fn(async () => 'ollama-key'),
      },
    });
    const initialAiSelection =
      useSettingsStore.getState().capabilitySelectionByDomain.ai;
    useSettingsStore.setState(state => ({
      ...state,
      aiAvailableProviders: ['openai'],
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        ai: ['openai'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: {
          ...state.providerSourceByDomain.ai,
          openai: 'byok',
        },
      },
      capabilityModelCatalogs: {
        ...state.capabilityModelCatalogs,
        ai: {
          ...state.capabilityModelCatalogs.ai,
          ollama: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'default',
                credentialId: 'ollama-key',
              })]: [],
            },
          },
        },
      },
      providerConfigs: {
        ...state.providerConfigs,
        ollama: {
          ...state.providerConfigs.ollama,
          model: '',
        },
      },
    }));
    handleValidateOllamaMock.mockImplementation(async options => {
      const settings = useSettingsStore.getState();
      const persistMeta = (
        options as {
          persistMeta?: { credentialId?: string; secretsProfileId?: string };
        }
      ).persistMeta;
      const models = [
        'openbmb/minicpm5:latest',
        'embeddinggemma:latest',
        'existing-task-model',
      ];
      const credentialId = persistMeta?.credentialId ?? 'ollama-key';
      const profileId = persistMeta?.secretsProfileId ?? 'default';
      settings.setCapabilityModelCatalog(
        'ai',
        'ollama',
        'byok',
        models,
        { secretsProfileId: profileId, credentialId }
      );
      settings.setCapabilityModelCatalog(
        'embedding',
        'ollama',
        'byok',
        models,
        { secretsProfileId: profileId, credentialId }
      );
      settings.setDomainProviderSource('ai', 'ollama', 'byok');
      return { ok: true };
    });

    let onByokAddProviderChange:
      | ((providerId: ByokAddProviderId) => void)
      | undefined;
    let onByokAddFieldValueChange:
      | ((key: ByokAddFieldBindingKey, value: string) => void)
      | undefined;
    let onByokAddSubmit: (() => void | Promise<void>) | undefined;
    let displayedAiProvider: string | null = null;
    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onByokAddProviderChange = viewModel.onByokAddProviderChange;
        onByokAddFieldValueChange = viewModel.onByokAddFieldValueChange;
        onByokAddSubmit = viewModel.onByokAddSubmit;
        displayedAiProvider = viewModel.activeAiProvider ?? null;
      }, [
        viewModel.activeAiProvider,
        viewModel.onByokAddProviderChange,
        viewModel.onByokAddFieldValueChange,
        viewModel.onByokAddSubmit,
      ]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });
    const setCapabilityRoute = vi.spyOn(
      useSettingsStore.getState(),
      'setCapabilityRoute'
    );

    await act(async () => {
      onByokAddProviderChange?.('ollama');
      onByokAddFieldValueChange?.('ollama.apiKey', 'new-ollama-key');
      onByokAddFieldValueChange?.(
        'ollama.baseUrl',
        'http://127.0.0.1:11435'
      );
      await Promise.resolve();
    });
    handleValidateOllamaMock.mockResolvedValueOnce({
      ok: false,
    });
    await act(async () => {
      await onByokAddSubmit?.();
      await Promise.resolve();
    });
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.ai
    ).toBe(initialAiSelection);

    await act(async () => {
      await onByokAddSubmit?.();
      await Promise.resolve();
    });

    const selection = useSettingsStore.getState().capabilitySelectionByDomain.ai;
    const binding = selection
      ? useSettingsStore.getState().capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(handleValidateOllamaMock).toHaveBeenCalledTimes(2);
    expect(validateOllamaModelMock).toHaveBeenCalledTimes(1);
    expect(validateOllamaModelMock).toHaveBeenCalledWith(
      'openbmb/minicpm5:latest',
      {
        configOverride: {
          apiKey: 'new-ollama-key',
          baseUrl: 'http://127.0.0.1:11435',
        },
      }
    );
    expect(
      useSettingsStore.getState().capabilityModelCatalogs.ai?.ollama?.byok
    ).toEqual({
      [createCapabilityCredentialKey({
        secretsProfileId: 'default',
        credentialId: 'ollama-key',
      })]: [],
      [createCapabilityCredentialKey({
        secretsProfileId: 'default',
        credentialId: binding?.credentialId ?? '',
      })]: [
        'openbmb/minicpm5:latest',
        'embeddinggemma:latest',
        'existing-task-model',
      ],
    });
    expect(binding).toMatchObject({
      providerId: 'ollama',
      modelId: 'openbmb/minicpm5:latest',
      /** 中文：验证保存后默认激活必须通过正式路由冻结具体凭据 ID。 */
      credentialId: expect.any(String),
    });
    expect(displayedAiProvider).toBe('ollama');
    expect(setCapabilityRoute).toHaveBeenCalledOnce();

    const selectedRoute =
      useSettingsStore.getState().capabilitySelectionByDomain.ai;
    act(() => {
      useSettingsStore
        .getState()
        .setAiTaskCapabilityModel(
          'interview-context-resume',
          'existing-task-model'
        );
    });
    handleValidateOllamaMock.mockImplementationOnce(async () => {
      const settings = useSettingsStore.getState();
      const models = ['embeddinggemma:latest'];
      setTestByokModelCatalog('ai', 'ollama', models, 'ollama-key');
      setTestByokModelCatalog('embedding', 'ollama', models, 'ollama-key');
      settings.setDomainProviderSource('ai', 'ollama', 'byok');
      return { ok: true };
    });
    await act(async () => {
      await onByokAddSubmit?.();
      await Promise.resolve();
    });

    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai).toBe(
      selectedRoute
    );
    const taskSelection =
      useSettingsStore.getState().capabilitySelectionByTask[
        'interview-context-resume'
      ];
    expect(
      taskSelection
        ? useSettingsStore.getState().capabilityBindingsById[
            taskSelection.bindingId
          ]?.modelId
        : undefined
    ).toBe('existing-task-model');
    expect(setCapabilityRoute).toHaveBeenCalledOnce();
  });

  it('changing BYOK key uses the exact target Binding instead of inheriting the current key status', async () => {
    const keyABinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'key-a',
      modelId: 'gpt-4o',
      validation: 'valid',
    });
    const invalidKeyBBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'key-b',
      modelId: 'gpt-4o',
      validation: 'invalid',
      validationReason: 'validation_required',
    });
    const invalidKeyABinding = createCapabilityBinding({
      domain: 'ai',
      providerId: 'openai',
      serviceId: 'llm',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'key-a',
      modelId: 'gpt-4o',
      validation: 'invalid',
      validationReason: 'validation_required',
    });
    testByokSummaries.openai = [
      {
        credentialId: 'key-a',
        displayMask: '****a',
        createdAt: 1,
        updatedAt: 1,
        lastVerifiedAt: 1,
      },
      {
        credentialId: 'key-b',
        displayMask: '****b',
        createdAt: 2,
        updatedAt: 2,
        lastVerifiedAt: 2,
      },
      {
        credentialId: 'key-c',
        displayMask: '****c',
        createdAt: 3,
        updatedAt: 3,
        lastVerifiedAt: 3,
      },
    ];
    useSettingsStore.setState(state => ({
      ...state,
      byokActiveProfileId: 'default',
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [keyABinding.bindingId]: keyABinding,
        [invalidKeyBBinding.bindingId]: invalidKeyBBinding,
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: {
          domain: 'ai',
          bindingId: keyABinding.bindingId,
          modelId: 'gpt-4o',
        },
      },
    }));

    let observedViewModel: ReturnType<typeof useSettingScreenStateCore> | null =
      null;
    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        observedViewModel = viewModel;
      }, [viewModel]);
      return null;
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });
    await act(async () => {
      observedViewModel?.onAiByokKeySelect?.('openai', 'key-b');
      await Promise.resolve();
    });

    expect(useSettingsStore.getState().capabilitySelectionByDomain.ai).toEqual({
      domain: 'ai',
      bindingId: invalidKeyBBinding.bindingId,
      modelId: 'gpt-4o',
    });
    expect(
      useSettingsStore.getState().capabilityBindingsById[
        invalidKeyBBinding.bindingId
      ]
    ).toEqual(invalidKeyBBinding);

    await act(async () => {
      useSettingsStore.setState(state => ({
        ...state,
        capabilityBindingsById: {
          ...state.capabilityBindingsById,
          [invalidKeyABinding.bindingId]: invalidKeyABinding,
        },
        capabilitySelectionByDomain: {
          ...state.capabilitySelectionByDomain,
          ai: {
            domain: 'ai',
            bindingId: invalidKeyABinding.bindingId,
            modelId: 'gpt-4o',
          },
        },
      }));
      await Promise.resolve();
    });
    await act(async () => {
      observedViewModel?.onAiByokKeySelect?.('openai', 'key-c');
      await Promise.resolve();
    });

    const selection = useSettingsStore.getState().capabilitySelectionByDomain.ai;
    const selectedBinding = selection
      ? useSettingsStore.getState().capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(selectedBinding).toMatchObject({
      credentialId: 'key-c',
      validation: 'valid',
    });
    expect(selectedBinding?.validationReason).toBeUndefined();
  });

  it('manual provider revalidation refreshes credentials without selecting ai or embedding', async () => {
    testByokSummaries.aliyun = [{ credentialId: 'aliyun-key', displayMask: '****', createdAt: 1, updatedAt: 1 }];
    testSelectedKeyIdByAiProvider.aliyun = 'aliyun-key';
    useSettingsStore.setState(state => ({ aiAvailableProviders: ['aliyun'], selectedModelByDomain: { ...state.selectedModelByDomain, ai: { ...state.selectedModelByDomain.ai, aliyun: 'qwen-plus' } } }));
    const initialAiSelection =
      useSettingsStore.getState().capabilitySelectionByDomain.ai;
    const initialEmbeddingSelection =
      useSettingsStore.getState().capabilitySelectionByDomain.embedding;
    revalidateModelProviderMock.mockImplementationOnce(async (providerId?: unknown) => {
      if (providerId === 'aliyun') {
        const models = ['qwen-plus', 'text-embedding-v4'];
        useSettingsStore
          .getState()
          .setCapabilityModelCatalog('ai', 'aliyun', 'byok', models, {
            secretsProfileId: 'default',
            credentialId: 'aliyun-key',
          });
        useSettingsStore
          .getState()
          .setCapabilityModelCatalog('embedding', 'aliyun', 'byok', models, {
            secretsProfileId: 'default',
            credentialId: 'aliyun-key',
          });
      }
      return { status: 'valid' };
    });

    let onAiProviderRevalidate:
      | ((providerId: 'openai' | 'ollama' | 'claude' | 'volcengine' | 'aliyun') => void)
      | undefined;

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        onAiProviderRevalidate = viewModel.onAiProviderRevalidate as
          | typeof onAiProviderRevalidate
          | undefined;
      }, [viewModel]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    await act(async () => {
      onAiProviderRevalidate?.('aliyun');
      await Promise.resolve();
    });

    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.ai
    ).toBe(initialAiSelection);
    expect(
      useSettingsStore.getState().capabilitySelectionByDomain.embedding
    ).toBe(initialEmbeddingSelection);
    expect(
      useSettingsStore.getState().capabilityModelCatalogs.ai?.aliyun?.byok
    ).toEqual({
      [createCapabilityCredentialKey({
        secretsProfileId: 'default',
        credentialId: 'aliyun-key',
      })]: ['qwen-plus', 'text-embedding-v4'],
    });
    expect(Object.values(useSettingsStore.getState().capabilityBindingsById)).toContainEqual(expect.objectContaining({ domain: 'ai', providerId: 'aliyun', credentialId: 'aliyun-key', modelId: 'qwen-plus', validation: 'valid', lastVerifiedAt: expect.any(Number) }));
  });

  it('未选中卡片验证期间切换模型，旧结果不能覆盖新模型状态', async () => {
    testByokSummaries.aliyun = [{ credentialId: 'aliyun-key', displayMask: '****', createdAt: 1, updatedAt: 1 }];
    testSelectedKeyIdByAiProvider.aliyun = 'aliyun-key';
    useSettingsStore.setState(state => ({ aiAvailableProviders: ['aliyun'], selectedModelByDomain: { ...state.selectedModelByDomain, ai: { ...state.selectedModelByDomain.ai, aliyun: 'old-model' } } }));
    let finish: (value: { status: string }) => void = () => {};
    revalidateModelProviderMock.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    let verify: ((providerId: AiProviderId) => void | Promise<void>) | undefined;
    const HookHost = () => { verify = useSettingScreenStateCore().onAiProviderRevalidate; return null; };
    const root = createRoot(document.createElement('div')); mountedRoots.push(root);
    await act(async () => root.render(<HookHost />));
    let pending: void | Promise<void>;
    act(() => { pending = verify?.('aliyun'); });
    await act(async () => useSettingsStore.setState(state => ({ selectedModelByDomain: { ...state.selectedModelByDomain, ai: { ...state.selectedModelByDomain.ai, aliyun: 'new-model' } } })));
    await act(async () => { finish({ status: 'valid' }); await pending; });
    expect(useSettingsStore.getState().providerHealthByDomain.ai.aliyun).toBeUndefined();
  });

  // VERIFICATION TEST: Embedding providers don't have state drift
  // Issue: After logout, embedding model cards were reported to remain visible
  // Root cause analysis: Unlike AI providers (which had useState + useEffect sync),
  // embedding providers flow directly from store through pure functions without
  // internal React state. This test verifies the expected behavior.
  it('immediately reflects embeddingAvailableProviders when store changes', async () => {
    let observedEmbeddingProviders: string[] | null = null;

    // Set up store with embedding provider
    useSettingsStore.setState(state => ({
      ...state,
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        embedding: ['ollama'],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        embedding: {
          ...state.providerSourceByDomain.embedding,
          ollama: 'byok',
        },
      },
      lastValidatedAtByDomain: {
        ...state.lastValidatedAtByDomain,
        embedding: {
          ...state.lastValidatedAtByDomain.embedding,
          ollama: 1_700_000_000_000,
        },
      },
    }));

    // Set initial mutable state for mock
    testEmbeddingAvailableProviders = ['ollama'];

    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      useEffect(() => {
        observedEmbeddingProviders = viewModel.embeddingAvailableProviders;
      }, [viewModel.embeddingAvailableProviders]);
      return null;
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    // Initial mount with ollama embedding provider
    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });
    expect(observedEmbeddingProviders).toEqual(['ollama']);

    // Simulate logout: store changes to empty array
    // The embeddingAvailableProviders should immediately reflect this change
    act(() => {
      useSettingsStore.setState(state => ({
        ...state,
        availableProvidersByDomain: {
          ...state.availableProvidersByDomain,
          embedding: [],
        },
      }));
      testEmbeddingAvailableProviders = [];
    });

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });

    // Embedding uses pure passthrough from store (no internal React state),
    // so this should pass immediately without any fixes needed.
    expect(observedEmbeddingProviders).toEqual([]);
  });

  it('从设置页实际卡片选择后，请求路由使用同一 Provider 和凭据', async () => {
    const providerId = 'ollama';
    const credentialId = 'ollama-settings-key';
    const modelId = 'openbmb/minicpm5:latest';
    const credentialKey = createCapabilityCredentialKey({
      secretsProfileId: 'default',
      credentialId,
    });

    /** 中文：模拟安全凭据摘要已在设置页加载，并包含当前选中的 Ollama key。 */
    testByokSummaries.ollama = [
      {
        credentialId,
        displayMask: '****ollama',
        createdAt: 1,
        updatedAt: 1,
        lastVerifiedAt: 1,
      },
    ];
    testSelectedKeyIdByAiProvider.ollama = credentialId;
    useSettingsStore.setState(state => ({
      ...state,
      byokActiveProfileId: 'default',
      aiAvailableProviders: [providerId],
      availableProvidersByDomain: {
        ...state.availableProvidersByDomain,
        ai: [providerId],
      },
      serverManagedProvidersByDomain: {
        ...state.serverManagedProvidersByDomain,
        ai: [],
      },
      providerSourceByDomain: {
        ...state.providerSourceByDomain,
        ai: { ...state.providerSourceByDomain.ai, [providerId]: 'byok' },
      },
      selectedModelByDomain: {
        ...state.selectedModelByDomain,
        ai: { ...state.selectedModelByDomain.ai, [providerId]: modelId },
      },
      providerConfigs: {
        ...state.providerConfigs,
        ollama: { ...state.providerConfigs.ollama, model: modelId },
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        ai: undefined,
      },
      capabilityBindingsById: {},
      capabilityModelCatalogs: {
        ...state.capabilityModelCatalogs,
        ai: {
          ...state.capabilityModelCatalogs.ai,
          ollama: {
            byok: { [credentialKey]: [modelId] },
          },
        },
      },
    }));

    /** 中文：通过可变引用读取组件渲染后得到的正式设置视图模型。 */
    const observedViewModelRef: {
      current: ReturnType<typeof useSettingScreenStateCore> | null;
    } = { current: null };
    const HookHost = () => {
      const viewModel = useSettingScreenStateCore();
      observedViewModelRef.current = viewModel;
      return (
        <SettingsPageSections {...viewModel} activeSectionId="provider" />
      );
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mountedRoots.push(root);

    await act(async () => {
      root.render(<HookHost />);
      await Promise.resolve();
    });
    const selectButton = container.querySelector<HTMLElement>(
      `article[data-provider-id="${providerId}"]`
    );
    expect(selectButton).not.toBeNull();

    await act(async () => {
      selectButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await Promise.resolve();
    });

    const settings = useSettingsStore.getState();
    const selection = settings.capabilitySelectionByDomain.ai;
    const binding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    expect(binding).toMatchObject({
      domain: 'ai',
      providerId,
      source: 'byok',
      secretsProfileId: 'default',
      credentialId,
      modelId,
    });
    expect(
      resolveAiTaskRoute({ snapshot: settings, taskType: 'interview-answer' })
    ).toMatchObject({
      providerId,
      providerSource: 'byok',
      selectedModel: modelId,
    });
    expect(observedViewModelRef.current?.activeAiProvider).toBe(providerId);
    expect(
      container
        .querySelector<HTMLElement>(
          `article[data-provider-id="${providerId}"]`
        )
        ?.getAttribute('data-selected')
    ).toBe('true');
  });
});
