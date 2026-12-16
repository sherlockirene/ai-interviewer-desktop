import type { SettingsPageProps } from 'renderer/features/settings/ui';
import { useSettingScreenStateCore } from './core/orchestrator/useSettingScreenState.core';

export function useSettingScreenState(): SettingsPageProps {
  return useSettingScreenStateCore();
}
