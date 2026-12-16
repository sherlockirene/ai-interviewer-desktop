// AI settings snapshot and normalization helpers for preload.
import { ipcRenderer } from 'electron';

import type {
  AiReasoningPreference,
  AiTaskParameterConfig,
  AiTaskType,
} from 'lib/ai/types';

import type { AiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';
import { normalizeAiProviderId } from 'shared/ai/providerId';
import type { AiProviderId, AiRuntimeProviderId } from 'shared/ai/types';
import type {
  AuthAiReserveEstimate,
  AuthAiReservePolicy,
  AuthModelCapabilities,
} from 'shared/auth/types';
import type {
  CapabilityBinding,
  CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';
import type { CapabilityModelCatalogs } from 'shared/capabilities/modelCatalog';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import { normalizeDashScopeNativeBaseUrl } from 'shared/providers/dashScopeBaseUrl';
import {
  type AiProviderLegacySnapshotFields,
  hasLegacyAiProviderConfigFields,
  normalizeAiProviderConfigsFromSnapshot,
} from 'shared/settings/aiProviderConfigMigration';
import { SETTINGS_IPC_CHANNELS } from 'shared/settings/ipc';
import { preloadLogger } from '../../logger';

export const SETTINGS_STORAGE_KEY = 'settings.v1';

export type RuntimeProviderConfigValue = {
  /** 中文：Provider 请求所需的运行时凭证、地址和模型。 */
  apiKey: string;
  baseUrl: string;
  model: string;
  modelCapabilities?: AuthModelCapabilities;
};

/** 中文：Preload 设置快照仅包含非敏感 Provider 配置，不包含 API Key。 */
export type AiSettingsProviderConfigMap = Partial<
  Record<AiProviderId, { baseUrl?: string; model?: string }>
>;

/**
 * 中文：执行层可见的 AI 设置快照；旧版顶层字段不属于这个契约。
 */
export type AiSettingsSnapshot = {
  /** 中文：设置边界冻结的 AI 完整能力绑定索引。 */
  capabilityBindingsById?: Record<string, CapabilityBinding>;
  /** 中文：设置边界冻结的 AI 完整能力选择；缺失表示当前没有可执行选择。 */
  capabilitySelectionByDomain?: {
    ai?: CapabilitySelection;
  };
  /** 中文：按任务冻结的正式 AI Selection；缺省任务继承能力域选择。 */
  capabilitySelectionByTask?: Partial<Record<AiTaskType, CapabilitySelection>>;
  /** 中文：按 AI Provider 与 BYOK/Server 来源隔离的可用模型目录。 */
  capabilityModelCatalogs?: CapabilityModelCatalogs;
  aiAvailableProviders?: AiProviderId[];
  aiLastValidatedAt?: Partial<Record<AiProviderId, number | null>>;
  aiServerManagedProviders?: AiProviderId[];
  selectedModelByDomain?: {
    ai?: unknown;
    embedding?: unknown;
  };
  availableProvidersByDomain?: {
    ai?: unknown;
  };
  serverManagedProvidersByDomain?: {
    ai?: AiProviderId[];
  };
  providerSourceByDomain?: {
    ai?: unknown;
  };
  providerHealthByDomain?: {
    ai?: unknown;
  };
  lastValidatedAtByDomain?: {
    ai?: unknown;
  };
  aiServerDualChannelPricingProviders?: AiProviderId[];
  aiServerReserveEstimates?: Partial<
    Record<AiProviderId, AuthAiReserveEstimate>
  >;
  aiServerReservePolicies?: Partial<Record<AiProviderId, AuthAiReservePolicy>>;
  /** 中文：设置层按 Provider 和 BYOK/Server 来源隔离的模型能力快照。 */
  aiModelCapabilitiesBySource?: AiModelCapabilitiesBySource;
  /** 中文：全局默认思考意图，任务参数可独立覆盖。 */
  aiDefaultReasoning?: AiReasoningPreference;
  /** 按 Provider、模型和任务保存的 AI 资源覆盖。 */
  aiTaskParameterConfig?: AiTaskParameterConfig;
  /** 中文：持久化设置仅提供地址和模型；密钥必须由冻结路由从安全仓库解析。 */
  providerConfigs?: AiSettingsProviderConfigMap;
  ollamaServerBaseUrl?: string;
  systemPrompt?: string;
};

/** 中文：持久化读取边界仍允许识别历史字段，但不得把它们返回给执行层。 */
type PersistedAiSettingsSnapshot = AiProviderLegacySnapshotFields &
  AiSettingsSnapshot & {
    /** 中文：旧活动 Provider 镜像仅由设置快照迁移消费，不交给执行层。 */
    selectedProviderByDomain?: {
      ai?: unknown;
    };
    /** 中文：旧版顶层 AI Provider 选择。 */
    aiProvider?: unknown;
    /** 中文：旧版顶层 Provider 来源映射。 */
    aiProviderSource?: unknown;
    /** 中文：旧版未区分来源的模型能力快照，只允许在读取边界丢弃。 */
    aiModelCapabilities?: unknown;
    /** 中文：旧版未区分能力域和来源的模型目录，只允许在读取边界丢弃。 */
    providerAvailableModels?: unknown;
    /** 中文：旧字符串型任务模型配置只允许由设置迁移边界消费。 */
    aiTaskModelConfig?: unknown;
  };

type PersistedSettings = {
  state?: PersistedAiSettingsSnapshot;
  version?: number;
};

let hasLoggedProviderConfigs = false;

export const normalizeProviderId = (value: unknown): AiProviderId => {
  return normalizeAiProviderId(value) ?? 'openai';
};

const normalizeProviderList = (value: unknown): AiProviderId[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  const next = new Set<AiProviderId>();
  for (const item of value) {
    next.add(normalizeProviderId(item));
  }
  return Array.from(next);
};

const normalizeProviderSource = (
  value: unknown
): Partial<Record<AiProviderId, 'byok' | 'server'>> => {
  if (!value || typeof value !== 'object') {
    return {};
  }
  const raw = value as Record<string, unknown>;
  const source: Partial<Record<AiProviderId, 'byok' | 'server'>> = {};
  for (const [providerId, next] of Object.entries(raw)) {
    if (next !== 'byok' && next !== 'server') {
      continue;
    }
    source[normalizeProviderId(providerId)] = next;
  }
  return source;
};

const normalizeLastValidatedAt = (
  value: unknown
): Partial<Record<AiProviderId, number | null>> => {
  if (!value || typeof value !== 'object') {
    return {};
  }
  const raw = value as Record<string, unknown>;
  const result: Partial<Record<AiProviderId, number | null>> = {};
  for (const [providerId, validatedAt] of Object.entries(raw)) {
    if (typeof validatedAt !== 'number' && validatedAt !== null) {
      continue;
    }
    result[normalizeProviderId(providerId)] = validatedAt;
  }
  return result;
};

const normalizeServerReserveEstimates = (
  value: unknown
): Partial<Record<AiProviderId, AuthAiReserveEstimate>> => {
  if (!value || typeof value !== 'object') {
    return {};
  }
  const raw = value as Record<string, unknown>;
  const result: Partial<Record<AiProviderId, AuthAiReserveEstimate>> = {};
  for (const [providerId, estimate] of Object.entries(raw)) {
    const normalizedProviderId = normalizeAiProviderId(providerId);
    if (!normalizedProviderId) {
      continue;
    }
    if (!estimate || typeof estimate !== 'object' || Array.isArray(estimate)) {
      continue;
    }
    const parsed = estimate as {
      defaultAmount?: unknown;
      modelAmounts?: unknown;
    };
    if (
      typeof parsed.defaultAmount !== 'number' ||
      !Number.isFinite(parsed.defaultAmount) ||
      parsed.defaultAmount <= 0
    ) {
      continue;
    }
    const modelAmounts: Record<string, number> = {};
    if (
      parsed.modelAmounts &&
      typeof parsed.modelAmounts === 'object' &&
      !Array.isArray(parsed.modelAmounts)
    ) {
      for (const [model, amount] of Object.entries(parsed.modelAmounts)) {
        if (
          typeof amount === 'number' &&
          Number.isFinite(amount) &&
          amount > 0
        ) {
          modelAmounts[model] = amount;
        }
      }
    }
    result[normalizedProviderId] = {
      defaultAmount: parsed.defaultAmount,
      modelAmounts,
    };
  }
  return result;
};

const normalizeServerReservePolicies = (
  value: unknown
): Partial<Record<AiProviderId, AuthAiReservePolicy>> => {
  if (!value || typeof value !== 'object') {
    return {};
  }
  const raw = value as Record<string, unknown>;
  const result: Partial<Record<AiProviderId, AuthAiReservePolicy>> = {};
  for (const [providerId, policy] of Object.entries(raw)) {
    const normalizedProviderId = normalizeAiProviderId(providerId);
    if (!normalizedProviderId) {
      continue;
    }
    if (!policy || typeof policy !== 'object' || Array.isArray(policy)) {
      continue;
    }
    const parsed = policy as {
      defaultOutputTokens?: unknown;
      modelOutputTokens?: unknown;
    };
    if (
      typeof parsed.defaultOutputTokens !== 'number' ||
      !Number.isFinite(parsed.defaultOutputTokens) ||
      parsed.defaultOutputTokens < 0
    ) {
      continue;
    }
    const modelOutputTokens: Record<string, number> = {};
    if (
      parsed.modelOutputTokens &&
      typeof parsed.modelOutputTokens === 'object' &&
      !Array.isArray(parsed.modelOutputTokens)
    ) {
      for (const [model, amount] of Object.entries(parsed.modelOutputTokens)) {
        if (
          typeof amount === 'number' &&
          Number.isFinite(amount) &&
          amount >= 0
        ) {
          modelOutputTokens[model] = amount;
        }
      }
    }
    result[normalizedProviderId] = {
      defaultOutputTokens: parsed.defaultOutputTokens,
      modelOutputTokens,
    };
  }
  return result;
};

const normalizeSnapshot = (
  snapshot: PersistedAiSettingsSnapshot
): AiSettingsSnapshot => {
  const normalizedLegacySource = normalizeProviderSource(
    snapshot.aiProviderSource
  );
  const normalizedDomainSource = normalizeProviderSource(
    snapshot.providerSourceByDomain?.ai
  );
  const normalizedAiProviderSource = {
    ...normalizedLegacySource,
    ...normalizedDomainSource,
  };
  const {
    selectedProviderByDomain: _legacySelectedProviderByDomain,
    aiProvider: _legacyAiProvider,
    aiProviderSource: _legacyAiProviderSource,
    aiModelCapabilities: _legacyAiModelCapabilities,
    providerAvailableModels: _legacyProviderAvailableModels,
    aiTaskModelConfig: _legacyTaskModelConfig,
    openAiApiKey: _openAiApiKey,
    openAiBaseUrl: _openAiBaseUrl,
    openAiModel: _openAiModel,
    claudeApiKey: _claudeApiKey,
    claudeBaseUrl: _claudeBaseUrl,
    claudeModel: _claudeModel,
    ollamaApiKey: _ollamaApiKey,
    ollamaBaseUrl: _ollamaBaseUrl,
    ollamaModel: _ollamaModel,
    volcengineApiKey: _volcengineApiKey,
    volcengineBaseUrl: _volcengineBaseUrl,
    volcengineModel: _volcengineModel,
    aliyunApiKey: _aliyunApiKey,
    aliyunBaseUrl: _aliyunBaseUrl,
    aliyunModel: _aliyunModel,
    ...snapshotWithoutLegacyFields
  } = snapshot;
  void _legacySelectedProviderByDomain;
  void _legacyProviderAvailableModels;
  void _legacyTaskModelConfig;
  return {
    ...snapshotWithoutLegacyFields,
    /** 中文：领域来源在读取边界合并旧数据，之后不再由执行层回读旧镜像。 */
    providerSourceByDomain: {
      ...snapshot.providerSourceByDomain,
      ai: normalizedAiProviderSource,
    },
    aiAvailableProviders: normalizeProviderList(
      snapshot.availableProvidersByDomain?.ai ?? snapshot.aiAvailableProviders
    ),
    // 中文：领域校验时间优先，避免旧镜像把领域状态回写成过期结果。
    aiLastValidatedAt: {
      ...normalizeLastValidatedAt(snapshot.aiLastValidatedAt),
      ...normalizeLastValidatedAt(snapshot.lastValidatedAtByDomain?.ai),
    },
    aiServerDualChannelPricingProviders: normalizeProviderList(
      snapshot.aiServerDualChannelPricingProviders
    ),
    aiServerReserveEstimates: normalizeServerReserveEstimates(
      snapshot.aiServerReserveEstimates
    ),
    aiServerReservePolicies: normalizeServerReservePolicies(
      snapshot.aiServerReservePolicies
    ),
    providerConfigs: normalizeAiProviderConfigsFromSnapshot({
      snapshot,
      normalizeProviderId,
    }),
  };
};

const PROVIDER_ENV_FALLBACKS: Record<
  string,
  { baseUrl?: string; model?: string }
> = {
  openai: {
    baseUrl: process.env.OPENAI_BASE_URL,
    model: process.env.OPENAI_MODEL,
  },
  claude: {
    baseUrl: process.env.CLAUDE_BASE_URL,
    model: process.env.CLAUDE_MODEL,
  },
};

export const readSettingsSnapshot = async (): Promise<AiSettingsSnapshot> => {
  try {
    const raw = await ipcRenderer.invoke(
      SETTINGS_IPC_CHANNELS.getItem,
      SETTINGS_STORAGE_KEY
    );
    if (typeof raw !== 'string' || raw.length === 0) {
      return {};
    }
    const parsed = JSON.parse(raw) as PersistedSettings;
    if (!parsed || typeof parsed !== 'object') {
      return {};
    }
    const normalized = normalizeSnapshot(parsed.state ?? {});
    if (!hasLoggedProviderConfigs) {
      const state = parsed.state ?? {};
      const hasLegacyConfig = hasLegacyAiProviderConfigFields(state);
      const hasSchemaConfig =
        typeof state.providerConfigs === 'object' &&
        state.providerConfigs !== null;
      const providerConfigKeys = Object.keys(
        normalized.providerConfigs ?? {}
      ).filter(providerId => {
        const config =
          normalized.providerConfigs?.[
            providerId as keyof typeof normalized.providerConfigs
          ];
        return Boolean(config?.baseUrl || config?.model);
      });
      preloadLogger.info('[ai-config] snapshot normalized', {
        providerConfigs: {
          keys: providerConfigKeys,
        },
        configMigrationApplied: hasLegacyConfig && !hasSchemaConfig,
      });
      hasLoggedProviderConfigs = true;
    }
    return normalized;
  } catch {
    return {};
  }
};

/**
 * 按 providerId 解析运行时配置，避免新增 provider 时扩散专属函数。
 */
export const resolveRuntimeProviderConfig = <
  TProviderId extends AiRuntimeProviderId,
>(
  snapshot: AiSettingsSnapshot,
  providerId: TProviderId,
  override?: Partial<RuntimeProviderConfigValue>
): RuntimeProviderConfigValue => {
  const schemaConfig: {
    baseUrl?: string;
    model?: string;
    modelCapabilities?: AuthModelCapabilities;
  } = snapshot.providerConfigs?.[providerId] ?? {};
  const envFallback = PROVIDER_ENV_FALLBACKS[providerId] ?? {};
  const manifestDefaults = resolveBuiltinAiProviderManifest(
    String(providerId)
  )?.runtimeDefaults;
  const defaults = manifestDefaults ?? {
    baseUrl: '',
    model: '',
  };
  const defaultModel =
    defaults.model ||
    ('defaultModels' in defaults && defaults.defaultModels?.[0]) ||
    '';
  const configuredBaseUrl =
    override?.baseUrl ??
    schemaConfig.baseUrl ??
    envFallback.baseUrl ??
    defaults.baseUrl;
  return {
    /** 中文：API Key 只能来自本次显式注入，设置快照和环境变量都不提供密钥。 */
    apiKey: override?.apiKey ?? '',
    baseUrl:
      providerId === 'aliyun'
        ? normalizeDashScopeNativeBaseUrl(configuredBaseUrl)
        : configuredBaseUrl,
    model:
      override?.model ??
      schemaConfig.model ??
      envFallback.model ??
      defaultModel,
    modelCapabilities:
      override?.modelCapabilities ?? schemaConfig.modelCapabilities,
  };
};
