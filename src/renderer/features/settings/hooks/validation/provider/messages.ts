// Builders for AI provider source capability and origin presentation.
import type { AiProviderId } from 'shared/ai/types';
import { supportsClientAiServerSource } from 'shared/providers';

export const buildAiProviderSourceCapabilities = (input: {
  aiAvailableProviders: AiProviderId[];
  serverManagedProviders: AiProviderId[];
  customLastValidatedAt: number | null;
}): Partial<Record<AiProviderId, { byok: boolean; server: boolean }>> => {
  const result: Partial<Record<AiProviderId, { byok: boolean; server: boolean }>> = {};
  for (const providerId of input.aiAvailableProviders) {
    const byok = providerId === 'ollama' ? input.customLastValidatedAt !== null : true;
    result[providerId] = {
      byok,
      server:
        input.serverManagedProviders.includes(providerId) &&
        supportsClientAiServerSource(providerId),
    };
  }
  for (const providerId of input.serverManagedProviders) {
    if (!supportsClientAiServerSource(providerId)) {
      continue;
    }
    if (!result[providerId]) {
      result[providerId] = { byok: false, server: true };
    } else {
      result[providerId].server = true;
    }
  }
  return result;
};

export const buildAiProviderOrigins = (input: {
  aiProviderSourceCapabilities: Partial<
    Record<AiProviderId, { byok: boolean; server: boolean }>
  >;
  aiProviderSource: Partial<Record<AiProviderId, 'byok' | 'server'>>;
}): Partial<Record<AiProviderId, 'byok' | 'server' | null>> => {
  const result: Partial<Record<AiProviderId, 'byok' | 'server' | null>> = {};
  for (const providerId of Object.keys(
    input.aiProviderSourceCapabilities
  ) as AiProviderId[]) {
    const caps = input.aiProviderSourceCapabilities[providerId];
    if (!caps) continue;
    if (caps.byok && caps.server) {
      result[providerId] = caps.byok
        ? input.aiProviderSource[providerId] === 'server'
          ? 'server'
          : 'byok'
        : null;
      continue;
    }
    if (caps.byok) {
      result[providerId] = 'byok';
      continue;
    }
    if (caps.server) {
      result[providerId] = 'server';
    } else {
      result[providerId] = null;
    }
  }
  return result;
};
