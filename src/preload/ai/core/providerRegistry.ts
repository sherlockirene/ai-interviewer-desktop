// Registry for preload AI runtime providers.
import type { AiProviderTransport } from 'lib/ai/AiProvider';
import { defaultAiServiceStreamFallbackPolicy } from 'lib/ai/aiServiceProviderExecution';
import {
  BUILTIN_AI_PROVIDER_IDS,
  PROVIDER_MANIFESTS,
  PROVIDER_MODULES,
} from 'lib/ai/providers/__registry__';
import type { AiRuntimeProviderId, BuiltinAiProviderId } from 'shared/ai/types';
import type { AppError } from 'shared/appError';
import { listProviderIdsByDomain } from 'shared/providers';
import { validateProviderAdapter } from 'shared/providers/adapter';
import type { BuiltinAiProviderManifest } from 'shared/providers/types';
import type { RuntimeProviderConfigValue } from './aiConfig';
import {
  type AiCapabilityProviderRegistration,
  type AiCapabilityRegistry,
  createAiCapabilityRegistry,
} from './capabilityProviderRegistry';

/** 中文：运行时 Provider 标识；内置 Provider 是其中一部分，扩展项也使用同一类型。 */
export type RuntimeProviderId = AiRuntimeProviderId;
export type RuntimeProviderConfig = RuntimeProviderConfigValue;

export type RuntimeProviderFactory = (
  /** 当前请求的 Provider 运行配置。 */
  config: RuntimeProviderConfig,
  /** 当前任务的取消信号提供器。 */
  signalProvider: () => AbortSignal | undefined
) => AiProviderTransport;

export type StreamFallbackDecision = 'fallback' | 'throw';

export type StreamFallbackPolicy = (error: unknown) => StreamFallbackDecision;

export type ProviderRegistryItem = {
  /** Provider 稳定标识。 */
  providerId: RuntimeProviderId;
  /** 创建具体协议 Provider，并注入当前任务的取消信号。 */
  createRuntimeProvider: RuntimeProviderFactory;
  /** 对流式传输错误做一次性回退或终止决策。 */
  streamFallbackPolicy: StreamFallbackPolicy;
  /** 根据 manifest endpoint 和运行配置生成请求目标。 */
  resolveRequestTarget: (
    /** 当前 Provider 的运行配置。 */
    config: RuntimeProviderConfigValue
  ) => {
    requestUrl: string;
    requestModel: string;
  };
  /** 校验当前来源下请求所需的模型和凭证。 */
  validateConfigForSource: (input: {
    /** 当前 Provider 的运行配置。 */
    config: RuntimeProviderConfigValue;
    /** 本次请求选择的 BYOK 或 Server 来源。 */
    source: 'byok' | 'server';
  }) =>
    | { ok: true }
    | {
        ok: false;
        errorCode: AppError['code'];
        reason: 'missing_credentials' | 'missing_model';
      };
  /** 判断设置层已经冻结的 BYOK 或 Server 来源是否由该 Provider 支持。 */
  supportsSource: (
    /** 中文：待校验的设置层最终来源。 */
    source: 'byok' | 'server'
  ) => boolean;
  /** 把供应商原始错误转换为统一应用错误。 */
  mapProviderError: (
    /** Provider transport 抛出的原始错误。 */
    error: unknown
  ) => AppError;
  /** 是否允许控制面下发并覆盖请求目标地址。 */
  supportsServerBindingEndpoint: boolean;
  applyServerBindingEndpoint?: (
    config: RuntimeProviderConfigValue,
    endpoint: string
  ) => RuntimeProviderConfigValue;
  resolveApiKeyForByok?: (config: RuntimeProviderConfigValue) => string;
  applyApiKeyForByok?: (
    config: RuntimeProviderConfigValue,
    apiKey: string
  ) => RuntimeProviderConfigValue;
  resolveServerBindingEndpoint?: (input: {
    ollamaServerBaseUrl?: string;
  }) => string | null;
};

/** 中文：装配根追加的 LLM Provider 运行时实现；不参与设置和业务逻辑。 */
export type AiProviderRuntimeRegistration = AiCapabilityProviderRegistration<
  /** 中文：由 Provider Adapter/manifest 组装出的运行时能力条目。 */
  Omit<ProviderRegistryItem, 'providerId'>
>;

/** 中文：LLM Registry 的运行时装配参数；所有实现都必须显式传入。 */
export type CreateAiProviderRegistryOptions = {
  /** 中文：由唯一 ProviderPackage 装配根投影出的 LLM Provider 条目。 */
  providerRegistrations?: readonly AiProviderRuntimeRegistration[];
};

