// Derived-state composition for Settings screen core hook.
import type { AiProviderId } from 'shared/ai/types';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';

import { buildSettingScreenSelectors } from
  '../selectors/useSettingScreenState.selectors';

type BuildSettingStateDerivedInput = {
  /** Provider configs with available models and current model selection. */
  providerConfigs: Partial<Record<AiProviderId, {
    availableModels?: string[];
    model: string;
  }>>;
  /** 中文：Embedding 模型选项使用独立能力域目录。 */
  embeddingProviderConfigs: Parameters<
    typeof buildSettingScreenSelectors
  >[0]['embeddingProviderConfigs'];
  embeddingSelectedModelsByProvider: Record<EmbeddingProviderId, string>;
  embeddingProvider: EmbeddingProviderId | null;
  embeddingAvailableProviders: EmbeddingProviderId[];
  knowledgeBases: Array<{ searchEnabled: boolean }>;
};

export const buildSettingStateDerived = (input: BuildSettingStateDerivedInput) => {
  return buildSettingScreenSelectors({
    providerConfigs: input.providerConfigs,
    embeddingProviderConfigs: input.embeddingProviderConfigs,
    embeddingSelectedModelsByProvider: input.embeddingSelectedModelsByProvider,
    embeddingProvider: input.embeddingProvider,
    embeddingAvailableProviders: input.embeddingAvailableProviders,
    knowledgeBases: input.knowledgeBases,
  });
};
