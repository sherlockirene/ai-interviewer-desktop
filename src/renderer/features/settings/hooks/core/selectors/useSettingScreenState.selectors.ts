// Selectors for derived SettingScreen presentation values.
import type { AiProviderId } from 'shared/ai/types';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';

import { buildSettingScreenDerived } from '../orchestrator/useSettingScreenStateDerived';

type BuildSettingScreenSelectorsInput = {
  /** Provider configs with available models and current model selection. */
  providerConfigs: Partial<Record<AiProviderId, {
    availableModels?: string[];
    model: string;
  }>>;
  /** 中文：Embedding 模型选项使用独立能力域目录。 */
  embeddingProviderConfigs: Parameters<
    typeof buildSettingScreenDerived
  >[0]['embeddingProviderConfigs'];
  embeddingSelectedModelsByProvider: Record<EmbeddingProviderId, string>;
  embeddingProvider: EmbeddingProviderId | null;
  embeddingAvailableProviders: EmbeddingProviderId[];
  knowledgeBases: Array<{ searchEnabled: boolean }>;
};

export const buildSettingScreenSelectors = (
  input: BuildSettingScreenSelectorsInput
) => {
  const derived = buildSettingScreenDerived({
    providerConfigs: input.providerConfigs,
    embeddingProviderConfigs: input.embeddingProviderConfigs,
    embeddingSelectedModelsByProvider: input.embeddingSelectedModelsByProvider,
    embeddingProvider: input.embeddingProvider,
    embeddingAvailableProviders: input.embeddingAvailableProviders,
  });

  return {
    ...derived,
    hasSearchableKnowledgeBase: input.knowledgeBases.some(base =>
      base.searchEnabled
    ),
  };
};
