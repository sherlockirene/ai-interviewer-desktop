// Unit tests for embedding provider resolution in the renderer runtime.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createEmbeddingProviderFromRoute,
  resetEmbeddingProvider,
  resolveEmbeddingProviderMetadata,
  resolveEmbeddingProvider,
} from '../factories/createEmbeddingProvider';
import { resolveEmbeddingExecutionRoute } from '../factories/embeddingCapabilityRoute';
import type {
  EmbeddingExecutionRoute,
  EmbeddingSettingsSnapshot,
} from '../factories/embeddingCapabilityRoute';
import { createCapabilityBinding } from 'shared/capabilities/capabilitySelection';
import { createCapabilityCredentialKey } from 'shared/capabilities/modelCatalog';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

/** 中文：构造正式 Embedding Selection/Binding，测试不再依赖旧 Provider 投影。 */
const createEmbeddingSettingsSnapshot = (
  overrides: Partial<EmbeddingSettingsSnapshot> = {}
): EmbeddingSettingsSnapshot => ({
  capabilitySelection: {
    domain: 'embedding',
    bindingId: 'embedding:aliyun:embedding:byok:default:text-embedding-v4',
    modelId: 'text-embedding-v4',
  },
  capabilityBinding: {
    bindingId:
      'embedding:aliyun:embedding:byok:default:text-embedding-v4',
    domain: 'embedding',
    providerId: 'aliyun',
    serviceId: 'embedding',
    source: 'byok',
    secretsProfileId: 'default',
    credentialId: 'default',
    modelId: 'text-embedding-v4',
    validation: 'valid',
  },
  providerBaseUrl: 'https://dashscope.example/v1',
  ollamaServerBaseUrl: '',
  serverManagedProviders: '',
  availableModels: undefined,
  runtimeAvailableProviders: ['aliyun'],
  ...overrides,
});

/** 中文：集成测试模拟 preload 生成的真实 Embedding Registry 能力快照。 */
const embeddingRuntimeSnapshot = Object.freeze({
  /** 中文：测试只关心 Embedding 能力，其他能力保持空目录。 */
  providersByDomain: Object.freeze({
    ai: Object.freeze([]),
    embedding: Object.freeze(['ollama', 'openai', 'aliyun', 'aliyun-mock']),
    ocr: Object.freeze([]),
  }),
  /** 中文：测试不使用 STT Service。 */
  sttServiceKeys: Object.freeze([]),
});

