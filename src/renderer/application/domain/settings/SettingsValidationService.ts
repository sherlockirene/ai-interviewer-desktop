import type { AiProviderId } from 'shared/ai/types';

import type {
  ProviderValidationState,
} from './SettingsApplicationService';

// SettingsValidationService provides validation-state composition helpers.
export const createInitialValidationState = (
  availableProviders: AiProviderId[]
): Partial<Record<AiProviderId, ProviderValidationState>> => {
  const state: Partial<Record<AiProviderId, ProviderValidationState>> = {};
  for (const providerId of availableProviders) {
    state[providerId] = { status: 'available' };
  }
  return state;
};

export const createInitialValidationTimestamps = (): Partial<
  Record<AiProviderId, number | null>
> => ({} as Partial<Record<AiProviderId, number | null>>);

export const mergeValidationState = (
  previous: Partial<Record<AiProviderId, ProviderValidationState>>,
  availableProviders: AiProviderId[]
): Partial<Record<AiProviderId, ProviderValidationState>> => {
  const next = createInitialValidationState(availableProviders);
  for (const providerId of Object.keys(previous) as AiProviderId[]) {
    if (previous[providerId]?.status === 'validating') {
      next[providerId] = previous[providerId];
    }
    if (previous[providerId]?.status === 'error') {
      next[providerId] = previous[providerId];
    }
  }
  return next;
};

export const mergeValidationTimestamps = (
  previous: Partial<Record<AiProviderId, number | null>>,
  availableProviders: AiProviderId[]
): Partial<Record<AiProviderId, number | null>> => {
  const next: Partial<Record<AiProviderId, number | null>> = {};
  for (const providerId of availableProviders) {
    next[providerId] = previous[providerId] ?? null;
  }
  return next;
};
