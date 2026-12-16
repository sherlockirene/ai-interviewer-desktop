// Provider validation primitives for preload AI flows.
import type { AppError } from 'shared/appError';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { ModelCatalogsByDomain } from 'shared/capabilities/modelCatalog';
import type { ProviderModelCapabilityDiscoveryAdapter } from 'shared/providers/adapter';
import type { ProviderModelCatalogResolver } from 'shared/providers/modelCatalogResolver';
import { resolveProviderModelCatalogs } from 'shared/providers/modelCatalogResolver';
import { resolveModelListCapabilities } from 'shared/providers/modelListCapabilities';
import type {
  ProviderModelCapabilityDiscovery,
  ProviderModelListPagination,
  ProviderTtsServiceManifest,
} from 'shared/providers/types';

import { createProviderError } from './core/providerError';
import { fetchOllamaCatalogPage } from './ollamaCatalogRequest';
import { modelCatalogHttpError } from './modelCatalogHttpError';

export type RuntimeProviderValidationConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
};

export type ProviderValidationResult = {
  ok: boolean;
  models?: string[];
  /** 中文：同一份模型发现按 AI/Embedding/TTS 能力域分开的目录。 */
  modelCatalogsByDomain?: ModelCatalogsByDomain;
  /** Provider 在模型枚举期间发现的模型能力。 */
  modelCapabilities?: AuthModelCapabilities;
  error?: AppError;
};

export type ProviderModelValidationResult = {
  ok: boolean;
  /** 中文：单模型验证阶段发现的能力；能力发现失败时可以为空。 */
  modelCapabilities?: AuthModelCapabilities;
  error?: AppError;
};

export type ProviderModelListStrategy = {
  endpointPath: string;
  mapError: (error: unknown) => AppError;
  resolveHeaders: (
    config: RuntimeProviderValidationConfig
  ) => Record<string, string> | undefined;
  resolveModels: (payload: unknown) => string[];
  /** 中文：当前列表协议，用于同一响应的能力元数据转换，不增加网络请求。 */
  modelResolver?: ProviderModelCatalogResolver;
  /** 中文：将协议响应中的模型 ID 按 Provider 能力分域。 */
  modelCatalogResolver?: ProviderModelCatalogResolver;
  /** 中文：分页 Provider 的完整目录读取规则；未声明时只请求一次。 */
  pagination?: ProviderModelListPagination;
  /** 中文：Provider 声明的固定目录查询参数；数组值按协议重复追加。 */
  queryParams?: Record<string, string[]>;
  /** 中文：Provider 将业务能力域翻译成原生过滤条件。 */
  queryParamsByDomain?: Partial<
    Record<'ai' | 'embedding' | 'tts', Record<string, string[]>>
  >;
  /** 中文：当前 Provider 实际声明支持的模型能力域。 */
  modelDomains?: readonly ('ai' | 'embedding' | 'tts')[];
  /** 中文：同一 Manifest 声明的可执行语音服务，用于目录能力分域。 */
  ttsServices?: readonly ProviderTtsServiceManifest[];
  requireApiKey: boolean;
  /** 中文：模型能力发现策略；未声明时不额外请求 Provider。 */
  capabilityDiscovery?: ProviderModelCapabilityDiscovery;
  /** 中文：Provider 专属能力发现 Adapter；仅 provider_adapter 策略使用。 */
  capabilityDiscoveryAdapter?: ProviderModelCapabilityDiscoveryAdapter;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const normalizeModels = (values: unknown[]): string[] =>
  values.filter((value): value is string => typeof value === 'string');

const sanitizeBaseUrl = (baseUrl: string): string =>
  baseUrl.replace(/\/+$/, '');

/** 中文：按 Provider Manifest 声明的点路径读取非负数字分页元数据。 */
const readPaginationNumber = (
  /** 中文：模型目录接口返回的原始响应。 */
  payload: unknown,
  /** 中文：Manifest 声明的字段路径，例如 output.total。 */
  path: string | undefined
): number | undefined => {
  if (!path) {
    return undefined;
  }
  let current: unknown = payload;
  for (const segment of path.split('.')) {
    if (!isRecord(current)) {
      return undefined;
    }
    current = current[segment];
  }
  return typeof current === 'number' &&
    Number.isFinite(current) &&
    Number.isInteger(current) &&
    current >= 0
    ? current
    : undefined;
};

/** 中文：外部分页元数据异常时限制目录请求规模，避免无限请求。 */
const MAX_PROVIDER_MODEL_LIST_PAGES = 100;

/** 中文：模型目录请求的最长等待时间，避免 Provider 不响应时设置页永久等待。 */
export const PROVIDER_MODEL_LIST_TIMEOUT_MS = 10000;

const createLinkedAbortController = (signal?: AbortSignal) => {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) {
    controller.abort();
  } else {
    signal?.addEventListener('abort', abort, { once: true });
  }
  return {
    controller,
    cleanup: () => signal?.removeEventListener('abort', abort),
  };
};