/** 中文：LLM 运行时注册表；选择、校验和执行都必须使用同一份实例。 */
export type AiProviderRegistry = AiCapabilityRegistry<
  RuntimeProviderId,
  RuntimeProviderId,
  ProviderRegistryItem
> &
  Readonly<{
    /** 中文：判断设置层的 Provider 标识是否存在运行时适配器。 */
    isRuntimeProvider: (value: unknown) => value is RuntimeProviderId;
  }>;

/** 中文：由共享 Manifest 能力域声明派生，拒绝纯 TTS 进入 LLM 域。 */
const AI_PROVIDER_ID_SET = new Set(listProviderIdsByDomain('ai'));
/** 中文：保留静态内置身份类型，同时仅装配 AI 域 Provider。 */
const BUILTIN_LLM_PROVIDER_IDS = BUILTIN_AI_PROVIDER_IDS.filter(providerId =>
  AI_PROVIDER_ID_SET.has(providerId)
);

/** 读取 Provider 错误中可用于稳定策略判断的状态码。 */
const resolveStreamErrorStatus = (
  /** Provider stream transport 抛出的原始错误。 */
  error: unknown
): number | undefined => {
  if (typeof error !== 'object' || error === null) {
    return undefined;
  }
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' ? status : undefined;
};

/** 判断终止类错误；这些错误不能重复发起同任务请求。 */
const shouldThrowStreamFallback = (
  /** Provider stream transport 抛出的原始错误。 */
  error: unknown
): boolean => {
  if (error instanceof Error && error.name === 'AbortError') {
    return true;
  }
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const payload = error as {
    /** 统一任务执行层标记的超时。 */
    __aiTimeout?: unknown;
    /** Provider 或协议层错误码。 */
    code?: unknown;
    /** Provider 或协议层错误原因。 */
    reason?: unknown;
  };
  if (payload.__aiTimeout === true) {
    return true;
  }
  const errorMessage = error instanceof Error ? error.message : '';
  const normalized =
    `${payload.code ?? ''} ${payload.reason ?? ''} ${errorMessage}`.toLowerCase();
  if (
    normalized.includes('cancelled') ||
    normalized.includes('aborted') ||
    normalized.includes('user_interrupt') ||
    normalized.includes('superseded') ||
    normalized.includes('quota') ||
    normalized.includes('parse') ||
    normalized.includes('schema') ||
    normalized.includes('invalid')
  ) {
    return true;
  }
  return [401, 403, 429].includes(resolveStreamErrorStatus(error) ?? -1);
};

/**
 * 统一 Provider stream fallback 策略；只允许同任务的一次性 transport 回退。
 * 业务解析失败、QA 字段校验和其他任务契约不会进入这里。
 */
const RUNTIME_STREAM_FALLBACK_POLICY: StreamFallbackPolicy = (
  /** 当前 Provider stream transport 抛出的原始错误。 */
  error
) =>
  shouldThrowStreamFallback(error)
    ? 'throw'
    : defaultAiServiceStreamFallbackPolicy(error);

/** 从生成 Registry 读取 Provider manifest，确保运行时和共享声明来自同一份 YAML。 */
const getProviderManifest = (
  /** 需要解析运行时声明的 Provider 标识。 */
  providerId: BuiltinAiProviderId
): BuiltinAiProviderManifest => {
  const manifest = PROVIDER_MANIFESTS[providerId];
  if (!manifest) {
    throw new Error(
      `Provider "${providerId}" not found in generated manifests`
    );
  }
  return manifest as BuiltinAiProviderManifest;
};