describe('resolveEmbeddingProvider', () => {
  /** 中文：把测试中的设置输入通过真实 Store action 生成正式 Embedding Selection。 */
  const syncFormalEmbeddingSelection = (): void => {
    const settings = useSettingsStore.getState();
    const availableProviderIds =
      settings.availableProvidersByDomain.embedding;
    const providersWithModel = availableProviderIds.filter(providerId =>
      settings.selectedModelByDomain.embedding[providerId]?.trim()
    );
    const providerId =
      providersWithModel.length === 1
        ? providersWithModel[0]
        : availableProviderIds.length === 1
          ? availableProviderIds[0]
          : null;
    if (!providerId) return;

    const source = settings.providerSourceByDomain.embedding[providerId];
    if (source !== 'byok' && source !== 'server') return;
    const modelId = settings.selectedModelByDomain.embedding[providerId]?.trim();
    settings.setCapabilityRoute(
      createCapabilityBinding({
        /** 中文：测试正式选择所属的 Embedding 能力域。 */
        domain: 'embedding',
        /** 中文：测试从唯一可用目录或模型偏好中确定的 Provider。 */
        providerId,
        /** 中文：Embedding Provider 的统一 Service 标识。 */
        serviceId: 'embedding',
        /** 中文：测试设置中选择的 BYOK 或 Server 来源。 */
        source,
        /** 中文：BYOK Route 固定当前凭据档案与测试凭据 ID。 */
        secretsProfileId:
          source === 'byok'
            ? settings.byokActiveProfileId.trim() || 'default'
            : undefined,
        credentialId: source === 'byok' ? 'default' : undefined,
        /** 中文：测试设置中选择的 Embedding 模型；空模型仍用于缺省错误场景。 */
        modelId,
        /** 中文：测试使用已经验证的 Provider 能力。 */
        validation: 'valid',
      })
    );
  };

  beforeEach(() => {
    resetEmbeddingProvider();
    delete (globalThis as Record<string, unknown>).window;
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {},
      },
      capabilitySelectionByDomain: {
        ...useSettingsStore.getState().capabilitySelectionByDomain,
        embedding: undefined,
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          openai: 'byok',
          ollama: 'byok',
          aliyun: 'byok',
        },
      },
      aiAvailableProviders: [],
      availableProvidersByDomain: {
        ai: [],
        embedding: [],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerHealthByDomain: {
        ...useSettingsStore.getState().providerHealthByDomain,
        embedding: {},
      },
      /** 中文：测试间不共享上个用例写入的来源模型目录。 */
      capabilityModelCatalogs: {},
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });
  });

  it('以完整 CapabilitySelection 为唯一 Embedding 路由来源，不采信旧 Provider 投影', () => {
    const result = resolveEmbeddingExecutionRoute({
      /** 中文：正式选择指向已验证的阿里云 Embedding 绑定。 */
      capabilitySelection: {
        domain: 'embedding',
        bindingId: 'embedding:aliyun:embedding:byok:default:text-embedding-v4',
        modelId: 'text-embedding-v4',
      },
      /** 中文：正式绑定携带 Provider、Service、来源和凭据档案。 */
      capabilityBinding: {
        bindingId:
          'embedding:aliyun:embedding:byok:default:text-embedding-v4',
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'byok',
        secretsProfileId: 'default',
        credentialId: 'default',
        modelId: 'text-embedding-v4',
        validation: 'valid',
      },
      /** 中文：以下旧字段故意指向另一个 Provider，验证它们不再决定路由。 */
      selectedProvider: 'ollama',
      selectedModel: 'embeddinggemma',
      providerSource: 'byok',
      availableProviders: 'aliyun,ollama',
      serverManagedProviders: '',
      providerBaseUrl: 'https://dashscope.example/v1',
      ollamaServerBaseUrl: '',
      healthStatus: null,
      runtimeAvailableProviders: ['aliyun'],
    } as never);

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.route.providerId).toBe('aliyun');
      expect(result.route.model).toBe('text-embedding-v4');
    }
  });

  it('从显式设置快照解析 Embedding 路由，不读取全局设置 Store', () => {
    const result = resolveEmbeddingExecutionRoute(
      createEmbeddingSettingsSnapshot()
    );

    expect(result).toEqual({
      status: 'available',
      route: {
        domain: 'embedding',
        providerId: 'aliyun',
        source: 'byok',
        model: 'text-embedding-v4',
        secretsProfileId: 'default',
        credentialId: 'default',
        baseUrl: 'https://dashscope.example/v1',
        selectionKey: 'embedding:aliyun:byok:text-embedding-v4',
        fallbackReason: null,
      },
    });
    if (result.status === 'available') {
      expect(Object.isFrozen(result.route)).toBe(true);
    }
  });

  it('当前冻结来源目录不含所选模型时拒绝 Embedding 路由', () => {
    const result = resolveEmbeddingExecutionRoute(
      createEmbeddingSettingsSnapshot({
        /** 中文：availableModels 是按该 Binding 的 byok 来源提取后的目录。 */
        availableModels: ['another-embedding-model'],
      } as never)
    );

    expect(result.status).toBe('unavailable');
  });

  it('捕获设置快照时只读取当前 Binding 的 BYOK 模型目录', () => {
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding: vi.fn(),
          generateEmbeddings: vi.fn(),
        },
      },
    } as never;
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: { aliyun: 'text-embedding-v4' },
      },
      availableProvidersByDomain: {
        ...useSettingsStore.getState().availableProvidersByDomain,
        embedding: ['aliyun'],
      },
      capabilityModelCatalogs: {
        embedding: {
          aliyun: {
            byok: {
              [createCapabilityCredentialKey({
                secretsProfileId: 'default',
                credentialId: 'default',
              })]: ['another-embedding-model'],
            },
            server: ['text-embedding-v4'],
          },
        },
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        aliyun: {
          ...useSettingsStore.getState().providerConfigs.aliyun,
          baseUrl: 'https://dashscope.example/v1',
        },
      },
    });
    const binding = createCapabilityBinding({
      /** 中文：构造一条来源目录暂缺时仍已冻结的 Embedding BYOK 路由。 */
      domain: 'embedding',
      providerId: 'aliyun',
      serviceId: 'embedding',
      source: 'byok',
      secretsProfileId: 'default',
      credentialId: 'default',
      modelId: 'text-embedding-v4',
      validation: 'valid',
    });
    useSettingsStore.setState(state => ({
      capabilityBindingsById: {
        ...state.capabilityBindingsById,
        [binding.bindingId]: binding,
      },
      capabilitySelectionByDomain: {
        ...state.capabilitySelectionByDomain,
        embedding: {
          domain: 'embedding',
          bindingId: binding.bindingId,
          modelId: 'text-embedding-v4',
        },
      },
    }));

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
    if (result.status === 'unavailable') {
      expect(result.capabilityContext).toEqual({
        domain: 'embedding',
        providerId: 'aliyun',
        serviceId: 'embedding',
        source: 'byok',
      });
      expect(result.capabilityContext).not.toHaveProperty('secretsProfileId');
      expect(result.capabilityContext).not.toHaveProperty('credentialId');
    }
  });

  it('运行时没有对应 Adapter 时不创建 Embedding 执行路由', () => {
    const result = resolveEmbeddingExecutionRoute(
      createEmbeddingSettingsSnapshot({ runtimeAvailableProviders: [] })
    );

    expect(result.status).toBe('unavailable');
  });

  it('运行时能力快照缺失时不创建 Embedding 执行路由', () => {
    const result = resolveEmbeddingExecutionRoute(
      createEmbeddingSettingsSnapshot({
        runtimeAvailableProviders: undefined as never,
      })
    );

    expect(result.status).toBe('unavailable');
  });

  it('从已解析路由创建 Provider 时不读取设置 Store 或 window', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.7, 0.8] });
    delete (globalThis as Record<string, unknown>).window;
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {},
      },
    });

    const provider = createEmbeddingProviderFromRoute({
      route: {
        /** 中文：本次已解析的 Embedding Provider。 */
        domain: 'embedding',
        providerId: 'aliyun',
        /** 中文：公共路由中的实际请求来源。 */
        source: 'byok',
        /** 中文：本次请求最终使用的模型。 */
        model: 'text-embedding-v4',
        /** 中文：本次 BYOK 请求冻结的安全凭据档案和 ID。 */
        secretsProfileId: 'default',
        credentialId: 'default',
        /** 中文：本次请求最终使用的 Provider 地址。 */
        baseUrl: 'https://dashscope.example/v1',
        /** 中文：本次路由的稳定选择身份。 */
        selectionKey: 'embedding:aliyun:byok:text-embedding-v4',
        /** 中文：本次路由没有发生降级。 */
        fallbackReason: null,
      },
      generateEmbedding,
      generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
    });

    await expect(provider.embed('hello')).resolves.toEqual([0.7, 0.8]);
    expect(generateEmbedding).toHaveBeenCalledWith({
      route: expect.objectContaining({
        /** 中文：桥接必须接收完整的 Embedding 冻结路由。 */
        domain: 'embedding',
        providerId: 'aliyun',
        source: 'byok',
        model: 'text-embedding-v4',
        secretsProfileId: 'default',
        credentialId: 'default',
        baseUrl: 'https://dashscope.example/v1',
      }),
      text: 'hello',
    });
  });

  it('缺少批量桥接时拒绝创建 Provider，不回退到逐条 Embedding', () => {
    const generateEmbedding = vi.fn();

    expect(() =>
      createEmbeddingProviderFromRoute({
        /** 中文：测试只验证缺失批量桥接时的装配保护。 */
        route: {} as never,
        /** 中文：单条桥接存在也不能替代公共批量入口。 */
        generateEmbedding,
      } as never)
    ).toThrow('embedding_batch_bridge_required');
  });

  it('创建 Provider 时复制路由，后续设置对象变化不改变本次执行路由', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.7, 0.8] });
    const route = {
      /** 中文：本次已解析的 Embedding Provider。 */
      domain: 'embedding' as const,
      providerId: 'aliyun',
      /** 中文：公共路由中的实际请求来源。 */
      source: 'byok' as const,
      /** 中文：本次请求最终使用的模型。 */
      model: 'text-embedding-v4',
      /** 中文：本次 BYOK 请求冻结的安全凭据档案和 ID。 */
      secretsProfileId: 'default',
      credentialId: 'default',
      /** 中文：本次请求最终使用的 Provider 地址。 */
      baseUrl: 'https://dashscope.example/v1',
      /** 中文：本次路由的稳定选择身份。 */
      selectionKey: 'embedding:aliyun:byok:text-embedding-v4',
      /** 中文：本次路由没有发生降级。 */
      fallbackReason: null,
    };
    const provider = createEmbeddingProviderFromRoute({
      route,
      generateEmbedding,
      generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
    });

    route.baseUrl = 'https://changed.example/v1';
    route.credentialId = 'changed-key-id';

    await provider.embed('hello');

    expect(generateEmbedding).toHaveBeenCalledWith(
      expect.objectContaining({
        route: expect.objectContaining({
          baseUrl: 'https://dashscope.example/v1',
          credentialId: 'default',
        }),
      })
    );
  });

  it('并发 Embedding 请求各自使用启动时冻结的 Route', async () => {
    let releaseFirstRequest!: () => void;
    const firstRequestReleased = new Promise<void>(resolve => {
      releaseFirstRequest = resolve;
    });
    const generateEmbedding = vi.fn(
      async (input: {
        /** 中文：本次并发请求启动时冻结的完整 Embedding 路由。 */
        route: EmbeddingExecutionRoute;
        /** 中文：本次并发请求的业务输入文本。 */
        text: string;
      }) => {
        if (input.route.providerId === 'aliyun') {
          await firstRequestReleased;
          return { embedding: [0.1, 0.2] };
        }
        return { embedding: [0.3, 0.4] };
      }
    );
    const firstRoute: EmbeddingExecutionRoute = {
      /** 中文：第一个并发请求所属的 Embedding 能力域。 */
      domain: 'embedding',
      /** 中文：第一个并发请求使用的 Provider。 */
      providerId: 'aliyun',
      /** 中文：第一个并发请求使用 BYOK 来源。 */
      source: 'byok',
      /** 中文：第一个并发请求冻结的凭据档案和安全凭据 ID。 */
      secretsProfileId: 'default',
      credentialId: 'aliyun-key-id',
      /** 中文：第一个并发请求使用的模型。 */
      model: 'text-embedding-v4',
      /** 中文：第一个并发请求使用的 Provider 地址。 */
      baseUrl: 'https://dashscope.example/v1',
      /** 中文：第一个并发请求的稳定选择键。 */
      selectionKey: 'embedding:aliyun:byok:text-embedding-v4',
      /** 中文：第一个并发请求没有发生设置阶段修正。 */
      fallbackReason: null,
    };
    const secondRoute: EmbeddingExecutionRoute = {
      /** 中文：第二个并发请求所属的 Embedding 能力域。 */
      domain: 'embedding',
      /** 中文：第二个并发请求使用的 Provider。 */
      providerId: 'ollama',
      /** 中文：第二个并发请求使用 BYOK 来源。 */
      source: 'byok',
      /** 中文：第二个并发请求冻结的凭据档案和安全凭据 ID。 */
      secretsProfileId: 'default',
      credentialId: 'ollama-key-id',
      /** 中文：第二个并发请求使用的模型。 */
      model: 'embeddinggemma',
      /** 中文：第二个并发请求使用的 Provider 地址。 */
      baseUrl: 'http://localhost:11434',
      /** 中文：第二个并发请求的稳定选择键。 */
      selectionKey: 'embedding:ollama:byok:embeddinggemma',
      /** 中文：第二个并发请求没有发生设置阶段修正。 */
      fallbackReason: null,
    };
    const firstProvider = createEmbeddingProviderFromRoute({
      route: firstRoute,
      generateEmbedding,
      generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
    });
    const secondProvider = createEmbeddingProviderFromRoute({
      route: secondRoute,
      generateEmbedding,
      generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
    });

    const firstResult = firstProvider.embed('first request');
    const secondResult = secondProvider.embed('second request');
    await expect(secondResult).resolves.toEqual([0.3, 0.4]);
    expect(generateEmbedding).toHaveBeenNthCalledWith(1, {
      route: expect.objectContaining({
        /** 中文：第一个请求必须保持自己的 Provider 和模型。 */
        providerId: 'aliyun',
        model: 'text-embedding-v4',
      }),
      text: 'first request',
    });
    expect(generateEmbedding).toHaveBeenNthCalledWith(2, {
      route: expect.objectContaining({
        /** 中文：第二个请求必须保持自己的 Provider 和模型。 */
        providerId: 'ollama',
        model: 'embeddinggemma',
      }),
      text: 'second request',
    });

    releaseFirstRequest();
    await expect(firstResult).resolves.toEqual([0.1, 0.2]);
  });

  it('从实际 Embedding Provider 解析结果生成稳定的业务元数据', () => {
    const metadata = resolveEmbeddingProviderMetadata({
      status: 'available',
      provider: {} as never,
      providerId: 'ollama',
      model: 'nomic-embed-text',
    });

    expect(metadata).toEqual({
      embeddingProviderId: 'ollama',
      embeddingModel: 'nomic-embed-text',
    });
  });

  it('returns unavailable when no embedding provider is selected', () => {
    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
    if (result.status === 'unavailable') {
      expect(result.error.code).toBe('provider_not_configured');
    }
  });

  it('returns unavailable when model is empty', () => {
    useSettingsStore.setState({
      aiAvailableProviders: ['ollama'],
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
  });

  it('returns unavailable when selected embedding provider is marked invalid', () => {
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ...useSettingsStore.getState().selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
        },
      },
      providerHealthByDomain: {
        ...useSettingsStore.getState().providerHealthByDomain,
        embedding: {
          ...useSettingsStore.getState().providerHealthByDomain.embedding,
          ollama: {
            status: 'invalid',
            code: 'model_unavailable',
            source: 'byok',
            canRevalidate: true,
            canDelete: true,
          },
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
    if (result.status === 'unavailable') {
      expect(result.error.code).toBe('provider_not_configured');
    }
  });

  it('returns available when provider is configured', () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.1, 0.2] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ...useSettingsStore.getState().selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
        },
      },
      aiAvailableProviders: ['ollama'],
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.providerId).toBe('ollama');
      expect(result.model).toBe('embeddinggemma');
    }
  });

  it('设置修改 Provider 地址后不会继续复用旧的执行路由', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.1, 0.2] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: { ollama: 'embeddinggemma' },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });
    syncFormalEmbeddingSelection();

    const first = resolveEmbeddingProvider();
    expect(first.status).toBe('available');
    if (first.status !== 'available') return;
    await first.provider.embed('before settings change');

    useSettingsStore.setState({
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11435',
        },
      },
    });

    const second = resolveEmbeddingProvider();
    expect(second.status).toBe('available');
    if (second.status === 'available') {
      await second.provider.embed('after settings change');
    }

    expect(generateEmbedding).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        route: expect.objectContaining({
          /** 中文：设置变更后的新请求必须使用新的冻结路由。 */
          baseUrl: 'http://localhost:11435',
          /** 中文：普通设置里的明文 Key 不得覆盖正式 Binding 的凭据引用。 */
          credentialId: 'default',
        }),
      })
    );
  });

  it('prefers domain-selected embedding provider when legacy provider is stale', () => {
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding: vi.fn(),
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ...useSettingsStore.getState().selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
          openai: '',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.providerId).toBe('ollama');
    }
  });

  it('uses schema-based embedding model and ollama config through the preload bridge', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.1, 0.2] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ollama: 'embeddinggemma',
        },
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://schema-ollama:11434',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      await expect(result.provider.embed('hello')).resolves.toEqual([0.1, 0.2]);
      expect(generateEmbedding).toHaveBeenCalledWith(
        expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'ollama',
            source: 'byok',
            model: 'embeddinggemma',
            baseUrl: 'http://schema-ollama:11434',
            secretsProfileId: 'default',
            credentialId: 'default',
          }),
        })
      );
    }
  });

  it('通过批量 Preload 桥接一次请求生成全部向量', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.1, 0.2] });
    const generateEmbeddings = vi
      .fn()
      .mockResolvedValue({
        /** 中文：与输入文本顺序一一对应的批量向量。 */
        embeddings: [
          [0.1, 0.2],
          [0.3, 0.4],
        ],
      });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: { generateEmbedding, generateEmbeddings },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: { aliyun: 'text-embedding-v4' } as never,
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          aliyun: 'byok',
        },
      },
      availableProvidersByDomain: {
        ai: ['aliyun'],
        embedding: ['aliyun'] as never,
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          model: 'text-embedding-v4',
        },
      } as never,
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();
    expect(result.status).toBe('available');
    if (result.status === 'available') {
      await expect(result.provider.embedMany(['hello one', 'hello two'])).resolves.toEqual([
        [0.1, 0.2],
        [0.3, 0.4],
      ]);
      expect(generateEmbeddings).toHaveBeenCalledTimes(1);
      expect(generateEmbeddings).toHaveBeenCalledWith(
        expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'aliyun',
            source: 'byok',
            model: 'text-embedding-v4',
          }),
          text: ['hello one', 'hello two'],
        })
      );
      expect(generateEmbedding).not.toHaveBeenCalled();
    }
  });

  it('uses preload ai embedding bridge for aliyun byok provider', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.11, 0.22] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          aliyun: 'text-embedding-v4',
        } as never,
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          aliyun: 'byok',
        },
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          model: 'text-embedding-v4',
        },
      } as never,
      availableProvidersByDomain: {
        ai: ['aliyun'],
        embedding: ['aliyun'] as never,
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();
    expect(result.status).toBe('available');
    if (result.status === 'available') {
      await expect(result.provider.embed('hello')).resolves.toEqual([0.11, 0.22]);
      expect(generateEmbedding).toHaveBeenCalledWith(
        expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'aliyun',
            source: 'byok',
            model: 'text-embedding-v4',
          }),
        })
      );
    }
  });

  it('uses the same preload embedding bridge for ollama byok provider', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.31, 0.42] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ollama: 'embeddinggemma',
        },
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          ollama: 'byok',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();
    expect(result.status).toBe('available');
    if (result.status === 'available') {
      await expect(result.provider.embed('hello')).resolves.toEqual([0.31, 0.42]);
      expect(generateEmbedding).toHaveBeenCalledWith(
        expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'ollama',
            source: 'byok',
            model: 'embeddinggemma',
            baseUrl: 'http://localhost:11434',
            secretsProfileId: 'default',
            credentialId: 'default',
          }),
        })
      );
    }
  });

  it('preserves ollama empty-vector degradation returned by the preload adapter', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: { ollama: 'embeddinggemma' },
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          ollama: 'byok',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();
    expect(result.status).toBe('available');
    if (result.status === 'available') {
      await expect(result.provider.embed('hello')).resolves.toEqual([]);
      expect(generateEmbedding).toHaveBeenCalledTimes(1);
    }
  });

  it('does not fallback to legacy embeddingModel for aliyun runtime selection', () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.11, 0.22] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          openai: '',
          ollama: '',
        } as never,
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          aliyun: 'byok',
        },
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        aliyun: {
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          model: 'text-embedding-v4',
        },
      } as never,
      availableProvidersByDomain: {
        ai: ['aliyun'],
        embedding: ['aliyun'] as never,
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
  });

  it('does not fallback to legacy embeddingProvider for runtime selection', () => {
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ...useSettingsStore.getState().selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
  });

  it('does not fallback to legacy embeddingProviderSource for runtime provider source', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.51, 0.62] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ...useSettingsStore.getState().selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
        },
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          ollama: 'byok',
        },
      },
      aiServerManagedProviders: ['ollama'],
      ollamaServerBaseUrl: 'http://server-ollama:11434',
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      await result.provider.embed('hello');
      expect(generateEmbedding).toHaveBeenCalledWith(
        expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'ollama',
            source: 'byok',
            baseUrl: 'http://localhost:11434',
          }),
        })
      );
    }
  });

  it('领域 Server 来源失效时不回退到旧 AI Server 列表或 BYOK', () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.71, 0.82] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ...useSettingsStore.getState().selectedModelByDomain.embedding,
          ollama: 'embeddinggemma',
        },
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          ollama: 'server',
        },
      },
      aiServerManagedProviders: ['ollama'],
      serverManagedProvidersByDomain: {
        ...useSettingsStore.getState().serverManagedProvidersByDomain,
        embedding: [],
      },
      ollamaServerBaseUrl: 'http://server-ollama:11434',
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
    expect(generateEmbedding).not.toHaveBeenCalled();
  });

  it('不会把领域 Server 能力失效静默改成 BYOK', () => {
    const generateEmbedding = vi.fn();
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ollama: 'embeddinggemma',
        },
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          ollama: 'server',
        },
      },
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
      serverManagedProvidersByDomain: {
        ...useSettingsStore.getState().serverManagedProvidersByDomain,
        embedding: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        ollama: {
          ...useSettingsStore.getState().providerConfigs.ollama,
          baseUrl: 'http://localhost:11434',
        },
      },
    });

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('unavailable');
    expect(generateEmbedding).not.toHaveBeenCalled();
  });

  it('从正式 Server Binding 解析 aliyun-mock Embedding Provider', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.11, 0.22] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    // 中文：设置服务端目录、来源与模型偏好，再显式冻结正式 Binding。
    useSettingsStore.setState({
      serverManagedProvidersByDomain: {
        ...useSettingsStore.getState().serverManagedProvidersByDomain,
        embedding: ['aliyun-mock' as never],
      },
      availableProvidersByDomain: {
        ...useSettingsStore.getState().availableProvidersByDomain,
        embedding: ['aliyun-mock' as never],
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: { 'aliyun-mock': 'server' },
      },
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: { 'aliyun-mock': 'text-embedding-v4-mock' },
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        'aliyun-mock': {
          baseUrl: 'http://localhost:8788/mock/dashscope',
        },
      } as never,
    });

    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.providerId).toBe('aliyun-mock');
      expect(result.model).toBe('text-embedding-v4-mock');
    }
  });

  it('resolves aliyun-mock server provider as available (full store setup)', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.11, 0.22] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    // 模拟 configureServerEmbedding 设置后的 store 状态
    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          'aliyun-mock': 'text-embedding-v4-mock',
        } as never,
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          'aliyun-mock': 'server',
        } as never,
      },
      serverManagedProvidersByDomain: {
        ...useSettingsStore.getState().serverManagedProvidersByDomain,
        embedding: ['aliyun-mock' as never],
      },
      availableProvidersByDomain: {
        ai: ['aliyun-mock' as never],
        embedding: ['aliyun-mock' as never],
        stt: [],
        tts: [],
        ocr: [],
      },
      providerConfigs: {
        ...useSettingsStore.getState().providerConfigs,
        'aliyun-mock': {
          baseUrl: 'http://localhost:8788/mock/dashscope',
        },
      } as never,
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();

    expect(result.status).toBe('available');
    if (result.status === 'available') {
      expect(result.providerId).toBe('aliyun-mock');
      expect(result.model).toBe('text-embedding-v4-mock');
      await expect(result.provider.embed('hello')).resolves.toEqual([0.11, 0.22]);
      expect(generateEmbedding).toHaveBeenCalledWith(
        expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'aliyun-mock',
            source: 'server',
            model: 'text-embedding-v4-mock',
          }),
        })
      );
    }
  });

  it('uses preload ai embedding bridge for ollama server provider', async () => {
    const generateEmbedding = vi
      .fn()
      .mockResolvedValue({ embedding: [0.31, 0.42] });
    (globalThis as Record<string, unknown>).window = {
      App: {
        capabilities: { getSnapshot: () => embeddingRuntimeSnapshot },
        ai: {
          generateEmbedding,
          generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [] }),
        },
      },
    } as never;

    useSettingsStore.setState({
      selectedModelByDomain: {
        ...useSettingsStore.getState().selectedModelByDomain,
        embedding: {
          ollama: 'embeddinggemma',
        },
      },
      providerSourceByDomain: {
        ...useSettingsStore.getState().providerSourceByDomain,
        embedding: {
          ...useSettingsStore.getState().providerSourceByDomain.embedding,
          ollama: 'server',
        },
      },
      aiServerManagedProviders: ['ollama'],
      serverManagedProvidersByDomain: {
        ...useSettingsStore.getState().serverManagedProvidersByDomain,
        embedding: ['ollama'],
      },
      ollamaServerBaseUrl: 'http://server-ollama:11434',
      availableProvidersByDomain: {
        ai: ['ollama'],
        embedding: ['ollama'],
        stt: [],
        tts: [],
        ocr: [],
      },
    });
    syncFormalEmbeddingSelection();

    const result = resolveEmbeddingProvider();
    expect(result.status).toBe('available');
    if (result.status === 'available') {
      await expect(result.provider.embed('hello')).resolves.toEqual([0.31, 0.42]);
      expect(generateEmbedding).toHaveBeenCalledWith(
        expect.objectContaining({
          route: expect.objectContaining({
            providerId: 'ollama',
            source: 'server',
            model: 'embeddinggemma',
          }),
        })
      );
    }
  });
});