type ProviderModelListRequest = {
  /** 中文：当前 Provider 的运行时验证配置。 */
  config: RuntimeProviderValidationConfig;
  /** 中文：由 Manifest 声明的模型目录请求策略。 */
  strategy: ProviderModelListStrategy;
  /** 中文：调用方取消本次模型目录请求时的信号。 */
  signal?: AbortSignal;
};

/**
 * 中文：把模型目录请求和能力发现放进同一个可取消、有限时的操作生命周期。
 * 目录调用和能力 Adapter 必须共享这个 signal，避免按模型数量无限累加等待。
 */
export const withProviderModelOperation = async <T>(input: {
  /** 中文：上层取消当前设置验证操作时沿用的信号。 */
  signal?: AbortSignal;
  /** 中文：在统一操作生命周期内执行目录或能力发现工作。 */
  operation: (signal: AbortSignal) => Promise<T>;
}): Promise<T> => {
  if (input.signal) {
    return input.operation(input.signal);
  }

  const { controller, cleanup } = createLinkedAbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    PROVIDER_MODEL_LIST_TIMEOUT_MS
  );
  try {
    return await input.operation(controller.signal);
  } finally {
    clearTimeout(timeoutId);
    cleanup();
  }
};

/** 中文：即使底层 Adapter 没有及时响应，也要让统一操作按 signal 结束。 */
const waitForProviderModelOperation = async <T>(
  promise: Promise<T>,
  signal?: AbortSignal
): Promise<T> => {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }
  return new Promise<T>((resolve, reject) => {
    const cleanup = () => signal.removeEventListener('abort', onAbort);
    const onAbort = () => {
      cleanup();
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      value => {
        cleanup();
        resolve(value);
      },
      error => {
        cleanup();
        reject(error);
      }
    );
  });
};

