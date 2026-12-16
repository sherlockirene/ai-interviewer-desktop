// Mapper helpers for setting screen view-model fragments.
import type { AppErrorCode } from 'shared/appError';

import type { EmbeddingProviderId } from 'renderer/store/settings/useSettingsStore';

const mapProviderRecord = <TValue>(
  providerIds: string[],
  resolveValue: (providerId: string) => TValue
): Record<string, TValue> =>
  providerIds.reduce(
    (accumulator, providerId) => {
      accumulator[providerId] = resolveValue(providerId);
      return accumulator;
    },
    {} as Record<string, TValue>
  );

export const mapAiProviderErrors = (
  providerIds: string[],
  providerErrorCodes: Partial<Record<string, AppErrorCode | null>>,
  options?: {
    providerOrigins?: Partial<Record<string, 'byok' | 'server' | null>>;
  }
) =>
  mapProviderRecord(
    providerIds,
    providerId => {
      const code = providerErrorCodes[providerId] ?? null;
      if (
        code === 'provider_not_configured' &&
        options?.providerOrigins?.[providerId] === 'server'
      ) {
        return null;
      }
      return code;
    }
  );

export const mapEmbeddingProviderLastValidatedAt = (
  providerIds: EmbeddingProviderId[],
  lastValidatedAt: Partial<Record<string, number | null>>
) =>
  mapProviderRecord(
    providerIds,
    providerId => lastValidatedAt[providerId] ?? null
  );

export const mapEmbeddingProviderErrors = (
  providerIds: EmbeddingProviderId[],
  embeddingModelErrorCodes: Partial<
    Record<EmbeddingProviderId, AppErrorCode | null>
  >
) =>
  mapProviderRecord(
    providerIds,
    providerId => embeddingModelErrorCodes[providerId as EmbeddingProviderId] ?? null
  );

export const mapSelectedAiModelErrors = (input: {
  selectedProvider: string | null;
  selectedModelByProvider: Partial<Record<string, string>>;
  runtimeModelByProvider: Partial<Record<string, string | undefined>>;
  availableModelsByProvider: Partial<Record<string, string[]>>;
  providerOrigins?: Partial<Record<string, 'byok' | 'server' | null>>;
}): Partial<Record<string, AppErrorCode | null>> => {
  const providerId = input.selectedProvider;
  if (!providerId) {
    return {};
  }
  if (input.providerOrigins?.[providerId] === 'server') {
    return {};
  }
  const availableModels = input.availableModelsByProvider[providerId] ?? [];
  if (availableModels.length === 0) {
    return {};
  }
  const selectedModel = (
    input.selectedModelByProvider[providerId] ??
    input.runtimeModelByProvider[providerId] ??
    ''
  ).trim();
  if (selectedModel.length === 0 || !availableModels.includes(selectedModel)) {
    return {
      [providerId]: 'provider_not_configured',
    };
  }
  return {};
};
