// store/selectors/useSettingsSelectors.ts
import { useSettingsStore } from '../settings/useSettingsStore';

// Alias for available AI providers (aiAvailableProviders in the actual store)
export const useAvailableProviders = () =>
  useSettingsStore(s => s.aiAvailableProviders);
