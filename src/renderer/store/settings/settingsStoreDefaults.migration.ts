import {
  DEFAULT_AI_MAX_OUTPUT_TOKENS,
  normalizeAiReasoningPreference,
  normalizeAiTokenLimit,
} from 'lib/ai/aiTaskParameterConfig';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import type { AiTaskType } from 'lib/ai/types';
import { createInterviewKnowledgeBase } from 'lib/memory/knowledgeBase';
import { INTERVIEW_KNOWLEDGE_BASE_ID } from 'lib/memory/knowledgeBase';
import {
  MAX_LONG_TERM_RETRIEVAL_RESULTS,
  MAX_SHORT_TERM_MEMORY_TURNS,
  normalizeMemorySettingLimit,
} from 'lib/memory/memorySettingLimits';
import {
  normalizeInterfaceFontFamily,
  normalizeInterfaceFontScale,
} from 'renderer/shared/ui/theme/interfaceTypography';
import { normalizeThemePreferences } from 'renderer/shared/ui/theme/themePreferences';
import { normalizeAiModelCapabilitiesBySource } from 'shared/ai/modelCapabilities';
import {
  isBuiltinAiProviderId,
  normalizeAiProviderId,
} from 'shared/ai/providerId';
// Migration factory for settings snapshot persistence payloads.
import type { AiProviderId } from 'shared/ai/types';
import {
  type CapabilityBinding,
  type CapabilitySelection,
  createCapabilityBinding,
  resolveCapabilitySelectionBinding,
} from 'shared/capabilities/capabilitySelection';
import { migrateLegacyCapabilitySelectionState } from 'shared/capabilities/capabilitySelectionMigration';
import { normalizeCapabilityModelCatalogs } from 'shared/capabilities/modelCatalog';
import { filterProviderIdsByDomain } from 'shared/providers';
import {
  type AiProviderLegacySnapshotFields,
  normalizeAiProviderConfigsFromSnapshot,
} from 'shared/settings/aiProviderConfigMigration';
import { normalizeAutoQuestionSilenceMs } from 'shared/stt/automaticQuestionSilence';
import {
  STT_PROVIDER_CAPABILITIES,
  isSttLocalOnlyProvider,
  isSttSourceSupported,
} from 'shared/stt/providerCapabilities';
import { normalizeSttTuningConfig } from 'shared/stt/sttTuningConfig';
import {
  STT_TUNING_PRESET_IDS,
  type SttTuningPresetResolvedId,
  resolveSttTuningPresetId,
} from 'shared/stt/sttTuningPresets';
import type { SttProviderId } from 'shared/stt/types';
import { normalizeTtsVoicePreferences } from 'shared/tts/providerCapabilities';
import { migrateAiTaskParameters } from './settingsAiBudgetMigration';
import type {
  AuthenticatedDomainSelectionByUser,
  CapabilityDomain,
  SelectedServiceByDomain,
  SettingsSnapshot,
} from './settingsStoreDefaults';
import type {
  EmbeddingProviderId,
  ProviderSource,
  SttProviderSource,
} from './useSettingsStore';

type LegacyAuthenticatedProviderSelection = {
  provider: AiProviderId | null;
  source: ProviderSource | null;
};

type LegacyAuthenticatedSttProviderSelection = {
  provider: SttProviderId | null;
  source: ProviderSource | null;
};

/**
 * 中文：旧版本顶层 STT 字段只允许在迁移入口读取，不能进入新的 SettingsSnapshot。
 */
type LegacySttSettingsFields = {
  /** 中文：旧版本保存的 STT Provider 选择。 */
  sttProvider?: unknown;
  /** 中文：旧版本保存的 STT Provider 来源映射。 */
  sttProviderSource?: unknown;
  /** 中文：旧版本保存的可用 STT Provider 列表。 */
  sttAvailableProviders?: unknown;
};

/** 中文：旧版本 AI/Embedding 顶层字段只允许在迁移入口读取。 */
type LegacyCapabilitySelectionFields = {
  /** 中文：重复保存的旧活动 Provider 镜像，仅用于构造正式 Binding/Selection。 */
  selectedProviderByDomain?: Partial<Record<CapabilityDomain, string | null>>;
  /** 中文：旧版本保存的 AI Provider 选择。 */
  aiProvider?: unknown;
  /** 中文：旧版本保存的 AI Provider 来源映射。 */
  aiProviderSource?: unknown;
  /** 中文：旧版本保存的 Embedding Provider 选择。 */
  embeddingProvider?: unknown;
  /** 中文：旧版本保存的 Embedding Provider 来源映射。 */
  embeddingProviderSource?: unknown;
  /** 中文：旧版本保存的当前 Embedding 模型。 */
  embeddingModel?: unknown;
};

/** 中文：旧版未区分 BYOK/Server 的模型能力快照，只能在迁移时丢弃。 */
type LegacyModelCapabilityFields = {
  aiModelCapabilities?: unknown;
};

/** 中文：旧版混合模型目录缺少能力域和来源，迁移时必须丢弃。 */
type LegacyModelCatalogFields = {
  providerAvailableModels?: unknown;
};

/** 中文：旧版本重复持久化的凭据展示元数据只在迁移边界读取并丢弃。 */
type LegacyByokDisplayMetadata = {
  byokProfilesById?: unknown;
};

/** 中文：旧版按任务保存的模型字符串，只能在迁移边界读取一次。 */
type LegacyAiTaskModelFields = {
  aiTaskModelConfig?: unknown;
  interviewContextExtractionModel?: { model?: unknown } | null;
};

const MIN_PERSISTED_AI_REQUEST_TIMEOUT_MS = 500;
const MIN_AI_MAX_CONCURRENT_REQUESTS = 1;
const MAX_AI_MAX_CONCURRENT_REQUESTS = 16;

