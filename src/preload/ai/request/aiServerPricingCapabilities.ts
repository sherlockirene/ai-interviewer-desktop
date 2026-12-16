import type { AuthAiReservePolicy } from 'shared/auth/types';
import { supportsClientAiServerSource } from 'shared/providers';

const DEFAULT_ESTIMATED_OUTPUT_TOKENS = 800;

export const supportsServerDualChannelPricing = (input: {
  providerId: string;
  dualChannelPricingProviders?: string[];
}): boolean => {
  const providerId = input.providerId.trim().toLowerCase();
  if (!providerId || !supportsClientAiServerSource(providerId)) {
    return false;
  }
  return (
    input.dualChannelPricingProviders?.some(
      configuredProviderId =>
        configuredProviderId.trim().toLowerCase() === providerId
    ) ?? false
  );
};

export const resolveEstimatedOutputTokens = (
  model: string,
  reservePolicy?: AuthAiReservePolicy
): number => {
  const normalizedModel = model.trim().toLowerCase();
  const modelEstimate = normalizedModel
    ? reservePolicy?.modelOutputTokens?.[normalizedModel]
    : undefined;
  if (
    typeof modelEstimate === 'number' &&
    Number.isFinite(modelEstimate) &&
    modelEstimate >= 0
  ) {
    return modelEstimate;
  }
  if (
    typeof reservePolicy?.defaultOutputTokens === 'number' &&
    Number.isFinite(reservePolicy.defaultOutputTokens) &&
    reservePolicy.defaultOutputTokens >= 0
  ) {
    return reservePolicy.defaultOutputTokens;
  }
  return DEFAULT_ESTIMATED_OUTPUT_TOKENS;
};
