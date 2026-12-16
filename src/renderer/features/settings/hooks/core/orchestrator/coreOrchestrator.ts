// Orchestration helpers for settings core hook composition.
import type { AiProviderId } from 'shared/ai/types';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';

import { buildSettingStateDerived } from './settingState.derived';
import { buildSettingStateHandlers } from './settingState.handlers';

type DerivedInput = Parameters<typeof buildSettingStateDerived>[0];
type DerivedOutput = ReturnType<typeof buildSettingStateDerived>;
type HandlersInput = Parameters<typeof buildSettingStateHandlers>[0];

export const buildSettingCoreOrchestration = (input: {
  derivedInput: {
    providerConfigs: Partial<Record<AiProviderId, {
      availableModels?: string[];
      model: string;
    }>>;
    /** 中文：Embedding 独立目录，不能复用同 Provider 的 AI 文本模型列表。 */
    embeddingProviderConfigs: Partial<Record<EmbeddingProviderId, {
      availableModels?: string[];
      model: string;
    }>>;
    embeddingSelectedModelsByProvider: Record<EmbeddingProviderId, string>;
    embeddingProvider: EmbeddingProviderId | null;
    embeddingAvailableProviders: EmbeddingProviderId[];
    knowledgeBases: Array<{ searchEnabled: boolean }>;
  };
  handlersInput: Omit<HandlersInput, 'embeddingAvailableProviders' |
    'isEmbeddingReady' | 'hasSearchableKnowledgeBase'>;
}) => {
  const { derivedInput, handlersInput } = input;
  const derived = buildSettingStateDerived({
    ...derivedInput,
  });

  const handlers = buildSettingStateHandlers({
    ...handlersInput,
    embeddingAvailableProviders: derived.embeddingAvailableProviders,
    isEmbeddingReady: derived.isEmbeddingReady,
    hasSearchableKnowledgeBase: derived.hasSearchableKnowledgeBase,
  });

  return {
    derived,
    handlers,
  };
};
