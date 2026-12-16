// AI provider catalog merge helpers for provider validation hook.
import type { AiProviderId } from 'shared/ai/types';
import { supportsClientAiServerSource } from 'shared/providers';

export const mergeAiProvidersForCatalog = (input: {
  currentProviders: AiProviderId[];
  serverManagedProviders: AiProviderId[];
}): AiProviderId[] => {
  const next = new Set<AiProviderId>(input.currentProviders);
  for (const provider of input.serverManagedProviders) {
    if (!supportsClientAiServerSource(provider)) {
      continue;
    }
    next.add(provider);
  }
  return Array.from(next);
};

export const isSameAiProviderSet = (
  left: AiProviderId[],
  right: AiProviderId[]
): boolean => {
  if (left.length !== right.length) {
    return false;
  }
  const leftSet = new Set(left);
  for (const item of right) {
    if (!leftSet.has(item)) {
      return false;
    }
  }
  return true;
};