const fetchProviderModels = async (
  input: ProviderModelListRequest
): Promise<ProviderValidationResult> => {
  const { config, strategy } = input;
  if (!config.baseUrl) {
    return { ok: false, error: createProviderError('provider_not_configured') };
  }
  if (strategy.requireApiKey && !config.apiKey.trim()) {
    return { ok: false, error: createProviderError('provider_not_configured') };
  }
  try {
    if (
      strategy.pagination &&
      (!Number.isInteger(strategy.pagination.pageSize) ||
        strategy.pagination.pageSize <= 0)
    ) {
      throw new Error('provider_model_catalog_page_size_invalid');
    }

    const fetchPage = async (pageNo?: number) => {
      const endpoint = `${sanitizeBaseUrl(config.baseUrl)}${strategy.endpointPath}`;
      const url =
        strategy.pagination || strategy.queryParams
          ? new URL(endpoint)
          : undefined;
      if (url && strategy.queryParams) {
        for (const [name, values] of Object.entries(strategy.queryParams)) {
          url.searchParams.delete(name);
          for (const value of values) {
            url.searchParams.append(name, value);
          }
        }
      }
      if (url && strategy.pagination && pageNo !== undefined) {
        url.searchParams.set(strategy.pagination.pageParam, String(pageNo));
        url.searchParams.set(
          strategy.pagination.pageSizeParam,
          String(strategy.pagination.pageSize)
        );
      }
      if (
        strategy.modelResolver === 'ollama' &&
        strategy.endpointPath === '/api/tags'
      ) {
        const page = await fetchOllamaCatalogPage(
          url?.toString() ?? endpoint,
          strategy.resolveHeaders(config),
          input.signal
        );
        if (!page.ok)
          return { ok: false as const, error: strategy.mapError({ status: page.status }) };
        return {
          ok: true as const,
          payload: page.payload,
          models: normalizeModels(strategy.resolveModels(page.payload)),
        };
      }
      const response = await waitForProviderModelOperation(
        fetch(url?.toString() ?? endpoint, {
          method: 'GET',
          headers: strategy.resolveHeaders(config),
          signal: input.signal,
        }),
        input.signal
      );
      if (!response.ok) {
        return {
          ok: false as const,
          error: modelCatalogHttpError(
            response.status,
            response.headers.get('Retry-After'),
            strategy.mapError
          ),
        };
      }
      const payload = (await waitForProviderModelOperation(
        response.json(),
        input.signal
      )) as unknown;
      return {
        ok: true as const,
        payload,
        models: normalizeModels(strategy.resolveModels(payload)),
      };
    };

    const firstPage = await fetchPage(strategy.pagination ? 1 : undefined);
    if (!firstPage.ok) {
      return firstPage;
    }
    const models: string[] = [];
    const modelCapabilities: AuthModelCapabilities = {};
    let expectedTotal: number | undefined;
    const resolvedCatalogs = strategy.modelCatalogResolver
      ? { ai: [] as string[], embedding: [] as string[], tts: [] as string[] }
      : undefined;
    const appendPage = (page: {
      payload: unknown;
      models: string[];
    }): void => {
      models.push(...page.models);
      Object.assign(
        modelCapabilities,
        resolveModelListCapabilities(
          strategy.modelResolver ?? strategy.modelCatalogResolver,
          page.payload
        )
      );
      if (!strategy.modelCatalogResolver || !resolvedCatalogs) {
        return;
      }
      const pageCatalogs = resolveProviderModelCatalogs({
        resolver: strategy.modelCatalogResolver,
        payload: page.payload,
        models: page.models,
        modelDomains: strategy.modelDomains,
        ttsServices: strategy.ttsServices,
      });
      resolvedCatalogs.ai.push(...(pageCatalogs.ai ?? []));
      resolvedCatalogs.embedding.push(...(pageCatalogs.embedding ?? []));
      resolvedCatalogs.tts.push(...(pageCatalogs.tts ?? []));
    };
    appendPage(firstPage);
    const pagination = strategy.pagination;
    if (pagination) {
      const total = readPaginationNumber(
        firstPage.payload,
        pagination.totalPath
      );
      if (total === undefined) {
        throw new Error('provider_model_catalog_total_missing');
      }
      expectedTotal = total;
      const actualPageSize = pagination.pageSizePath
        ? readPaginationNumber(firstPage.payload, pagination.pageSizePath)
        : pagination.pageSize;
      if (actualPageSize === undefined || actualPageSize <= 0) {
        throw new Error('provider_model_catalog_page_size_missing');
      }
      const totalPages = Math.max(1, Math.ceil(total / actualPageSize));
      if (totalPages > MAX_PROVIDER_MODEL_LIST_PAGES) {
        throw new Error('provider_model_catalog_page_limit');
      }
      for (let pageNo = 2; pageNo <= totalPages; pageNo += 1) {
        const page = await fetchPage(pageNo);
        if (!page.ok) {
          return page;
        }
        appendPage(page);
      }
    }
    const uniqueModels = [...new Set(models)];
    // 中文：列表支持能力元数据时，空模型快照表示已发现但字段未知；
    // Ollama 仍按选中模型单独发现，不把 tags 当成完整能力探测。
    const metadataResolver =
      strategy.modelResolver ?? strategy.modelCatalogResolver;
    if (metadataResolver === 'openai' || metadataResolver === 'dashscope') {
      for (const model of uniqueModels) {
        modelCapabilities[model] ??= {};
      }
    }
    if (expectedTotal !== undefined && uniqueModels.length !== expectedTotal) {
      throw new Error('provider_model_catalog_incomplete');
    }
    const modelCatalogsByDomain = resolvedCatalogs
      ? {
          ai: [...new Set(resolvedCatalogs.ai)],
          embedding: [...new Set(resolvedCatalogs.embedding)],
          ...(resolvedCatalogs.tts.length
            ? { tts: [...new Set(resolvedCatalogs.tts)] }
            : {}),
        }
      : strategy.modelDomains?.length === 1
        ? { [strategy.modelDomains[0]]: uniqueModels }
        : undefined;
    return {
      ok: true,
      models: uniqueModels,
      ...(Object.keys(modelCapabilities).length ? { modelCapabilities } : {}),
      ...(modelCatalogsByDomain ? { modelCatalogsByDomain } : {}),
    };
  } catch (error) {
    return { ok: false, error: strategy.mapError(error) };
  }
};