/** 中文：将旧版任务模型字符串解析为待迁移的任务-模型映射。 */
const readLegacyAiTaskModels = (input: {
  /** 中文：旧设置中的任务模型字符串表。 */
  config: unknown;
  /** 中文：更早版本仅保存的上下文提取模型。 */
  legacyExtractionModel: unknown;
}): Partial<Record<AiTaskType, string>> => {
  const taskModels: Partial<Record<AiTaskType, string>> = {};
  if (
    input.config &&
    typeof input.config === 'object' &&
    !Array.isArray(input.config)
  ) {
    const rawConfig = input.config as Record<string, unknown>;
    for (const taskType of SUPPORTED_AI_TASK_TYPES) {
      const model = rawConfig[taskType];
      if (typeof model === 'string' && model.trim()) {
        taskModels[taskType] = model.trim();
      }
    }
    return taskModels;
  }

  const extractionConfig = input.legacyExtractionModel as
    | { model?: unknown }
    | null
    | undefined;
  const model =
    typeof extractionConfig?.model === 'string'
      ? extractionConfig.model.trim()
      : '';
  if (model) {
    taskModels['interview-context-resume'] = model;
    taskModels['interview-context-job'] = model;
  }
  return taskModels;
};

/**
 * 中文：把旧版任务模型意图迁移为正式任务 Binding，并继承迁移后当前 AI 路由的来源与凭据。
 *
 * @param input 中文：旧模型字符串、已有正式任务选择及迁移后的基础 AI 路由状态。
 */
const migrateLegacyAiTaskSelections = (input: {
  /** 中文：旧版每项任务单独保存的模型字符串。 */
  taskModels: Partial<Record<AiTaskType, string>>;
  /** 中文：已存在的正式任务选择；新契约优先于旧字符串。 */
  existingSelections: Partial<Record<AiTaskType, CapabilitySelection>>;
  /** 中文：迁移合并后的 Binding 索引。 */
  bindings: Record<string, CapabilityBinding>;
  /** 中文：迁移合并后的基础 AI Selection。 */
  baseSelection?: CapabilitySelection;
}): {
  bindings: Record<string, CapabilityBinding>;
  selections: Partial<Record<AiTaskType, CapabilitySelection>>;
} => {
  const bindings = { ...input.bindings };
  const selections: Partial<Record<AiTaskType, CapabilitySelection>> = {
    ...input.existingSelections,
  };
  const baseBinding = resolveCapabilitySelectionBinding(
    input.baseSelection,
    Object.values(bindings)
  );
  if (!baseBinding || baseBinding.domain !== 'ai') {
    return { bindings, selections };
  }

  for (const taskType of SUPPORTED_AI_TASK_TYPES) {
    const modelId = input.taskModels[taskType];
    if (!modelId || selections[taskType] || modelId === baseBinding.modelId) {
      continue;
    }
    const taskBinding = createCapabilityBinding({
      domain: 'ai',
      providerId: baseBinding.providerId,
      serviceId: baseBinding.serviceId,
      source: baseBinding.source,
      secretsProfileId: baseBinding.secretsProfileId,
      credentialId: baseBinding.credentialId,
      modelId,
      validation: baseBinding.validation,
      validationReason: baseBinding.validationReason,
    });
    bindings[taskBinding.bindingId] = taskBinding;
    selections[taskType] = {
      domain: 'ai',
      bindingId: taskBinding.bindingId,
      modelId,
    };
  }
  return { bindings, selections };
};

