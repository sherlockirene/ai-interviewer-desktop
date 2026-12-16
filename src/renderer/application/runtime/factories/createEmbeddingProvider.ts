// Helper to surface the application-wide EmbeddingProvider configuration.
import type { EmbeddingProvider } from 'lib/memory/contracts/EmbeddingProvider';
import type { NotificationCapabilityContext } from 'renderer/application/domain/notification/types/notificationTypes';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import type { AppError } from 'shared/appError';
import { getCapabilityModelCatalogForBinding } from 'shared/capabilities/modelCatalog';
import { getRuntimeCapabilityAvailabilitySnapshot } from './capabilityAvailability';
import {
  EMBEDDING_PROVIDER_NOT_CONFIGURED,
  type EmbeddingExecutionRoute,
  type EmbeddingSettingsSnapshot,
  resolveEmbeddingExecutionRoute,
} from './embeddingCapabilityRoute';

/** 中文：设置解析与记忆运行时共同使用的 Embedding 能力解析结果。 */
export type EmbeddingProviderResolution =
  | {
      /** 中文：运行时已具备可用的 Embedding Provider。 */
      status: 'available';
      /** 中文：统一 Preload 桥接后的领域 Provider。 */
      provider: EmbeddingProvider;
      /** 中文：实际选择的 Provider 标识。 */
      providerId: string;
      /** 中文：实际选择的 Embedding 模型。 */
      model: string;
      /** 中文：当前冻结的 Embedding 路由摘要，不包含凭据档案标识或密钥。 */
      capabilityContext?: NotificationCapabilityContext;
    }
  | {
      /** 中文：当前设置无法创建 Embedding Provider。 */
      status: 'unavailable';
      /** 中文：供业务层决定是否降级或提示用户的应用错误。 */
      error: AppError;
      /** 中文：当前已知的 Embedding 路由摘要，不包含凭据档案标识或密钥。 */
      capabilityContext?: NotificationCapabilityContext;
    };

/** 中文：从当前选择的 Embedding Binding 提取安全通知上下文。 */
const createEmbeddingCapabilityContext = (
  /** 中文：本次解析读取的 Embedding 设置快照。 */
  snapshot: EmbeddingSettingsSnapshot
): NotificationCapabilityContext => {
  const binding = snapshot.capabilityBinding;
  if (!binding || binding.domain !== 'embedding') {
    return { domain: 'embedding' };
  }
  return {
    domain: 'embedding',
    providerId: binding.providerId,
    serviceId: binding.serviceId,
    source: binding.source,
  };
};

let cachedProvider: EmbeddingProviderResolution | null = null;
let cachedSettings: EmbeddingSettingsSnapshot | null = null;

/** 中文：记忆元数据使用的实际 Embedding Provider 和模型身份。 */
export type EmbeddingProviderMetadata = {
  /** 中文：实际完成向量生成的 Provider 标识。 */
  embeddingProviderId: string;
  /** 中文：实际完成向量生成的模型标识。 */
  embeddingModel: string;
};

/**
 * 从一次已经解析的 Embedding 结果提取稳定元数据。
 * 业务提交完成时必须使用这份快照，不能回读届时已经变化的设置。
 */
export const resolveEmbeddingProviderMetadata = (
  /** 中文：设置边界创建的本次 Embedding Provider 解析结果。 */
  resolution: EmbeddingProviderResolution
): EmbeddingProviderMetadata | undefined =>
  resolution.status === 'available'
    ? {
        embeddingProviderId: resolution.providerId,
        embeddingModel: resolution.model,
      }
    : undefined;

/** 中文：供统一模型解析与文档版本快照共用的设置读取边界。 */
export const captureEmbeddingSettings = (
  /** 中文：读取当前设置快照的状态对象。 */
  settings: ReturnType<typeof useSettingsStore.getState>
): EmbeddingSettingsSnapshot => {
  const capabilitySelection =
    settings.capabilitySelectionByDomain.embedding ?? null;
  const capabilityBinding = capabilitySelection
    ? (settings.capabilityBindingsById[capabilitySelection.bindingId] ?? null)
    : null;
  const providerConfig =
    settings.providerConfigs[capabilityBinding?.providerId ?? ''];
  const runtimeAvailableProviders =
    getRuntimeCapabilityAvailabilitySnapshot()?.providersByDomain.embedding ??
    [];
  const availableModels =
    capabilityBinding?.providerId &&
    (capabilityBinding.source === 'byok' ||
      capabilityBinding.source === 'server')
      ? getCapabilityModelCatalogForBinding({
          catalogs: settings.capabilityModelCatalogs,
          binding: capabilityBinding,
        })
      : undefined;
  return {
    capabilitySelection,
    capabilityBinding,
    runtimeAvailableProviders,
    providerBaseUrl: providerConfig?.baseUrl?.trim() ?? '',
    ollamaServerBaseUrl: settings.ollamaServerBaseUrl.trim(),
    serverManagedProviders:
      settings.serverManagedProvidersByDomain.embedding.join(','),
    availableModels:
      availableModels === undefined ? undefined : [...availableModels],
  };
};