describe('Embedding 不得把损坏向量清洗成合法写入结果', () => {
  it('单条含非有限元素时失败，不静默缩短维度', async () => {
    const provider = createEmbeddingProviderFromRoute({
      route: { providerId: 'aliyun', source: 'byok', model: 'embedding', domain: 'embedding', baseUrl: '', selectionKey: 'test', fallbackReason: null } as never,
      generateEmbedding: vi.fn().mockResolvedValue({ embedding: [1, Number.NaN, 2] }),
      generateEmbeddings: vi.fn(),
    });
    await expect(provider.embed('正文')).rejects.toThrow('embedding_result_invalid');
  });
  it('批量同样损坏的向量不得过滤后伪装成同维成功', async () => {
    const provider = createEmbeddingProviderFromRoute({
      route: { providerId: 'aliyun', source: 'byok', model: 'embedding', domain: 'embedding', baseUrl: '', selectionKey: 'test', fallbackReason: null } as never,
      generateEmbedding: vi.fn(),
      generateEmbeddings: vi.fn().mockResolvedValue({ embeddings: [[1, Number.NaN, 2], [3, Number.NaN, 4]] }),
    });
    await expect(provider.embedMany(['正文一', '正文二'])).rejects.toThrow('embedding_result_invalid');
  });
});
