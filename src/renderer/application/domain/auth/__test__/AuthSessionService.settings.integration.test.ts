// Integration test for login-driven provider catalog sync into settings view models.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AuthFacade } from 'renderer/facade/domain/AuthFacade';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AiProviderId } from 'shared/ai/types';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import {
  getCapabilityModelCatalog,
  getCapabilityModelCatalogForBinding,
} from 'shared/capabilities/modelCatalog';
import { AuthSessionService } from '../AuthSessionService';
import {
  buildSettingScreenDerived,
} from 'renderer/features/settings/hooks/core/orchestrator/useSettingScreenStateDerived';

type TierPlanId = 'free' | 'pro' | 'max';

type TierCatalog = {
  defaultModel: string;
  allowedModels: string[];
};

const buildFacadeForTier = (input: {
  planId: TierPlanId;
  ai: TierCatalog;
  embedding: TierCatalog;
}): AuthFacade => ({
  loginPassword: vi.fn().mockResolvedValue({
    status: 'authenticated',
    userId: `user_${input.planId}`,
    sessionId: `session_${input.planId}`,
    deviceId: 'device_1',
    accessTokenExpiresAt: 1_700_000_000_000,
    lastAuthAt: 1_699_999_000_000,
  }),
  refreshSession: vi.fn().mockResolvedValue({
    status: 'authenticated',
    userId: `user_${input.planId}`,
    sessionId: `session_${input.planId}`,
    deviceId: 'device_1',
    accessTokenExpiresAt: 1_700_100_000_000,
    lastAuthAt: 1_700_000_000_000,
  }),
  logout: vi.fn().mockResolvedValue({ ok: true }),
  getProfile: vi.fn().mockResolvedValue({
    userId: `user_${input.planId}`,
    email: `${input.planId}@example.com`,
    planId: input.planId,
    isBanned: false,
    bannedAt: null,
    banReason: null,
    balance: 1000,
    recentLedger: [],
  }),
  getProviderCatalog: vi.fn().mockResolvedValue({
    sttProviders: ['tencent-asr'],
    aiProviders: ['aliyun'],
    aiProviderConfigs: {
      aliyun: {
        url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        defaultModel: input.ai.defaultModel,
        allowedModels: input.ai.allowedModels,
        reserveEstimate: {
          defaultAmount: 512,
          modelAmounts: {},
        },
        reservePolicy: {
          defaultOutputTokens: 800,
          modelOutputTokens: {},
        },
        dualChannelPricing: true,
      },
    },
    providersByDomain: {
      ai: {
        providers: ['aliyun'],
        serverManagedProviders: ['aliyun'],
        providerConfigs: {
          aliyun: {
            url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            defaultModel: input.ai.defaultModel,
            allowedModels: input.ai.allowedModels,
          },
        },
      },
      embedding: {
        providers: ['aliyun'],
        serverManagedProviders: ['aliyun'],
        providerConfigs: {
          aliyun: {
            url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
            defaultModel: input.embedding.defaultModel,
            allowedModels: input.embedding.allowedModels,
          },
        },
      },
      stt: {
        providers: ['tencent-asr'],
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
  }),
  getSessionSnapshot: vi.fn().mockResolvedValue({
    status: 'anonymous',
    userId: null,
    sessionId: null,
    deviceId: null,
    accessTokenExpiresAt: null,
    lastAuthAt: null,
  }),
  clearSession: vi.fn().mockResolvedValue(undefined),
  getSavedCredentials: vi.fn().mockResolvedValue(null),
  getRecentCredentials: vi.fn().mockResolvedValue([]),
});

const deriveAliyunModelsAfterLogin = async (input: {
  planId: TierPlanId;
  ai: TierCatalog;
  embedding: TierCatalog;
}) => {
  useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  const service = new AuthSessionService(buildFacadeForTier(input));
  await service.loginPassword({
    email: `${input.planId}@example.com`,
    password: 'pwd',
  });
  const settings = useSettingsStore.getState();
  const aiModelsFor = (providerId: AiProviderId) => {
    const source = settings.providerSourceByDomain.ai[providerId];
    if (source === 'server') {
      return getCapabilityModelCatalog({
        catalogs: settings.capabilityModelCatalogs,
        domain: 'ai',
        providerId,
        source,
      });
    }
    const selection = settings.capabilitySelectionByDomain.ai;
    const binding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    return source === 'byok' && binding?.providerId === providerId
      ? getCapabilityModelCatalogForBinding({
          catalogs: settings.capabilityModelCatalogs,
          binding,
        })
      : undefined;
  };
  const embeddingModelsFor = (providerId: EmbeddingProviderId) => {
    const source = settings.providerSourceByDomain.embedding[providerId];
    if (source === 'server') {
      return getCapabilityModelCatalog({
        catalogs: settings.capabilityModelCatalogs,
        domain: 'embedding',
        providerId,
        source,
      });
    }
    const selection = settings.capabilitySelectionByDomain.embedding;
    const binding = selection
      ? settings.capabilityBindingsById[selection.bindingId]
      : undefined;
    return source === 'byok' && binding?.providerId === providerId
      ? getCapabilityModelCatalogForBinding({
          catalogs: settings.capabilityModelCatalogs,
          binding,
        })
      : undefined;
  };
  const derived = buildSettingScreenDerived({
    providerConfigs: {
      openai: {
        availableModels: aiModelsFor('openai'),
        model: settings.providerConfigs.openai?.model ?? '',
      },
      claude: {
        model: settings.providerConfigs.claude?.model ?? '',
      },
      ollama: {
        availableModels: aiModelsFor('ollama'),
        model: settings.providerConfigs.ollama?.model ?? '',
      },
      aliyun: {
        availableModels: aiModelsFor('aliyun'),
        model: settings.providerConfigs.aliyun?.model ?? '',
      },
    } as Partial<Record<AiProviderId, { availableModels?: string[]; model: string }>>,
    embeddingProviderConfigs: {
      openai: {
        availableModels: embeddingModelsFor('openai'),
        model: settings.selectedModelByDomain.embedding.openai ?? '',
      },
      ollama: {
        availableModels: embeddingModelsFor('ollama'),
        model: settings.selectedModelByDomain.embedding.ollama ?? '',
      },
      aliyun: {
        availableModels: embeddingModelsFor('aliyun'),
        model: settings.selectedModelByDomain.embedding.aliyun ?? '',
      },
    },
    embeddingSelectedModelsByProvider: settings.selectedModelByDomain.embedding,
    /** 中文：设置页 Embedding Provider 从唯一正式 Selection/Binding 派生。 */
    embeddingProvider: (() => {
      const selection = settings.capabilitySelectionByDomain.embedding;
      return selection
        ? (settings.capabilityBindingsById[selection.bindingId]?.providerId as
            | EmbeddingProviderId
            | undefined) ?? null
        : null;
    })(),
    embeddingAvailableProviders:
      settings.availableProvidersByDomain.embedding as Array<'openai' | 'ollama' | 'aliyun'>,
  });
  return {
    settings,
    aiModels: derived.aiModelOptions.aliyun,
    embeddingModels: derived.embeddingModelOptions.aliyun,
  };
};

describe('AuthSessionService -> settings model rendering integration', () => {
  beforeEach(() => {
    useSettingsStore.setState({ ...DEFAULT_SETTINGS });
  });

  it('renders free tier aliyun models in settings after login', async () => {
    const result = await deriveAliyunModelsAfterLogin({
      planId: 'free',
      ai: {
        defaultModel: 'qwen-flash',
        allowedModels: ['qwen-flash', 'qwen3.5-flash'],
      },
      embedding: {
        defaultModel: 'text-embedding-v4',
        allowedModels: ['text-embedding-v4'],
      },
    });

    expect(result.settings.selectedModelByDomain.ai.aliyun).toBe('qwen-flash');
    expect(result.aiModels).toEqual(['qwen-flash', 'qwen3.5-flash']);
    expect(result.embeddingModels).toEqual(['text-embedding-v4']);
  });

  it('renders pro tier aliyun models in settings after login', async () => {
    const result = await deriveAliyunModelsAfterLogin({
      planId: 'pro',
      ai: {
        defaultModel: 'qwen3.5-plus',
        allowedModels: [
          'qwen-flash',
          'qwen3.5-flash',
          'qwen3.5-plus',
          'deepseek-v3.2',
        ],
      },
      embedding: {
        defaultModel: 'text-embedding-v4',
        allowedModels: ['text-embedding-v4'],
      },
    });

    expect(result.settings.selectedModelByDomain.ai.aliyun).toBe('qwen3.5-plus');
    expect(result.aiModels).toEqual([
      'qwen-flash',
      'qwen3.5-flash',
      'qwen3.5-plus',
      'deepseek-v3.2',
    ]);
    expect(result.embeddingModels).toEqual(['text-embedding-v4']);
  });

  it('renders max tier aliyun models in settings after login and excludes embedding model from text list', async () => {
    const result = await deriveAliyunModelsAfterLogin({
      planId: 'max',
      ai: {
        defaultModel: 'qwen3-max',
        allowedModels: [
          'qwen-flash',
          'qwen3.5-flash',
          'qwen3.5-plus',
          'deepseek-v3.2',
          'qwen3-max',
          'glm-5',
          'text-embedding-v4',
        ],
      },
      embedding: {
        defaultModel: 'text-embedding-v4',
        allowedModels: ['text-embedding-v4'],
      },
    });

    expect(result.settings.selectedModelByDomain.ai.aliyun).toBe('qwen3-max');
    expect(result.aiModels).toEqual([
      'qwen-flash',
      'qwen3.5-flash',
      'qwen3.5-plus',
      'deepseek-v3.2',
      'qwen3-max',
      'glm-5',
    ]);
    expect(result.embeddingModels).toEqual(['text-embedding-v4']);
  });

  it('keeps tier model catalog as progressive inclusion: free ⊂ pro ⊂ max', async () => {
    const free = await deriveAliyunModelsAfterLogin({
      planId: 'free',
      ai: {
        defaultModel: 'qwen-flash',
        allowedModels: ['qwen-flash', 'qwen3.5-flash'],
      },
      embedding: {
        defaultModel: 'text-embedding-v4',
        allowedModels: ['text-embedding-v4'],
      },
    });
    const pro = await deriveAliyunModelsAfterLogin({
      planId: 'pro',
      ai: {
        defaultModel: 'qwen3.5-plus',
        allowedModels: [
          'qwen-flash',
          'qwen3.5-flash',
          'qwen3.5-plus',
          'deepseek-v3.2',
        ],
      },
      embedding: {
        defaultModel: 'text-embedding-v4',
        allowedModels: ['text-embedding-v4'],
      },
    });
    const max = await deriveAliyunModelsAfterLogin({
      planId: 'max',
      ai: {
        defaultModel: 'qwen3-max',
        allowedModels: [
          'qwen-flash',
          'qwen3.5-flash',
          'qwen3.5-plus',
          'deepseek-v3.2',
          'qwen3-max',
          'glm-5',
        ],
      },
      embedding: {
        defaultModel: 'text-embedding-v4',
        allowedModels: ['text-embedding-v4'],
      },
    });

    for (const model of free.aiModels) {
      expect(pro.aiModels).toContain(model);
    }
    for (const model of pro.aiModels) {
      expect(max.aiModels).toContain(model);
    }
    expect(free.aiModels.length).toBeLessThan(pro.aiModels.length);
    expect(pro.aiModels.length).toBeLessThan(max.aiModels.length);
  });
});
