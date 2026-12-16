import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  createAuthSessionFacade as createFacade,
  resetSettingsBeforeEach,
  setTestCapabilityRoute,
} from './AuthSessionService.test-utils';
import { AuthSessionService } from '../AuthSessionService';
import { DEFAULT_SETTINGS } from 'renderer/store/settings/settingsStoreDefaults';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';

resetSettingsBeforeEach();

describe('AuthSessionService - embeddingDomain', () => {
  it('only syncs embedding-capable server providers into embedding domain', async () => {
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['ollama', 'aliyun', 'openai'],
      aiProviderConfigs: {
        aliyun: {
          url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
          defaultModel: 'qwen-flash',
          allowedModels: ['qwen-flash', 'qwen3.5-flash'],
          reserveEstimate: {
            defaultAmount: 768,
            modelAmounts: {
              'qwen-flash': 512,
              'qwen-max': 2048,
            },
          },
          reservePolicy: {
            defaultOutputTokens: 800,
            modelOutputTokens: {
              'qwen-flash': 600,
              'qwen3.5-flash': 700,
            },
          },
          dualChannelPricing: true,
        },
      },
      providersByDomain: {
        ai: {
          providers: ['ollama', 'aliyun', 'openai'],
          serverManagedProviders: ['ollama', 'aliyun', 'openai'],
          providerConfigs: {},
        },
        embedding: {
          providers: ['ollama', 'aliyun'],
          serverManagedProviders: ['ollama', 'aliyun'],
          providerConfigs: {},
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
    });
    const service = new AuthSessionService(facade);

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    const settings = useSettingsStore.getState();
    expect(settings.aiAvailableProviders).toEqual(
      expect.arrayContaining(['ollama', 'aliyun'])
    );
    expect(settings.aiServerManagedProviders).toEqual(['ollama', 'aliyun']);
    expect(settings.aiServerManagedProviders).not.toContain('openai');
    expect(settings.serverManagedProvidersByDomain.embedding).toEqual(
      expect.arrayContaining(['ollama', 'aliyun'])
    );
    expect(settings.availableProvidersByDomain.embedding).toEqual(
      expect.arrayContaining(['ollama', 'aliyun'])
    );
    // 中文：目录同步只发布能力可用性，不应在没有用户选择时生成活动路由。
    expect(settings.capabilitySelectionByDomain.embedding).toBeUndefined();
    expect(useSettingsStore.getState()).toMatchObject({
      aiServerReserveEstimates: {
        aliyun: {
          defaultAmount: 768,
          modelAmounts: {
            'qwen-flash': 512,
            'qwen-max': 2048,
          },
        },
      },
      aiServerReservePolicies: {
        aliyun: {
          defaultOutputTokens: 800,
          modelOutputTokens: {
            'qwen-flash': 600,
            'qwen3.5-flash': 700,
          },
        },
      },
      aiServerDualChannelPricingProviders: ['aliyun'],
      capabilityModelCatalogs: {
        ai: {
          aliyun: {
            server: ['qwen-flash', 'qwen3.5-flash'],
          },
        },
      },
      providerConfigs: {
        aliyun: {
          model: 'qwen-flash',
        },
      },
    });
  });

  it('syncs embedding server provider from domain catalog even when aiProviders is empty', async () => {
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: [],
      aiProviderConfigs: {},
      providersByDomain: {
        ai: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
        embedding: {
          providers: ['aliyun'],
          serverManagedProviders: ['aliyun'],
          providerConfigs: {
            aliyun: {
              url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
              defaultModel: 'text-embedding-v4',
              allowedModels: ['text-embedding-v4'],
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
    });
    const service = new AuthSessionService(facade);

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    const settings = useSettingsStore.getState();
    expect(settings.aiAvailableProviders).toEqual([]);
    expect(settings.serverManagedProvidersByDomain.embedding).toEqual(['aliyun']);
    expect(settings.availableProvidersByDomain.embedding).toEqual(['aliyun']);
    expect(settings.providerSourceByDomain.embedding.aliyun).toBe('server');
    expect(settings.capabilityModelCatalogs.embedding?.aliyun?.server).toEqual([
      'text-embedding-v4',
    ]);
    expect(settings.selectedModelByDomain.embedding.aliyun).toBe(
      'text-embedding-v4'
    );
    expect(settings.selectedModelByDomain.embedding.aliyun).toBe(
      'text-embedding-v4'
    );
  });

  it('preserves embedding domain-selected provider/model during catalog sync', async () => {
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          aliyun: 'text-embedding-v4',
        },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        embedding: [],
      },
    });
    setTestCapabilityRoute({
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'server',
      modelId: 'text-embedding-v4',
    });
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: [],
      aiProviderConfigs: {},
      providersByDomain: {
        ai: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
        embedding: {
          providers: ['openai', 'aliyun'],
          serverManagedProviders: ['openai', 'aliyun'],
          providerConfigs: {
            openai: {
              defaultModel: 'text-embedding-3-small',
              allowedModels: ['text-embedding-3-small'],
            },
            aliyun: {
              defaultModel: 'text-embedding-v4',
              allowedModels: ['text-embedding-v4'],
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
    });
    const service = new AuthSessionService(facade);

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    const settings = useSettingsStore.getState();
    const selection = settings.capabilitySelectionByDomain.embedding;
    expect(
      selection
        ? settings.capabilityBindingsById[selection.bindingId]?.providerId
        : undefined
    ).toBe('aliyun');
    expect(settings.selectedModelByDomain.embedding.aliyun).toBe(
      'text-embedding-v4'
    );
  });

  it('does not fallback to legacy embedding provider when domain selection is missing', async () => {
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...DEFAULT_SETTINGS.selectedModelByDomain,
        embedding: {
          ...DEFAULT_SETTINGS.selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
          aliyun: 'text-embedding-v4',
        },
      },
      availableProvidersByDomain: {
        ...DEFAULT_SETTINGS.availableProvidersByDomain,
        embedding: [],
      },
    });
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: [],
      aiProviderConfigs: {},
      providersByDomain: {
        ai: {
          providers: [],
          serverManagedProviders: [],
          providerConfigs: {},
        },
        embedding: {
          providers: ['ollama', 'aliyun'],
          serverManagedProviders: [],
          providerConfigs: {
            ollama: {
              defaultModel: 'embeddinggemma',
              allowedModels: ['embeddinggemma'],
            },
            aliyun: {
              defaultModel: 'text-embedding-v4',
              allowedModels: ['text-embedding-v4'],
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
    });
    const service = new AuthSessionService(facade);

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });

    const settings = useSettingsStore.getState();
    expect(settings.capabilitySelectionByDomain.embedding).toBeUndefined();
  });

  it('keeps server allowedModels for aliyun when byok model refresh returns narrower list', async () => {
    useSettingsStore.setState({ byokActiveProfileId: 'test-profile' });
    setTestCapabilityRoute({
      domain: 'ai',
      providerId: 'aliyun',
      serviceId: 'llm',
      source: 'byok',
      modelId: 'qwen3-max',
    });
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['aliyun'],
      aiProviderConfigs: {
        aliyun: {
          url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          allowedModels: ['qwen-flash', 'qwen3-max'],
          defaultModel: 'qwen3-max',
          reserveEstimate: {
            defaultAmount: 512,
            modelAmounts: {},
          },
          reservePolicy: {
            defaultOutputTokens: 800,
            modelOutputTokens: {
              'qwen-flash': 600,
              'qwen3-max': 1500,
            },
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
              allowedModels: ['qwen-flash', 'qwen3-max'],
              defaultModel: 'qwen3-max',
            },
          },
        },
        embedding: {
          providers: ['aliyun'],
          serverManagedProviders: ['aliyun'],
          providerConfigs: {
            aliyun: {
              url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
              allowedModels: ['text-embedding-v4'],
              defaultModel: 'text-embedding-v4',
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
    });
    const resolveByokApiKey = vi.fn().mockResolvedValue('sk-byok-aliyun');
    const listProviderModels = vi
      .fn()
      .mockResolvedValue({
        ok: true,
        /** 中文：BYOK 目录按能力域返回，和 Server 目录分别保存。 */
        modelCatalogsByDomain: { ai: ['qwen3-max'] },
      });
    const service = new AuthSessionService(
      facade,
      undefined,
      undefined,
      { listProviderModels, resolveByokApiKey }
    );

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    const settings = useSettingsStore.getState();

    expect(listProviderModels).toHaveBeenCalledWith(
      'aliyun',
      expect.any(Object)
    );
    // 中文：BYOK 目录属于正式 Binding 冻结的具体凭据，不与同 Provider 的其他凭据共享。
    const credentialKey = createCapabilityCredentialKey({
      secretsProfileId: 'test-profile',
      credentialId: 'aliyun-test-key',
    });
    expect(settings.capabilityModelCatalogs.ai?.aliyun?.byok?.[credentialKey]).toEqual([
      'qwen3-max',
    ]);
    expect(settings.capabilityModelCatalogs.ai?.aliyun?.server).toEqual([
      'qwen-flash',
      'qwen3-max',
    ]);
  });

  it('sets server providers last-validated timestamps when catalog sync succeeds', async () => {
    const facade = createFacade();
    facade.getProviderCatalog = vi.fn().mockResolvedValue({
      sttProviders: ['tencent-asr'],
      aiProviders: ['aliyun'],
      aiProviderConfigs: {
        aliyun: {
          url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          allowedModels: ['qwen-flash', 'qwen3-max'],
          defaultModel: 'qwen3-max',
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
              allowedModels: ['qwen-flash', 'qwen3-max'],
              defaultModel: 'qwen3-max',
            },
          },
        },
        embedding: {
          providers: ['aliyun'],
          serverManagedProviders: ['aliyun'],
          providerConfigs: {
            aliyun: {
              url: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
              allowedModels: ['text-embedding-v4'],
              defaultModel: 'text-embedding-v4',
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
    });
    const service = new AuthSessionService(facade);

    await service.loginPassword({
      email: 'demo@example.com',
      password: 'pwd',
    });
    const settings = useSettingsStore.getState();

    expect(settings.aiLastValidatedAt.aliyun).not.toBeNull();
    expect(
      settings.lastValidatedAtByDomain.embedding.aliyun
    ).not.toBeNull();
    expect(settings.sttLastValidatedAt['tencent-asr']).not.toBeNull();
  });
});
