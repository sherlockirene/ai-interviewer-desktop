// Settings model option derivation helpers for AI and Embedding providers.
import {
  BUILTIN_AI_PROVIDER_MANIFESTS,
  BUILTIN_AI_PROVIDER_IDS,
  listProviderIdsByDomain,
} from 'shared/providers';
import type { AiProviderId } from 'shared/ai/types';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
const BUILTIN_EMBEDDING_PROVIDER_IDS = listProviderIdsByDomain('embedding') as
  EmbeddingProviderId[];

// Derived from BUILTIN_AI_PROVIDER_IDS to avoid importing __registry__ (pulls Node modules)
const PROVIDER_ID_SET = new Set<string>(BUILTIN_AI_PROVIDER_IDS);

export const resolveModelOptions = (options: string[], value: string) => {
  const trimmed = value.trim();
  if (!trimmed) {
    return options;
  }
  if (options.includes(trimmed)) {
    return options;
  }
  return [trimmed, ...options];
};

/**
 * Provider-agnostic model options input.
 * Uses Partial<Record> to avoid hard-coding provider fields.
 */
export type AiModelOptionsInput = {
  providerConfigs: Partial<Record<AiProviderId, {
    availableModels?: string[];
    model: string;
  }>>;
};

/**
 * Builds AI model options from manifest-driven and dynamic provider configs.
 * Supports both builtin providers (from manifest) and dynamic providers
 * (e.g., aliyun-mock) from server-managed providerConfigs.
 */
export const buildAiModelOptions = (
  input: AiModelOptionsInput
): Record<AiProviderId, string[]> => {
  const result: Record<AiProviderId, string[]> = {} as Record<AiProviderId, string[]>;

  // Process builtin providers from manifest
  for (const providerId of BUILTIN_AI_PROVIDER_IDS) {
    const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
    const providerConfig = input.providerConfigs[providerId];
    const currentModel = providerConfig?.model ?? manifest.runtimeDefaults.model;

    // Derive default models from manifest or provider-specific defaults
    let defaultModels: string[];
    if (providerConfig?.availableModels !== undefined) {
      // 中文：模型目录已按能力域分类；UI 只展示目录，不再根据名称二次猜测。
      defaultModels = providerConfig.availableModels;
    } else {
      defaultModels = [...(manifest.runtimeDefaults.defaultModels ?? [])];
    }

    result[providerId] = resolveModelOptions(defaultModels, currentModel);
  }

  // Process dynamic (non-builtin) providers from server-managed configs
  for (const providerId of Object.keys(input.providerConfigs)) {
    if (PROVIDER_ID_SET.has(providerId)) continue; // skip builtins, already processed
    const providerConfig = input.providerConfigs[providerId as AiProviderId];
    const availableModels = providerConfig?.availableModels ?? [];
    const currentModel = providerConfig?.model ?? '';
    result[providerId as AiProviderId] = resolveModelOptions(availableModels, currentModel);
  }

  return result;
};

/**
 * Provider-agnostic selected models input.
 */
export type AiSelectedModelsInput = {
  providerConfigs: Partial<Record<AiProviderId, { model: string }>>;
};

/**
 * Builds selected models from manifest-driven and dynamic provider configs.
 * Supports both builtin providers (from manifest) and dynamic providers
 * (e.g., aliyun-mock) from server-managed providerConfigs.
 */
export const buildAiSelectedModels = (
  input: AiSelectedModelsInput
): Record<AiProviderId, string> => {
  const result: Record<AiProviderId, string> = {} as Record<AiProviderId, string>;

  // Process builtin providers from manifest
  for (const providerId of BUILTIN_AI_PROVIDER_IDS) {
    const manifest = BUILTIN_AI_PROVIDER_MANIFESTS[providerId];
    result[providerId] = input.providerConfigs[providerId]?.model ?? manifest.runtimeDefaults.model;
  }

  // Process dynamic (non-builtin) providers from server-managed configs
  for (const providerId of Object.keys(input.providerConfigs)) {
    if (PROVIDER_ID_SET.has(providerId)) continue; // skip builtins, already processed
    result[providerId as AiProviderId] = input.providerConfigs[providerId]?.model ?? '';
  }

  return result;
};

export const buildEmbeddingModelOptions = (input: {
  providerConfigs: Partial<Record<EmbeddingProviderId, {
    availableModels?: string[];
    model: string;
  }>>;
}): Record<EmbeddingProviderId, string[]> => {
  const openAiDefaults = ['text-embedding-3-small', 'text-embedding-3-large'];
  const openAiCatalog = input.providerConfigs.openai?.availableModels;
  const dynamicOpenAiOptions = openAiCatalog ?? [];
  const baseOpenAiOptions =
    openAiCatalog !== undefined ? dynamicOpenAiOptions : openAiDefaults;
  const openAiOptions = resolveModelOptions(
    baseOpenAiOptions,
    input.providerConfigs.openai?.model ?? ''
  );
  const result: Record<EmbeddingProviderId, string[]> = {} as
    Record<EmbeddingProviderId, string[]>;

  for (const providerId of BUILTIN_EMBEDDING_PROVIDER_IDS) {
    const providerConfig = input.providerConfigs[providerId];
    const currentModel = providerConfig?.model ?? '';
    if (providerId === 'openai') {
      result.openai = openAiOptions;
      continue;
    }
    const baseOptions = providerConfig?.availableModels ?? [];
    result[providerId] = resolveModelOptions(
      baseOptions,
      baseOptions.includes(currentModel) ? currentModel : ''
    );
  }

  // Process dynamic (non-builtin) embedding providers from server-managed configs
  const BUILTIN_ID_SET = new Set<string>(BUILTIN_EMBEDDING_PROVIDER_IDS);
  for (const providerId of Object.keys(input.providerConfigs)) {
    if (BUILTIN_ID_SET.has(providerId)) continue;
    const providerConfig = input.providerConfigs[providerId as EmbeddingProviderId];
    const availableModels = providerConfig?.availableModels ?? [];
    const currentModel = providerConfig?.model ?? '';
    result[providerId as EmbeddingProviderId] = resolveModelOptions(
      availableModels,
      availableModels.includes(currentModel) ? currentModel : ''
    );
  }

  return result;
};

export const buildEmbeddingSelectedModels = (input: {
  embeddingSelectedModelsByProvider: Partial<Record<EmbeddingProviderId, string>>;
}): Record<EmbeddingProviderId, string> => {
  const result: Record<EmbeddingProviderId, string> = {} as
    Record<EmbeddingProviderId, string>;
  for (const providerId of BUILTIN_EMBEDDING_PROVIDER_IDS) {
    result[providerId] = input.embeddingSelectedModelsByProvider[providerId] ?? '';
  }
  // Merge dynamic providers
  const BUILTIN_ID_SET = new Set<string>(BUILTIN_EMBEDDING_PROVIDER_IDS);
  for (const providerId of Object.keys(input.embeddingSelectedModelsByProvider)) {
    if (BUILTIN_ID_SET.has(providerId)) continue;
    result[providerId as EmbeddingProviderId] =
      input.embeddingSelectedModelsByProvider[providerId as EmbeddingProviderId] ?? '';
  }
  return result;
};
