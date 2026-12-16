// Mapper utilities for provider validation presentation state.
import type { AiProviderId } from 'shared/ai/types';
import {
  buildAiProviderOrigins,
  buildAiProviderSourceCapabilities,
} from './messages';

export const mapProviderValidationPresentation = (input: {
  aiAvailableProviders: AiProviderId[];
  serverManagedProviders: AiProviderId[];
  customLastValidatedAt: number | null;
  aiProviderSource: Partial<Record<AiProviderId, 'byok' | 'server'>>;
}) => {
  const aiProviderSourceCapabilities = buildAiProviderSourceCapabilities({
    aiAvailableProviders: input.aiAvailableProviders,
    serverManagedProviders: input.serverManagedProviders,
    customLastValidatedAt: input.customLastValidatedAt,
  });
  const aiProviderOrigins = buildAiProviderOrigins({
    aiProviderSourceCapabilities,
    aiProviderSource: input.aiProviderSource,
  });
  return {
    aiProviderOrigins,
    aiProviderSourceCapabilities,
  };
};
