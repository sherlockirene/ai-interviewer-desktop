import { SettingsPage } from 'renderer/features/settings/ui';

import type { SettingsViewProps } from './types/Settings.types';

export function SettingsView(props: SettingsViewProps) {
  return <SettingsPage {...props} />;
}