export const createMigrateSettingsSnapshot = (defaults: SettingsSnapshot) => {
  return (persisted: unknown): SettingsSnapshot => {
    const snapshot = persisted as Partial<SettingsSnapshot> &
      AiProviderLegacySnapshotFields &
      LegacySttSettingsFields &
      LegacyCapabilitySelectionFields &
      LegacyModelCapabilityFields &
      LegacyModelCatalogFields & {
        aiLastAuthenticatedSelectionByUser?: unknown;
        sttLastAuthenticatedSelectionByUser?: unknown;
        /** 中文：旧版本模型开关与预算只能由此加载边界迁移。 */
        aiReasoningEnabledByProviderModel?: unknown;
        aiTaskResourceConfig?: unknown;
      } & LegacyAiTaskModelFields &
      LegacyByokDisplayMetadata;
    const {
      aiReasoningEnabledByProviderModel: legacyReasoning,
      aiTaskResourceConfig: legacyResources,
      aiLastAuthenticatedSelectionByUser: legacyAiAuthSelection,
      sttLastAuthenticatedSelectionByUser: legacySttAuthSelection,
      sttProvider: legacySttProviderValue,
      sttProviderSource: legacySttProviderSourceValue,
      sttAvailableProviders: legacySttAvailableProvidersValue,
      aiProvider: legacyAiProviderValue,
      aiProviderSource: legacyAiProviderSourceValue,
      embeddingProvider: legacyEmbeddingProviderValue,
      embeddingProviderSource: legacyEmbeddingProviderSourceValue,
      embeddingModel: legacyEmbeddingModelValue,
      aiModelCapabilities: legacyAiModelCapabilities,
      providerAvailableModels: legacyProviderAvailableModels,
      aiTaskModelConfig: legacyAiTaskModelConfig,
      interviewContextExtractionModel: legacyInterviewContextExtractionModel,
      selectedProviderByDomain: legacySelectedProviderByDomain,
      /** 中文：旧版本顶层 AI 密钥仅供迁移入口读取，不进入新快照。 */
      openAiApiKey: _legacyOpenAiApiKey,
      claudeApiKey: _legacyClaudeApiKey,
      ollamaApiKey: _legacyOllamaApiKey,
      volcengineApiKey: _legacyVolcengineApiKey,
      aliyunApiKey: _legacyAliyunApiKey,
      byokProfilesById: _legacyByokProfilesById,
      ...snapshotWithoutLegacyFields
    } = snapshot;
    void legacyAiAuthSelection;
    void legacySttAuthSelection;
    void legacyAiModelCapabilities;
    void legacyProviderAvailableModels;
    void _legacyOpenAiApiKey;
    void _legacyClaudeApiKey;
    void _legacyOllamaApiKey;
    void _legacyVolcengineApiKey;
    void _legacyAliyunApiKey;
    void _legacyByokProfilesById;
    const legacySnapshot = persisted as Partial<SettingsSnapshot> &
      AiProviderLegacySnapshotFields;
    const storedBases = snapshot.knowledgeBases ?? [];
    const hasInterviewBase = storedBases.some(
      base => base.id === INTERVIEW_KNOWLEDGE_BASE_ID
    );
    const legacyProvider = legacyAiProviderValue as string | undefined;
    const rawVadEngine = (snapshot as { sttVadEngine?: string }).sttVadEngine;
    const rawLanguage = (snapshot as { language?: string }).language;
    const nextLanguage =
      rawLanguage === 'zh-CN' || rawLanguage === 'en' ? rawLanguage : 'zh-CN';
    const normalizedSttTuningConfig = normalizeSttTuningConfig(
      snapshot.sttTuningConfig ?? defaults.sttTuningConfig
    );
    const rawSttTuningPresetSelection = (
      snapshot as { sttTuningPresetSelection?: unknown }
    ).sttTuningPresetSelection;
    const normalizedSttTuningPresetSelection: SttTuningPresetResolvedId =
      rawSttTuningPresetSelection === 'custom' ||
      STT_TUNING_PRESET_IDS.includes(
        rawSttTuningPresetSelection as (typeof STT_TUNING_PRESET_IDS)[number]
      )
        ? (rawSttTuningPresetSelection as SttTuningPresetResolvedId)
        : resolveSttTuningPresetId(normalizedSttTuningConfig);
    const normalizedSttTuningCustomSnapshot = normalizeSttTuningConfig(
      snapshot.sttTuningCustomSnapshot ?? normalizedSttTuningConfig
    );
    const rawSttTuningProfileSnapshots = (
      snapshot as {
        sttTuningProfileSnapshots?: Partial<
          Record<
            SttTuningPresetResolvedId,
            Partial<SettingsSnapshot['sttTuningConfig']>
          >
        >;
      }
    ).sttTuningProfileSnapshots;
    const normalizedSttTuningProfileSnapshots: SettingsSnapshot['sttTuningProfileSnapshots'] =
      {
        balanced: normalizeSttTuningConfig(
          rawSttTuningProfileSnapshots?.balanced ??
            defaults.sttTuningProfileSnapshots.balanced
        ),
        'noisy-room': normalizeSttTuningConfig(
          rawSttTuningProfileSnapshots?.['noisy-room'] ??
            defaults.sttTuningProfileSnapshots['noisy-room']
        ),
        'soft-voice': normalizeSttTuningConfig(
          rawSttTuningProfileSnapshots?.['soft-voice'] ??
            defaults.sttTuningProfileSnapshots['soft-voice']
        ),
        'low-latency': normalizeSttTuningConfig(
          rawSttTuningProfileSnapshots?.['low-latency'] ??
            defaults.sttTuningProfileSnapshots['low-latency']
        ),
        custom: normalizeSttTuningConfig(
          rawSttTuningProfileSnapshots?.custom ??
            normalizedSttTuningCustomSnapshot
        ),
      };

    const normalizeBuiltinAiProvider = (
      value: unknown
    ): AiProviderId | null => {
      const normalized = normalizeAiProviderId(value);
      if (!normalized || !isBuiltinAiProviderId(normalized)) {
        return null;
      }
      return normalized;
    };

    const normalizeAiProviderSource = (
      value: unknown
    ): Partial<Record<string, ProviderSource>> => {
      const source: Partial<Record<string, ProviderSource>> = {
        ...defaults.providerSourceByDomain.ai,
      };
      if (!value || typeof value !== 'object') {
        return source;
      }
      const raw = value as Record<string, unknown>;
      for (const [providerId, next] of Object.entries(raw)) {
        if (next === 'byok' || next === 'server') {
          const normalized = normalizeBuiltinAiProvider(providerId);
          if (normalized) {
            source[normalized] = next;
          }
        }
      }
      return source;
    };

    const normalizeAiProviderList = (value: unknown): AiProviderId[] => {
      if (!Array.isArray(value)) {
        return [];
      }
      const next = new Set<AiProviderId>();
      for (const item of value) {
        const normalized = normalizeBuiltinAiProvider(item);
        if (normalized) {
          next.add(normalized);
        }
      }
      return Array.from(next);
    };

    const normalizeAiLastValidatedAt = (
      value: unknown
    ): Partial<Record<string, number | null>> => {
      const result: Partial<Record<string, number | null>> = {
        ...defaults.aiLastValidatedAt,
      };
      if (!value || typeof value !== 'object') {
        return result;
      }
      const raw = value as Record<string, unknown>;
      for (const [providerId, next] of Object.entries(raw)) {
        if (typeof next === 'number' || next === null) {
          const normalized = normalizeBuiltinAiProvider(providerId);
          if (normalized) {
            result[normalized] = next;
          }
        }
      }
      return result;
    };

    const normalizeEmbeddingProviderSource = (
      value: unknown
    ): Partial<Record<string, ProviderSource>> => {
      const source: Partial<Record<string, ProviderSource>> = {
        ...defaults.providerSourceByDomain.embedding,
      };
      if (!value || typeof value !== 'object') {
        return source;
      }
      const raw = value as Record<string, unknown>;
      const apply = (providerId: EmbeddingProviderId) => {
        const next = raw[providerId];
        if (next === 'byok' || next === 'server') {
          source[providerId] = next;
        }
      };
      apply('openai');
      apply('ollama');
      apply('aliyun');
      return source;
    };

    const normalizeEmbeddingProviderId = (
      value: unknown
    ): EmbeddingProviderId | null => {
      if (value === 'openai' || value === 'ollama' || value === 'aliyun') {
        return value;
      }
      return null;
    };

    const normalizeProviderConfigs =
      (): SettingsSnapshot['providerConfigs'] => {
        const base = {
          ...defaults.providerConfigs,
        };
        const normalized = normalizeAiProviderConfigsFromSnapshot({
          snapshot,
          normalizeProviderId: value =>
            normalizeAiProviderId(value) ?? String(value),
          preferLegacyValues: true,
        });
        for (const [providerId, config] of Object.entries(normalized)) {
          const previous = base[providerId];
          base[providerId] = {
            ...previous,
            ...(typeof config.baseUrl === 'string'
              ? { baseUrl: config.baseUrl }
              : {}),
            ...(typeof config.model === 'string'
              ? { model: config.model }
              : {}),
            baseUrl:
              typeof config.baseUrl === 'string' &&
              config.baseUrl.trim().length > 0
                ? config.baseUrl
                : previous?.baseUrl,
          };
        }
        return base;
      };

    const normalizeDomainProviderSource = (
      value: unknown
    ): Record<CapabilityDomain, Record<string, ProviderSource | 'local'>> => {
      const source = { ...defaults.providerSourceByDomain } as Record<
        CapabilityDomain,
        Record<string, ProviderSource | 'local'>
      >;
      if (!value || typeof value !== 'object') {
        return source;
      }
      const raw = value as Record<string, unknown>;
      const copyDomain = (domain: CapabilityDomain) => {
        const domainValue = raw[domain];
        if (!domainValue || typeof domainValue !== 'object') {
          return;
        }
        const domainRaw = domainValue as Record<string, unknown>;
        const nextDomain = { ...source[domain] };
        for (const [providerId, nextSource] of Object.entries(domainRaw)) {
          const isRemoteSource =
            nextSource === 'byok' || nextSource === 'server';
          const isLocalCapabilitySource =
            (domain === 'stt' || domain === 'ocr' || domain === 'tts') &&
            nextSource === 'local';
          if (isRemoteSource || isLocalCapabilitySource) {
            nextDomain[providerId] = nextSource;
          }
        }
        source[domain] = nextDomain;
      };
      copyDomain('ai');
      copyDomain('embedding');
      copyDomain('stt');
      copyDomain('ocr');
      copyDomain('tts');
      return source;
    };

    const normalizeSelectedServiceByDomain = (
      /** 中文：旧版本或当前版本持久化的 Provider→Service 路由偏好。 */
      value: unknown
    ): SelectedServiceByDomain => {
      const result = Object.fromEntries(
        (['ai', 'embedding', 'stt', 'ocr', 'tts'] as const).map(domain => [
          domain,
          { ...(defaults.selectedServiceByDomain[domain] ?? {}) },
        ])
      ) as SelectedServiceByDomain;
      if (!value || typeof value !== 'object') {
        return result;
      }
      const raw = value as Record<string, unknown>;
      for (const domain of ['ai', 'embedding', 'stt', 'ocr', 'tts'] as const) {
        const domainValue = raw[domain];
        if (!domainValue || typeof domainValue !== 'object') {
          continue;
        }
        for (const [providerId, serviceId] of Object.entries(
          domainValue as Record<string, unknown>
        )) {
          if (typeof serviceId === 'string' && serviceId.trim().length > 0) {
            result[domain][providerId] = serviceId.trim();
          }
        }
      }
      return result;
    };

    const normalizeSttProviderSource = (
      value: unknown
    ): Partial<Record<string, SttProviderSource>> => {
      const source: Partial<Record<string, SttProviderSource>> = {
        ...defaults.providerSourceByDomain.stt,
      };
      if (!value || typeof value !== 'object') {
        return source;
      }
      const raw = value as Record<string, unknown>;
      for (const [providerId, nextSource] of Object.entries(raw)) {
        const normalizedProviderId = normalizeSttProviderId(providerId);
        if (!normalizedProviderId) {
          continue;
        }
        if (isSttLocalOnlyProvider(normalizedProviderId)) {
          // 中文：所有仅支持本地的能力都必须纠正为 local，不能按名称特判。
          source[normalizedProviderId] = 'local';
          continue;
        }
        if (
          (nextSource === 'local' ||
            nextSource === 'byok' ||
            nextSource === 'server') &&
          isSttSourceSupported(normalizedProviderId, nextSource)
        ) {
          source[normalizedProviderId] = nextSource;
        }
      }
      return source;
    };

    const hasDomainProviderSource = (domain: CapabilityDomain): boolean => {
      const raw = snapshot.providerSourceByDomain;
      if (!raw || typeof raw !== 'object') {
        return false;
      }
      const domainValue = (raw as Record<string, unknown>)[domain];
      return Boolean(domainValue && typeof domainValue === 'object');
    };

    const normalizeAuthenticatedSelections = (
      value: unknown
    ): Record<string, LegacyAuthenticatedProviderSelection> => {
      if (!value || typeof value !== 'object') {
        return {};
      }
      const raw = value as Record<string, unknown>;
      const result: Record<string, LegacyAuthenticatedProviderSelection> = {};
      for (const [userId, item] of Object.entries(raw)) {
        if (!item || typeof item !== 'object') {
          continue;
        }
        const selection = item as Record<string, unknown>;
        const provider = normalizeAiProviderId(selection.provider);
        const source =
          selection.source === 'byok' || selection.source === 'server'
            ? selection.source
            : null;
        result[userId] = {
          provider,
          source,
        };
      }
      return result;
    };

    const normalizeSttProviderId = (value: unknown): SttProviderId | null => {
      if (typeof value !== 'string') {
        return null;
      }
      const normalized = value.trim().toLowerCase();
      if (
        !Object.prototype.hasOwnProperty.call(
          STT_PROVIDER_CAPABILITIES,
          normalized
        )
      ) {
        return null;
      }
      return normalized as SttProviderId;
    };

    const normalizeSttProviderList = (value: unknown): SttProviderId[] => {
      if (!Array.isArray(value)) {
        return [];
      }
      const next = new Set<SttProviderId>();
      for (const item of value) {
        const normalized = normalizeSttProviderId(item);
        if (normalized) {
          next.add(normalized);
        }
      }
      return Array.from(next);
    };

    const normalizeAuthenticatedSttSelections = (
      value: unknown
    ): Record<string, LegacyAuthenticatedSttProviderSelection> => {
      if (!value || typeof value !== 'object') {
        return {};
      }
      const raw = value as Record<string, unknown>;
      const result: Record<string, LegacyAuthenticatedSttProviderSelection> =
        {};
      for (const [userId, item] of Object.entries(raw)) {
        if (!item || typeof item !== 'object') {
          continue;
        }
        const selection = item as Record<string, unknown>;
        const provider = normalizeSttProviderId(selection.provider);
        const source =
          selection.source === 'byok' || selection.source === 'server'
            ? selection.source
            : null;
        result[userId] = {
          provider,
          source,
        };
      }
      return result;
    };

    const normalizeDomainAuthenticatedSelections = (
      value: unknown
    ): AuthenticatedDomainSelectionByUser => {
      if (!value || typeof value !== 'object') {
        return {};
      }
      const raw = value as Record<string, unknown>;
      const result: AuthenticatedDomainSelectionByUser = {};
      for (const [userId, item] of Object.entries(raw)) {
        if (!item || typeof item !== 'object') {
          continue;
        }
        const domainRaw = item as Partial<
          Record<CapabilityDomain, Record<string, unknown>>
        >;
        const resolveSource = (source: unknown): ProviderSource | null =>
          source === 'byok' || source === 'server' ? source : null;
        const resolveModel = (model: unknown): string | null =>
          typeof model === 'string' ? model : null;
        result[userId] = {
          ai: {
            provider: normalizeAiProviderId(domainRaw.ai?.provider),
            source: resolveSource(domainRaw.ai?.source),
            model: resolveModel(domainRaw.ai?.model),
          },
          embedding: {
            provider: normalizeEmbeddingProviderId(
              domainRaw.embedding?.provider
            ),
            source: resolveSource(domainRaw.embedding?.source),
            model: resolveModel(domainRaw.embedding?.model),
          },
          stt: {
            provider: normalizeSttProviderId(domainRaw.stt?.provider),
            source: resolveSource(domainRaw.stt?.source),
            model: resolveModel(domainRaw.stt?.model),
          },
          tts: { provider: null, source: null, model: null },
          ocr: {
            provider:
              typeof domainRaw.ocr?.provider === 'string'
                ? domainRaw.ocr.provider
                : null,
            source: resolveSource(domainRaw.ocr?.source),
            model: resolveModel(domainRaw.ocr?.model),
          },
        };
      }
      return result;
    };

    const nextProvider = normalizeAiProviderId(legacyProvider);

    const normalizedAiAvailableProviders = normalizeAiProviderList(
      snapshot.aiAvailableProviders
    );
    const normalizedAiServerManagedProviders = normalizeAiProviderList(
      snapshot.aiServerManagedProviders
    );
    const normalizedAiLastValidatedAt = normalizeAiLastValidatedAt(
      snapshot.aiLastValidatedAt
    );
    const persistedSttAvailableProviders =
      snapshot.availableProvidersByDomain?.stt ??
      legacySttAvailableProvidersValue;
    const normalizedSttAvailableProviders = normalizeSttProviderList(
      persistedSttAvailableProviders
    );
    const persistedSttServerManagedProviders =
      snapshot.serverManagedProvidersByDomain?.stt;
    const normalizedPersistedSttServerManagedProviders =
      normalizeSttProviderList(persistedSttServerManagedProviders);
    const normalizedSttLastValidatedAt = snapshot.sttLastValidatedAt
      ? {
          ...defaults.sttLastValidatedAt,
          ...snapshot.sttLastValidatedAt,
        }
      : defaults.sttLastValidatedAt;
    const normalizedEmbeddingProviderSource = normalizeEmbeddingProviderSource(
      legacyEmbeddingProviderSourceValue
    );
    const normalizedProviderConfigs = normalizeProviderConfigs();
    const normalizedProviderSourceByDomain = normalizeDomainProviderSource(
      snapshot.providerSourceByDomain
    );
    const embeddingAvailableFromAi = filterProviderIdsByDomain(
      'embedding',
      normalizedAiAvailableProviders
    ) as EmbeddingProviderId[];
    const embeddingServerManagedFromAi = filterProviderIdsByDomain(
      'embedding',
      normalizedAiServerManagedProviders
    ) as EmbeddingProviderId[];

    const normalizedLegacyAiProviderSource = normalizeAiProviderSource(
      legacyAiProviderSourceValue
    ) as Record<string, ProviderSource>;
    const normalizedLegacySttProviderSource = normalizeSttProviderSource(
      legacySttProviderSourceValue
    );
    normalizedProviderSourceByDomain.ai = (
      hasDomainProviderSource('ai')
        ? {
            ...normalizedLegacyAiProviderSource,
            ...normalizedProviderSourceByDomain.ai,
          }
        : normalizedLegacyAiProviderSource
    ) as Record<string, ProviderSource>;
    normalizedProviderSourceByDomain.embedding = (
      hasDomainProviderSource('embedding')
        ? {
            ...normalizedEmbeddingProviderSource,
            ...normalizedProviderSourceByDomain.embedding,
          }
        : {
            ...normalizedProviderSourceByDomain.embedding,
            ...normalizedEmbeddingProviderSource,
          }
    ) as Record<string, ProviderSource>;
    const mergedSttProviderSource = hasDomainProviderSource('stt')
      ? {
          ...normalizedLegacySttProviderSource,
          ...normalizedProviderSourceByDomain.stt,
        }
      : normalizedLegacySttProviderSource;
    normalizedProviderSourceByDomain.stt = normalizeSttProviderSource(
      mergedSttProviderSource
    ) as Record<string, SttProviderSource>;
    const normalizedSelectedServiceByDomain = normalizeSelectedServiceByDomain(
      snapshot.selectedServiceByDomain
    );

    const normalizedSttServerManagedProviders = (
      Array.isArray(persistedSttServerManagedProviders)
        ? normalizedPersistedSttServerManagedProviders
        : normalizedSttAvailableProviders.filter(
            providerId =>
              normalizedProviderSourceByDomain.stt[providerId] === 'server'
          )
    ).filter(providerId =>
      normalizedSttAvailableProviders.includes(providerId)
    );

    const defaultSttSelection = defaults.capabilitySelectionByDomain.stt;
    const defaultSttProvider = defaultSttSelection
      ? defaults.capabilityBindingsById[defaultSttSelection.bindingId]
          ?.providerId
      : null;
    const defaultOcrSelection = defaults.capabilitySelectionByDomain.ocr;
    const defaultOcrProvider = defaultOcrSelection
      ? defaults.capabilityBindingsById[defaultOcrSelection.bindingId]
          ?.providerId
      : null;
    const aiProviderFromDomain = normalizeAiProviderId(
      legacySelectedProviderByDomain?.ai
    );
    const embeddingProviderFromDomain = normalizeEmbeddingProviderId(
      legacySelectedProviderByDomain?.embedding
    );
    const sttProviderFromDomain = normalizeSttProviderId(
      legacySelectedProviderByDomain?.stt
    );
    const legacyEmbeddingProvider = normalizeEmbeddingProviderId(
      legacyEmbeddingProviderValue
    );
    const legacySttProvider = normalizeSttProviderId(legacySttProviderValue);
    const resolvedAiProvider = aiProviderFromDomain ?? nextProvider;
    const resolvedEmbeddingProvider =
      embeddingProviderFromDomain ?? legacyEmbeddingProvider;
    const resolvedSttProvider =
      sttProviderFromDomain ?? legacySttProvider ?? defaultSttProvider;
    const persistedEmbeddingModels = snapshot.selectedModelByDomain?.embedding;
    const legacyEmbeddingModel =
      (legacyEmbeddingModelValue as string | undefined) ?? '';
    const normalizedSelectedAiModels = {
      openai:
        snapshot.selectedModelByDomain?.ai?.openai ??
        normalizedProviderConfigs.openai?.model ??
        defaults.selectedModelByDomain.ai.openai,
      claude:
        snapshot.selectedModelByDomain?.ai?.claude ??
        normalizedProviderConfigs.claude?.model ??
        defaults.selectedModelByDomain.ai.claude,
      ollama:
        snapshot.selectedModelByDomain?.ai?.ollama ??
        normalizedProviderConfigs.ollama?.model ??
        defaults.selectedModelByDomain.ai.ollama,
      aliyun:
        snapshot.selectedModelByDomain?.ai?.aliyun ??
        normalizedProviderConfigs.aliyun?.model ??
        defaults.selectedModelByDomain.ai.aliyun,
    };
    const normalizedSelectedAiModelsRecord: Record<string, string> = {
      ...normalizedSelectedAiModels,
    };
    const normalizedSelectedEmbeddingModels = {
      openai:
        persistedEmbeddingModels?.openai ??
        (resolvedEmbeddingProvider === 'openai'
          ? legacyEmbeddingModel
          : defaults.selectedModelByDomain.embedding.openai),
      ollama:
        persistedEmbeddingModels?.ollama ??
        (resolvedEmbeddingProvider === 'ollama'
          ? legacyEmbeddingModel
          : defaults.selectedModelByDomain.embedding.ollama),
      aliyun:
        persistedEmbeddingModels?.aliyun ??
        (resolvedEmbeddingProvider === 'aliyun'
          ? legacyEmbeddingModel
          : defaults.selectedModelByDomain.embedding.aliyun),
    };
    const migratedCapabilitySelectionState =
      migrateLegacyCapabilitySelectionState({
        selectedProviderByDomain: {
          ai: resolvedAiProvider,
          embedding: resolvedEmbeddingProvider,
          stt: resolvedSttProvider,
          tts: null,
          ocr: defaultOcrProvider,
        },
        selectedServiceByDomain: normalizedSelectedServiceByDomain,
        providerSourceByDomain: normalizedProviderSourceByDomain,
        selectedModelByDomain: {
          ai: normalizedSelectedAiModelsRecord,
          embedding: normalizedSelectedEmbeddingModels,
        },
        availableProvidersByDomain: {
          ai: normalizedAiAvailableProviders,
          embedding: embeddingAvailableFromAi,
          stt: normalizedSttAvailableProviders,
          tts: [],
          ocr: defaults.availableProvidersByDomain.ocr,
        },
        providerHealthByDomain: snapshot.providerHealthByDomain,
        byokActiveProfileId:
          snapshot.byokActiveProfileId ?? defaults.byokActiveProfileId,
        /** 中文：旧能力只有 Provider 投影，迁移时明确映射到稳定 Service。 */
        defaultServiceIdByDomain: {
          ai: 'llm',
          embedding: 'embedding',
          ocr: 'ocr',
        },
      });
    const normalizedAiAuthenticatedSelections =
      normalizeAuthenticatedSelections(
        snapshot.aiLastAuthenticatedSelectionByUser
      );
    const normalizedSttAuthenticatedSelections =
      normalizeAuthenticatedSttSelections(
        snapshot.sttLastAuthenticatedSelectionByUser
      );
    const normalizedDomainAuthenticatedSelections =
      normalizeDomainAuthenticatedSelections(
        snapshot.domainLastAuthenticatedSelectionByUser
      );
    for (const [userId, selection] of Object.entries(
      normalizedAiAuthenticatedSelections
    )) {
      const existing = normalizedDomainAuthenticatedSelections[userId] ?? {
        ai: { provider: null, source: null, model: null },
        embedding: { provider: null, source: null, model: null },
        stt: { provider: null, source: null, model: null },
        tts: { provider: null, source: null, model: null },
        ocr: { provider: null, source: null, model: null },
      };
      normalizedDomainAuthenticatedSelections[userId] = {
        ...existing,
        ai: {
          provider: selection.provider,
          source: selection.source,
          model:
            selection.provider &&
            (normalizedSelectedAiModelsRecord[selection.provider] ?? '').trim()
              .length > 0
              ? (normalizedSelectedAiModelsRecord[selection.provider] ?? null)
              : null,
        },
      };
    }
    for (const [userId, selection] of Object.entries(
      normalizedSttAuthenticatedSelections
    )) {
      const existing = normalizedDomainAuthenticatedSelections[userId] ?? {
        ai: { provider: null, source: null, model: null },
        embedding: { provider: null, source: null, model: null },
        stt: { provider: null, source: null, model: null },
        tts: { provider: null, source: null, model: null },
        ocr: { provider: null, source: null, model: null },
      };
      normalizedDomainAuthenticatedSelections[userId] = {
        ...existing,
        stt: {
          provider: selection.provider,
          source: selection.source,
          model: null,
        },
      };
    }

    /** 中文：已存在的新 Binding 优先，旧字段只补齐尚未保存的 Binding。 */
    const mergedCapabilityBindingsById = {
      ...migratedCapabilitySelectionState.capabilityBindingsById,
      ...(snapshot.capabilityBindingsById ?? {}),
    };
    /** 中文：已存在的新 Selection 优先，旧字段只补齐未保存的能力域。 */
    const mergedCapabilitySelectionByDomain = {
      ...migratedCapabilitySelectionState.capabilitySelectionByDomain,
      ...(snapshot.capabilitySelectionByDomain ?? {}),
    };
    /** 中文：旧版把未部署的 Tesseract 当作默认 OCR；迁移后要求用户在设置明确选择。 */
    const persistedOcrSelection = mergedCapabilitySelectionByDomain.ocr;
    const persistedOcrBinding = persistedOcrSelection
      ? mergedCapabilityBindingsById[persistedOcrSelection.bindingId]
      : undefined;
    if (
      persistedOcrBinding?.domain === 'ocr' &&
      persistedOcrBinding.providerId === 'local-tesseract' &&
      persistedOcrBinding.serviceId === 'ocr' &&
      persistedOcrBinding.source === 'local'
    ) {
      mergedCapabilitySelectionByDomain.ocr = undefined;
    }
    /** 中文：新快照任务选择优先；旧模型字符串仅用于补足尚未迁移的任务。 */
    const migratedAiTaskState = migrateLegacyAiTaskSelections({
      taskModels: readLegacyAiTaskModels({
        config: legacyAiTaskModelConfig,
        legacyExtractionModel: legacyInterviewContextExtractionModel,
      }),
      existingSelections: snapshot.capabilitySelectionByTask ?? {},
      bindings: mergedCapabilityBindingsById,
      baseSelection: mergedCapabilitySelectionByDomain.ai,
    });

    return {
      ...defaults,
      ...snapshotWithoutLegacyFields,
      language: nextLanguage,
      ttsVoiceByService: normalizeTtsVoicePreferences(
        snapshot.ttsVoiceByService
      ),
      ttsAutoReadEnabled: snapshot.ttsAutoReadEnabled !== false,
      themePreferences: normalizeThemePreferences(snapshot.themePreferences),
      /** 中文：旧设置缺少字体偏好时使用系统默认，非法值独立回退。 */
      uiFontFamily: normalizeInterfaceFontFamily(snapshot.uiFontFamily),
      /** 中文：旧设置缺少字号时采用标准档，非法档位不影响其他设置迁移。 */
      uiFontScale: normalizeInterfaceFontScale(snapshot.uiFontScale),
      domainLastAuthenticatedSelectionByUser:
        normalizedDomainAuthenticatedSelections,
      byokActiveProfileId:
        snapshot.byokActiveProfileId ?? defaults.byokActiveProfileId,
      capabilityBindingsById: migratedAiTaskState.bindings,
      capabilitySelectionByDomain: mergedCapabilitySelectionByDomain,
      capabilitySelectionByTask: migratedAiTaskState.selections,
      providerSourceByDomain:
        normalizedProviderSourceByDomain as SettingsSnapshot['providerSourceByDomain'],
      aiAvailableProviders: normalizedAiAvailableProviders,
      aiServerManagedProviders: normalizedAiServerManagedProviders,
      availableProvidersByDomain: {
        ai: normalizedAiAvailableProviders,
        embedding: embeddingAvailableFromAi,
        stt: normalizedSttAvailableProviders,
        tts: filterProviderIdsByDomain(
          'tts',
          snapshot.availableProvidersByDomain?.tts ?? []
        ),
        ocr: defaults.availableProvidersByDomain.ocr,
      },
      serverManagedProvidersByDomain: {
        ai: normalizedAiServerManagedProviders,
        embedding: embeddingServerManagedFromAi,
        stt: normalizedSttServerManagedProviders,
        tts: [],
        ocr: [],
      },
      aiLastValidatedAt: normalizedAiLastValidatedAt,
      aiModelCapabilitiesBySource: normalizeAiModelCapabilitiesBySource(
        snapshot.aiModelCapabilitiesBySource
      ),
      capabilityModelCatalogs: normalizeCapabilityModelCatalogs(
        snapshot.capabilityModelCatalogs
      ),
      lastValidatedAtByDomain: {
        ai: normalizedAiLastValidatedAt as Record<string, number | null>,
        embedding: {
          openai: normalizedAiLastValidatedAt.openai ?? null,
          ollama: normalizedAiLastValidatedAt.ollama ?? null,
          aliyun: normalizedAiLastValidatedAt.aliyun ?? null,
        },
        stt: normalizedSttLastValidatedAt as Record<string, number | null>,
        tts: Object.fromEntries(
          Object.entries(snapshot.lastValidatedAtByDomain?.tts ?? {}).filter(
            ([provider, value]) =>
              filterProviderIdsByDomain('tts', [provider]).length &&
              (value === null ||
                (typeof value === 'number' &&
                  Number.isFinite(value) &&
                  value >= 0))
          )
        ),
        ocr: defaults.lastValidatedAtByDomain.ocr,
      },
      selectedModelByDomain: {
        ai: normalizedSelectedAiModels,
        embedding: normalizedSelectedEmbeddingModels,
        stt: {},
        tts: Object.fromEntries(
          Object.entries(snapshot.selectedModelByDomain?.tts ?? {})
            .filter(
              ([provider, value]) =>
                filterProviderIdsByDomain('tts', [provider]).length &&
                typeof value === 'string'
            )
            .map(([provider, value]) => [provider, value.trim()])
        ),
        ocr: Object.fromEntries(
          defaults.availableProvidersByDomain.ocr.map(providerId => [
            providerId,
            snapshot.selectedModelByDomain?.ocr?.[providerId] ??
              defaults.selectedModelByDomain.ocr[providerId] ??
              '',
          ])
        ),
      },
      selectedServiceByDomain: normalizedSelectedServiceByDomain,
      aiRequestTimeoutMs: Math.max(
        snapshot.aiRequestTimeoutMs ?? defaults.aiRequestTimeoutMs,
        MIN_PERSISTED_AI_REQUEST_TIMEOUT_MS
      ),
      aiMaxConcurrentRequests: Math.max(
        MIN_AI_MAX_CONCURRENT_REQUESTS,
        Math.min(
          Math.floor(
            snapshot.aiMaxConcurrentRequests ?? defaults.aiMaxConcurrentRequests
          ),
          MAX_AI_MAX_CONCURRENT_REQUESTS
        )
      ),
      usageMode:
        snapshot.usageMode ??
        (snapshot.dontShowOnStartup ? 'skipped' : defaults.usageMode),
      isOnboardingActive: defaults.isOnboardingActive,
      dontShowOnStartup:
        'dontShowOnStartup' in snapshot
          ? (snapshot.dontShowOnStartup as boolean)
          : 'overlayOpacity' in snapshot
            ? true
            : defaults.dontShowOnStartup,
      onboardingVersion:
        snapshot.onboardingVersion ?? defaults.onboardingVersion,
      /** 中文：旧版本未记录许可协议确认，因此首次启动时必须要求用户阅读并接受。 */
      acceptedEulaVersion:
        typeof snapshot.acceptedEulaVersion === 'string'
          ? snapshot.acceptedEulaVersion
          : defaults.acceptedEulaVersion,
      rememberAuthSession:
        snapshot.rememberAuthSession ?? defaults.rememberAuthSession,
      aiDefaultMaxOutputTokens:
        normalizeAiTokenLimit(snapshot.aiDefaultMaxOutputTokens) ??
        DEFAULT_AI_MAX_OUTPUT_TOKENS,
      aiDefaultReasoning:
        normalizeAiReasoningPreference(snapshot.aiDefaultReasoning) ??
        defaults.aiDefaultReasoning,
      aiTaskParameterConfig: migrateAiTaskParameters({
        current: snapshot.aiTaskParameterConfig,
        legacyResources,
        legacyReasoning,
        bindings: migratedAiTaskState.bindings,
        domainSelection: mergedCapabilitySelectionByDomain.ai,
        taskSelections: migratedAiTaskState.selections,
      }),
      shortTermMemoryEnabled:
        snapshot.shortTermMemoryEnabled ?? defaults.shortTermMemoryEnabled,
      capabilityFallbackEnabled: snapshot.capabilityFallbackEnabled !== false,
      capabilityFallbackCloudAllowed:
        snapshot.capabilityFallbackCloudAllowed !== false,
      /** 中文：仅显式布尔值可启用自动 AI；不能沿用旧自动转写偏好。 */
      autoQuestionEnabled: snapshot.autoQuestionEnabled === true,
      /** 中文：旧配置沿用以前实际生效的至少两秒等待时间。 */
      autoQuestionSilenceMs: normalizeAutoQuestionSilenceMs(
        snapshot.autoQuestionSilenceMs ??
          Math.max(2000, snapshot.sttAutoCommitSilenceMs ?? 900)
      ),
      longTermMemoryEnabled:
        snapshot.longTermMemoryEnabled ?? defaults.longTermMemoryEnabled,
      shortTermMemoryCount: normalizeMemorySettingLimit(
        snapshot.shortTermMemoryCount ?? defaults.shortTermMemoryCount,
        MAX_SHORT_TERM_MEMORY_TURNS
      ),
      longTermMemoryTopK: normalizeMemorySettingLimit(
        snapshot.longTermMemoryTopK ?? defaults.longTermMemoryTopK,
        MAX_LONG_TERM_RETRIEVAL_RESULTS
      ),
      systemPrompt: snapshot.systemPrompt ?? defaults.systemPrompt,
      providerConfigs: normalizedProviderConfigs,
      ollamaServerBaseUrl:
        snapshot.ollamaServerBaseUrl ?? defaults.ollamaServerBaseUrl,
      tencentAsrAppId: snapshot.tencentAsrAppId ?? defaults.tencentAsrAppId,
      tencentAsrSecretId:
        snapshot.tencentAsrSecretId ?? defaults.tencentAsrSecretId,
      tencentAsrSecretKey:
        snapshot.tencentAsrSecretKey ?? defaults.tencentAsrSecretKey,
      sttLastValidatedAt: normalizedSttLastValidatedAt,
      sttSentenceWindowSec:
        snapshot.sttSentenceWindowSec ?? defaults.sttSentenceWindowSec,
      sttSentenceTrimLeadingSilence:
        snapshot.sttSentenceTrimLeadingSilence ??
        defaults.sttSentenceTrimLeadingSilence,
      sttSentenceMinSpeechMs:
        snapshot.sttSentenceMinSpeechMs ?? defaults.sttSentenceMinSpeechMs,
      sttVadEngine:
        rawVadEngine === 'ricky'
          ? 'silero'
          : (snapshot.sttVadEngine ?? defaults.sttVadEngine),
      sttVadCompactEnabled:
        snapshot.sttVadCompactEnabled ?? defaults.sttVadCompactEnabled,
      sttTuningConfig: normalizedSttTuningConfig,
      sttTuningPresetSelection: normalizedSttTuningPresetSelection,
      sttTuningProfileSnapshots: normalizedSttTuningProfileSnapshots,
      sttTuningCustomSnapshot: normalizedSttTuningCustomSnapshot,
      knowledgeBases: hasInterviewBase
        ? storedBases
        : [...storedBases, createInterviewKnowledgeBase()],
      teleprompterSettings: {
        ...defaults.teleprompterSettings,
        ...snapshotWithoutLegacyFields.teleprompterSettings,
      },
      focusModeSettings: {
        ...defaults.focusModeSettings,
        ...snapshotWithoutLegacyFields.focusModeSettings,
        windowBounds: {
          ...defaults.focusModeSettings.windowBounds,
          ...snapshotWithoutLegacyFields.focusModeSettings?.windowBounds,
        },
        teleprompterSettings: {
          ...defaults.focusModeSettings.teleprompterSettings,
          ...snapshotWithoutLegacyFields.focusModeSettings
            ?.teleprompterSettings,
        },
      },
    };
  };
};
