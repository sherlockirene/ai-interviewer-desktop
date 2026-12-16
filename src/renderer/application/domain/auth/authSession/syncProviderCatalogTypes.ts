// Shared types for provider catalog synchronization.
import type { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

export type SettingsStore = ReturnType<
  typeof useSettingsStore.getState
>;
