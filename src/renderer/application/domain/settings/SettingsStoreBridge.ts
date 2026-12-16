import type { AiProviderId } from 'shared/ai/types';

// SettingsStoreBridge encapsulates provider-availability store bindings.
export type SettingsStoreBridge = {
  getAvailableProviders: () => AiProviderId[];
  setAvailableProviders: (providers: AiProviderId[]) => void;
};

export const createSettingsStoreBridge = (
  bridge: SettingsStoreBridge
): SettingsStoreBridge => bridge;