const hasEmbeddingSettingsChanged = (
  /** 中文：本次读取到的领域设置快照。 */
  current: EmbeddingSettingsSnapshot,
  /** 中文：上次用于缓存的领域设置快照。 */
  previous: EmbeddingSettingsSnapshot | null
): boolean => {
  if (!previous) return true;
  return (
    current.capabilitySelection?.domain !==
      previous.capabilitySelection?.domain ||
    current.capabilitySelection?.bindingId !==
      previous.capabilitySelection?.bindingId ||
    current.capabilitySelection?.modelId !==
      previous.capabilitySelection?.modelId ||
    current.capabilityBinding?.bindingId !==
      previous.capabilityBinding?.bindingId ||
    current.capabilityBinding?.providerId !==
      previous.capabilityBinding?.providerId ||
    current.capabilityBinding?.serviceId !==
      previous.capabilityBinding?.serviceId ||
    current.capabilityBinding?.source !== previous.capabilityBinding?.source ||
    current.capabilityBinding?.secretsProfileId !==
      previous.capabilityBinding?.secretsProfileId ||
    current.capabilityBinding?.credentialId !==
      previous.capabilityBinding?.credentialId ||
    current.capabilityBinding?.modelId !==
      previous.capabilityBinding?.modelId ||
    current.capabilityBinding?.validation !==
      previous.capabilityBinding?.validation ||
    current.capabilityBinding?.validationReason !==
      previous.capabilityBinding?.validationReason ||
    current.runtimeAvailableProviders.join(',') !==
      previous.runtimeAvailableProviders.join(',') ||
    current.providerBaseUrl !== previous.providerBaseUrl ||
    current.ollamaServerBaseUrl !== previous.ollamaServerBaseUrl ||
    current.serverManagedProviders !== previous.serverManagedProviders ||
    JSON.stringify(current.availableModels) !==
      JSON.stringify(previous.availableModels)
  );
};

type GenerateEmbeddingBridgeInput = {
  /** 中文：设置层在本次 Embedding 请求开始时冻结的完整路由。 */
  route: EmbeddingExecutionRoute;
  /** 中文：需要转成向量的文本。 */
  text: string;
};

type GenerateEmbeddingBridgeResult = {
  /** 中文：Provider 返回的向量；空数组表示无可用向量。 */
  embedding: number[];
};

type GenerateEmbeddingsBridgeInput = {
  /** 中文：设置层在本次批量 Embedding 请求开始时冻结的完整路由。 */
  route: EmbeddingExecutionRoute;
  /** 中文：一次批量请求中的全部文本，结果顺序必须保持一致。 */
  text: readonly string[];
};

type GenerateEmbeddingsBridgeResult = {
  /** 中文：与批量输入一一对应的向量列表。 */
  embeddings: number[][];
};

type GenerateEmbeddingBridge = (
  /** 中文：交给 Preload 公共能力执行核心的 Embedding 请求。 */
  input: GenerateEmbeddingBridgeInput
) => Promise<GenerateEmbeddingBridgeResult>;

type GenerateEmbeddingsBridge = (
  /** 中文：交给 Preload 公共能力执行核心的批量 Embedding 请求。 */
  input: GenerateEmbeddingsBridgeInput
) => Promise<GenerateEmbeddingsBridgeResult>;

class PreloadEmbeddingProvider implements EmbeddingProvider {
  public constructor(
    /** 中文：Preload 暴露的统一 Embedding 能力入口。 */
    private readonly generateEmbedding: GenerateEmbeddingBridge,
    /** 中文：Preload 暴露的必需批量 Embedding 能力入口。 */
    private readonly generateEmbeddings: GenerateEmbeddingsBridge,
    /** 中文：每次 embed 调用复用的不可变 Provider 路由快照。 */
    private readonly baseInput: EmbeddingExecutionRoute
  ) {}

  async embed(text: string): Promise<number[]> {
    const trimmed = text.trim();
    if (!trimmed) {
      return [];
    }
    const result = await this.generateEmbedding({
      route: this.baseInput,
      text: trimmed,
    });
    if (!Array.isArray(result.embedding)) {
      return [];
    }
    if (
      !result.embedding.every(
        value => typeof value === 'number' && Number.isFinite(value)
      )
    )
      throw new Error('embedding_result_invalid');
    return result.embedding;
  }