const createAiProviderRuntimeEntry = (
  /** 需要构造运行时能力的 Provider 标识。 */
  providerId: BuiltinAiProviderId
): Omit<ProviderRegistryItem, 'providerId'> => {
  const manifest = getProviderManifest(providerId);

  const module = PROVIDER_MODULES[providerId as keyof typeof PROVIDER_MODULES];
  validateProviderAdapter(module, providerId);

  // Provider module 只提供协议实现，source、endpoint 和绑定能力统一由 manifest 声明。
  const mod = module as typeof module & {
    normalizeByokApiKey?: (apiKey: string) => string;
  };

  return {
    createRuntimeProvider: mod.createProvider,
    streamFallbackPolicy: RUNTIME_STREAM_FALLBACK_POLICY,
    resolveRequestTarget: config => ({
      requestUrl: `${config.baseUrl}${manifest.requestPolicy.endpoint}`,
      requestModel: config.model,
    }),
    supportsSource: source => manifest.sourceCapabilities[source],
    validateConfigForSource: ({ config, source }) => {
      if (!config.model) {
        return {
          ok: false,
          errorCode: 'provider_not_configured',
          reason: 'missing_model',
        };
      }
      if (
        source === 'byok' &&
        manifest.requestPolicy.byokApiKeyRequired &&
        !config.apiKey.trim()
      ) {
        return {
          ok: false,
          errorCode: 'provider_not_configured',
          reason: 'missing_credentials',
        };
      }
      return { ok: true };
    },
    mapProviderError: mod.mapProviderError,
    supportsServerBindingEndpoint:
      manifest.requestPolicy.serverBinding?.supported ?? false,
    applyServerBindingEndpoint: manifest.requestPolicy.serverBinding?.supported
      ? (config, endpoint) => ({ ...config, baseUrl: endpoint })
      : undefined,
    resolveServerBindingEndpoint: manifest.requestPolicy.serverBinding
      ?.supported
      ? snapshot => {
          const field = manifest.requestPolicy.serverBinding?.snapshotField;
          if (field && field in snapshot) {
            const value = (snapshot as Record<string, string>)[field];
            if (typeof value === 'string') {
              const trimmed = value.trim();
              // Remove trailing slashes like old implementation
              return trimmed.length > 0 ? trimmed.replace(/\/+$/, '') : null;
            }
          }
          return null;
        }
      : undefined,
    resolveApiKeyForByok: config => {
      const apiKey = config.apiKey;
      return mod.normalizeByokApiKey?.(apiKey) ?? apiKey;
    },
    applyApiKeyForByok: (config, apiKey) => ({ ...config, apiKey }),
  };
};

/**
 * 中文：创建内置 LLM Provider 的统一 Package 注册项。
 *
 * 这是 LLM 进入跨能力 ProviderPackage 的唯一内置装配入口；调用方只拿到
 * `providerId + entry`，不会再绕过 Package 直接拼接单个 Provider 条目。
 */
export const createBuiltinAiProviderRegistrations =
  (): readonly AiProviderRuntimeRegistration[] =>
    BUILTIN_LLM_PROVIDER_IDS.map(providerId => ({
      /** 中文：Provider 身份来自生成的内置 Provider 清单。 */
      providerId,
      /** 中文：协议实现和 manifest 策略由统一的 LLM 条目构造器组合。 */
      entry: createAiProviderRuntimeEntry(providerId),
    }));

/** 中文：归一化装配根传入的运行时 Provider 标识。 */
const normalizeRuntimeProviderId = (value: string): RuntimeProviderId =>
  value.trim().toLowerCase() as RuntimeProviderId;

/**
 * 中文：创建 LLM 运行时注册表。
 *
 * 生成的 manifest 负责内置 LLM Provider 的协议声明；具体运行时条目由
 * 唯一 ProviderPackage 装配根显式传入，Registry 不再偷偷创建默认项。
 */
export const createAiProviderRegistry = (
  /** 中文：本次应用实例完整的 LLM 运行时注册项。 */
  options: CreateAiProviderRegistryOptions = {}
): AiProviderRegistry => {
  const entries = new Map<RuntimeProviderId, ProviderRegistryItem>();
  const providerIds: RuntimeProviderId[] = [];
  for (const registration of options.providerRegistrations ?? []) {
    const providerId = normalizeRuntimeProviderId(registration.providerId);
    if (!providerId) {
      throw new Error('ai_provider_registration_id_cannot_be_empty');
    }
    if (entries.has(providerId)) {
      throw new Error(`duplicate_ai_provider_registration:${providerId}`);
    }
    entries.set(providerId, {
      providerId,
      ...registration.entry,
    });
    providerIds.push(providerId);
  }

  const registry = createAiCapabilityRegistry<
    RuntimeProviderId,
    RuntimeProviderId,
    ProviderRegistryItem
  >({
    /** 中文：LLM Provider 注册表属于文本生成能力域。 */
    domain: 'ai',
    /** 中文：Provider 键来自唯一装配根传入的完整注册项。 */
    keys: providerIds,
    /** 中文：设置层输入归一化后只允许解析当前运行时已注册的 Provider。 */
    normalizeQuery: query =>
      typeof query === 'string' ? normalizeRuntimeProviderId(query) : null,
    /** 中文：解析结果只来自当前 Registry，不创建隐式替代实现。 */
    resolveKey: key => {
      const entry = entries.get(key);
      if (!entry) {
        throw new Error(`Provider "${key}" not found in runtime registry`);
      }
      return entry;
    },
    /** 中文：未知 LLM Provider 显式失败，不创建隐式替代实现。 */
    createMissingError: key =>
      new Error(`Provider "${key}" not found in runtime registry`),
  });

  return Object.freeze({
    ...registry,
    /** 中文：保留 LLM 选择层需要的类型守卫，不增加第二套查找逻辑。 */
    isRuntimeProvider: (value: unknown): value is RuntimeProviderId =>
      registry.has(value),
  });
};