export const listProviderModels = async (
  input: ProviderModelListRequest
): Promise<ProviderValidationResult> =>
  withProviderModelOperation({
    signal: input.signal,
    operation: signal => fetchProviderModels({ ...input, signal }),
  });

export const validateProviderByModelList = async (
  input: ProviderModelListRequest
): Promise<ProviderValidationResult> =>
  withProviderModelOperation({
    signal: input.signal,
    operation: async signal => {
      const listed = await fetchProviderModels({ ...input, signal });
      if (!listed.ok) {
        return listed;
      }
      if (!listed.models || listed.models.length === 0) {
        return {
          ok: false,
          error: createProviderError('provider_not_configured'),
        };
      }
      return listed;
    },
  });

export const validateProviderModelByList = async (
  input: ProviderModelListRequest
): Promise<ProviderModelValidationResult> =>
  withProviderModelOperation({
    signal: input.signal,
    operation: async signal => {
      if (!input.config.model) {
        return {
          ok: false,
          error: createProviderError('provider_not_configured'),
        };
      }
      const listed = await fetchProviderModels({ ...input, signal });
      if (!listed.ok) {
        return { ok: false, error: listed.error };
      }
      const hasModel = listed.models?.includes(input.config.model);
      if (!hasModel) {
        return {
          ok: false,
          error: createProviderError('provider_not_configured'),
        };
      }
      if (!input.strategy.capabilityDiscovery) {
        const capability = listed.modelCapabilities?.[input.config.model];
        return {
          ok: true,
          ...(capability
            ? {
                modelCapabilities: { [input.config.model]: capability },
              }
            : {}),
        };
      }
      const modelCapabilities = await waitForProviderModelOperation(
        discoverProviderModelCapabilities({
          strategy: input.strategy.capabilityDiscovery,
          config: input.config,
          models: [input.config.model],
          signal,
          capabilityDiscoveryAdapter: input.strategy.capabilityDiscoveryAdapter,
        }),
        signal
      );
      return Object.keys(modelCapabilities).length > 0
        ? { ok: true, modelCapabilities }
        : { ok: true };
    },
  });

export const resolveOpenAiStyleModels = (payload: unknown): string[] => {
  if (!isRecord(payload)) {
    return [];
  }
  const data = Array.isArray(payload.data) ? payload.data : [];
  return data
    .map(item => (isRecord(item) ? item.id : undefined))
    .filter((item): item is string => typeof item === 'string');
};

/**
 * 中文：解析 DashScope 原生模型目录响应中的模型 ID。
 * @param payload 中文：DashScope 原生 GET /api/v1/models 返回的响应体。
 */
export const resolveDashScopeModels = (payload: unknown): string[] => {
  if (!isRecord(payload) || !isRecord(payload.output)) {
    return [];
  }
  const models = Array.isArray(payload.output.models)
    ? payload.output.models
    : [];
  return models
    .map(item => (isRecord(item) ? item.model : undefined))
    .filter((item): item is string => typeof item === 'string');
};

export const resolveOllamaModels = (payload: unknown): string[] => {
  if (!isRecord(payload)) {
    return [];
  }
  const data = Array.isArray(payload.models) ? payload.models : [];
  return data
    .map(item => (isRecord(item) ? item.name : undefined))
    .filter((item): item is string => typeof item === 'string');
};

export const discoverProviderModelCapabilities = async (input: {
  /** 中文：Manifest 声明的能力发现协议。 */
  strategy: ProviderModelCapabilityDiscovery;
  /** 中文：当前 Provider 的验证配置。 */
  config: RuntimeProviderValidationConfig;
  /** 中文：模型列表接口返回的精确模型标签。 */
  models: string[];
  /** 中文：调用方取消能力发现时的信号。 */
  signal?: AbortSignal;
  /** 中文：Manifest 选择 provider_adapter 时注入的 Provider 能力发现实现。 */
  capabilityDiscoveryAdapter?: ProviderModelCapabilityDiscoveryAdapter;
}): Promise<AuthModelCapabilities> => {
  if (
    input.strategy !== 'provider_adapter' ||
    !input.capabilityDiscoveryAdapter
  ) {
    throw new Error('missing_model_capability_adapter');
  }
  return input.capabilityDiscoveryAdapter(input);
};