  async embedMany(texts: string[]): Promise<number[][]> {
    const filtered: string[] = [];
    for (const item of texts) {
      const trimmed = item.trim();
      if (trimmed) {
        filtered.push(trimmed);
      }
    }
    if (filtered.length === 0) {
      return [];
    }
    const result = await this.generateEmbeddings({
      route: this.baseInput,
      text: filtered,
    });
    if (
      !Array.isArray(result.embeddings) ||
      result.embeddings.length !== filtered.length
    ) {
      return filtered.map(() => []);
    }
    return result.embeddings.map(vector => {
      if (!Array.isArray(vector)) return [];
      if (
        !vector.every(
          value => typeof value === 'number' && Number.isFinite(value)
        )
      )
        throw new Error('embedding_result_invalid');
      return vector;
    });
  }
}

/**
 * 从已解析路由创建 Embedding 领域 Provider。
 * 该工厂不读取设置 Store、登录状态或 window，只负责把路由交给 Preload 桥接。
 */
export const createEmbeddingProviderFromRoute = (input: {
  /** 中文：设置/会话层已经解析完成的 Embedding 执行路由。 */
  route: EmbeddingExecutionRoute;
  /** 中文：统一 Preload Embedding 单条执行入口。 */
  generateEmbedding: GenerateEmbeddingBridge;
  /** 中文：统一 Preload Embedding 批量执行入口，所有运行时必须提供。 */
  generateEmbeddings: GenerateEmbeddingsBridge;
}): EmbeddingProvider => {
  if (typeof input.generateEmbeddings !== 'function') {
    throw new Error('embedding_batch_bridge_required');
  }
  return new PreloadEmbeddingProvider(
    input.generateEmbedding,
    input.generateEmbeddings,
    Object.freeze({ ...input.route })
  );
};

/**
 * Returns a memoized embedding provider instance configured from the settings store.
 * Cache is invalidated when embedding-related settings change.
 */
export const resolveEmbeddingProvider = (): EmbeddingProviderResolution => {
  const settings = useSettingsStore.getState();
  const currentSnapshot = captureEmbeddingSettings(settings);

  if (
    cachedProvider &&
    !hasEmbeddingSettingsChanged(currentSnapshot, cachedSettings)
  ) {
    return cachedProvider;
  }

  // 中文：设置改变后重新解析一次路由，再绑定当前 Preload 桥接能力。
  cachedSettings = currentSnapshot;
  const routeResolution = resolveEmbeddingExecutionRoute(currentSnapshot);
  if (routeResolution.status === 'unavailable') {
    cachedProvider = {
      status: 'unavailable',
      error: routeResolution.error,
      capabilityContext: createEmbeddingCapabilityContext(currentSnapshot),
    };
    return cachedProvider;
  }

  const generateEmbedding =
    typeof window !== 'undefined'
      ? (
          window as typeof window & {
            App?: {
              ai?: {
                generateEmbedding?: GenerateEmbeddingBridge;
                generateEmbeddings?: GenerateEmbeddingsBridge;
              };
            };
          }
        ).App?.ai?.generateEmbedding
      : undefined;
  if (!generateEmbedding) {
    cachedProvider = {
      status: 'unavailable',
      error: EMBEDDING_PROVIDER_NOT_CONFIGURED,
      capabilityContext: {
        domain: 'embedding',
        providerId: routeResolution.route.providerId,
        serviceId: currentSnapshot.capabilityBinding?.serviceId,
        source: routeResolution.route.source,
      },
    };
    return cachedProvider;
  }

  const generateEmbeddings =
    typeof window !== 'undefined'
      ? (
          window as typeof window & {
            App?: {
              ai?: {
                generateEmbeddings?: GenerateEmbeddingsBridge;
              };
            };
          }
        ).App?.ai?.generateEmbeddings
      : undefined;

  if (!generateEmbeddings) {
    cachedProvider = {
      status: 'unavailable',
      error: EMBEDDING_PROVIDER_NOT_CONFIGURED,
      capabilityContext: {
        domain: 'embedding',
        providerId: routeResolution.route.providerId,
        serviceId: currentSnapshot.capabilityBinding?.serviceId,
        source: routeResolution.route.source,
      },
    };
    return cachedProvider;
  }

  cachedProvider = {
    status: 'available',
    provider: createEmbeddingProviderFromRoute({
      route: routeResolution.route,
      generateEmbedding,
      generateEmbeddings,
    }),
    providerId: routeResolution.route.providerId,
    model: routeResolution.route.model,
    capabilityContext: {
      domain: 'embedding',
      providerId: routeResolution.route.providerId,
      serviceId: currentSnapshot.capabilityBinding?.serviceId,
      source: routeResolution.route.source,
    },
  };

  return cachedProvider;
};

/**
 * Resets the cached provider, allowing tests to replace the wiring.
 */
export const resetEmbeddingProvider = (): void => {
  cachedProvider = null;
  cachedSettings = null;
};
