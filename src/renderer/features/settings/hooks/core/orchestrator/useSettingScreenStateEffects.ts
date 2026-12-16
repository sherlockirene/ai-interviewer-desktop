// useSettingScreenStateEffects groups synchronization effects for Settings screen hook.
import { useEffect } from 'react';
import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';
import type { AppErrorCode } from 'shared/appError';
import { listProviderIdsByDomain } from 'shared/providers';

const EMBEDDING_PROVIDER_IDS = listProviderIdsByDomain(
  'embedding'
) as EmbeddingProviderId[];

type UseEmbeddingSyncEffectsInput = {
  ollamaBaseUrl: string;
  ollamaAvailableModels: string[];
  embeddingProvider: EmbeddingProviderId | null;
  embeddingAvailableProviders: EmbeddingProviderId[];
  embeddingSelectedModels: Partial<Record<EmbeddingProviderId, string>>;
  embeddingModelOptions: Record<EmbeddingProviderId, string[]>;
  /** 中文：每个 Embedding Provider 当前已有的错误，供目录成功时判断是否可恢复。 */
  embeddingModelErrorCodes: Partial<
    Record<EmbeddingProviderId, AppErrorCode | null>
  >;
  setOllamaModelErrorCode: (value: AppErrorCode | null) => void;
  setEmbeddingModelErrorCode: (
    providerId: EmbeddingProviderId,
    value: AppErrorCode | null
  ) => void;
};

export const useSettingScreenStateEffects = (
  input: UseEmbeddingSyncEffectsInput
) => {
  useEffect(() => {
    input.setOllamaModelErrorCode(null);
  }, [
    input.ollamaBaseUrl,
    input.ollamaAvailableModels,
    input.setOllamaModelErrorCode,
  ]);

  useEffect(() => {
    if (
      input.embeddingProvider &&
      !input.embeddingAvailableProviders.includes(input.embeddingProvider)
    ) {
      // 中文：可用性变化只更新提示，不能撤销用户冻结的路由。
      input.setEmbeddingModelErrorCode(
        input.embeddingProvider,
        'provider_not_configured'
      );
    }
  }, [
    input.embeddingProvider,
    input.embeddingAvailableProviders,
    input.setEmbeddingModelErrorCode,
  ]);

  useEffect(() => {
    for (const providerId of EMBEDDING_PROVIDER_IDS) {
      const model = input.embeddingSelectedModels[providerId] ?? '';
      if (!model) {
        continue;
      }
      const options = input.embeddingModelOptions[providerId] ?? [];
      if (options.length === 0) {
        // Catalog may still be loading; keep persisted selection.
        continue;
      }
      if (options.includes(model)) {
        if (
          input.embeddingModelErrorCodes[providerId] ===
          'provider_not_configured'
        ) {
          // 中文：只有成功目录确认所选模型仍可用，才清除对应的失效提示。
          input.setEmbeddingModelErrorCode(providerId, null);
        }
        continue;
      }
      input.setEmbeddingModelErrorCode(providerId, 'provider_not_configured');
    }
  }, [
    input.embeddingProvider,
    input.embeddingSelectedModels,
    input.embeddingModelOptions,
    input.embeddingModelErrorCodes,
    input.setEmbeddingModelErrorCode,
  ]);
};
