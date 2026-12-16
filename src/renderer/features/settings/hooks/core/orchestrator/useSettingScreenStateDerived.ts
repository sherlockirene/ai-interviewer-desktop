// useSettingScreenStateDerived computes derived values for Settings screen hook.
import type { AiProviderId } from 'shared/ai/types';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';

import {
  buildAiModelOptions,
  buildAiSelectedModels,
  buildEmbeddingModelOptions,
  buildEmbeddingSelectedModels,
  type AiModelOptionsInput,
  type AiSelectedModelsInput,
} from 'renderer/features/settings/utils/settingsModelOptions';
import { isEmbeddingReadyForLongTermMemory } from '../mappers/useSettingScreenState.helpers';

type BuildSettingScreenDerivedInput = {
  /** Provider configs with available models and current model selection. */
  providerConfigs: Partial<Record<AiProviderId, {
    availableModels?: string[];
    model: string;
  }>>;
  /** 中文：Embedding 使用独立能力域目录，不从 AI Provider 配置复制模型清单。 */
  embeddingProviderConfigs: Partial<Record<EmbeddingProviderId, {
    availableModels?: string[];
    model: string;
  }>>;
  embeddingSelectedModelsByProvider: Record<EmbeddingProviderId, string>;
  embeddingProvider: EmbeddingProviderId | null;
  embeddingAvailableProviders: EmbeddingProviderId[];
};

export const buildSettingScreenDerived = (
  input: BuildSettingScreenDerivedInput
) => {
  // Build AI model options from manifest-driven provider configs
  const aiModelOptionsInput: AiModelOptionsInput = {
    providerConfigs: input.providerConfigs,
  };
  const aiModelOptions = buildAiModelOptions(aiModelOptionsInput);

  // Build selected models from manifest-driven provider configs
  const aiSelectedModelsInput: AiSelectedModelsInput = {
    providerConfigs: Object.fromEntries(
      Object.entries(input.providerConfigs).map(([providerId, config]) => [
        providerId,
        { model: config?.model ?? '' },
      ])
    ) as Partial<Record<AiProviderId, { model: string }>>,
  };
  const aiSelectedModels = buildAiSelectedModels(aiSelectedModelsInput);

  const embeddingAvailableProviders = input.embeddingAvailableProviders;
  const embeddingModelOptions = buildEmbeddingModelOptions({
    providerConfigs: input.embeddingProviderConfigs,
  });

  const embeddingSelectedModels = buildEmbeddingSelectedModels({
    embeddingSelectedModelsByProvider: input.embeddingSelectedModelsByProvider,
  });

  const activeEmbeddingModel =
    input.embeddingProvider
      ? (embeddingSelectedModels[input.embeddingProvider] ?? '')
      : '';

  const isEmbeddingReady = isEmbeddingReadyForLongTermMemory({
    embeddingProvider: input.embeddingProvider,
    embeddingModel: activeEmbeddingModel,
    embeddingAvailableProviders,
    embeddingModelOptions,
  });

  return {
    aiModelOptions,
    aiSelectedModels,
    embeddingAvailableProviders,
    embeddingModelOptions,
    embeddingSelectedModels,
    isEmbeddingReady,
  };
};
