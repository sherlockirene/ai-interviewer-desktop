import type { AiProviderId } from 'shared/ai/types';

import type { SettingsStoreBridge } from './SettingsStoreBridge';

// SettingsProviderService encapsulates provider availability mutations.
export const isProviderAvailable = (
  bridge: SettingsStoreBridge,
  providerId: AiProviderId | null
): boolean => {
  if (!providerId) {
    return false;
  }
  return bridge.getAvailableProviders().includes(providerId);
};

export const addAvailableProvider = (
  bridge: SettingsStoreBridge,
  providerId: AiProviderId
): void => {
  const next = new Set(bridge.getAvailableProviders());
  next.add(providerId);
  bridge.setAvailableProviders(Array.from(next));
};

export const removeAvailableProvider = (
  bridge: SettingsStoreBridge,
  providerId: AiProviderId
): void => {
  const next = new Set(bridge.getAvailableProviders());
  next.delete(providerId);
  bridge.setAvailableProviders(Array.from(next));
};
