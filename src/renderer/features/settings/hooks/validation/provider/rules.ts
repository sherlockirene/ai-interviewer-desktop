// Provider validation rules module for settings validation layering.

import type { AiProviderId } from 'shared/ai/types';

export const isAiProviderSourceAllowed = (input: {
  providerId: AiProviderId;
  source: 'byok' | 'server';
  capabilities: Partial<Record<
    AiProviderId,
    {
      byok: boolean;
      server: boolean;
    }
  >>;
}) => {
  const capability = input.capabilities[input.providerId];
  if (!capability) {
    return false;
  }
  if (input.source === 'server') {
    return capability.server;
  }
  return capability.byok;
};
