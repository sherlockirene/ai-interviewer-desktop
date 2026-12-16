// Stream throttle section spec and public entry.
import type { SettingsSectionSpec } from
  'renderer/features/settings/model/SettingsSectionSpec';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { StreamSettingsSection } from './StreamSettingsSection';

export { StreamSettingsSection } from './StreamSettingsSection';

export const SETTINGS_STREAM_SECTION_ID = 'stream';

export const createSettingsStreamSectionSpec = (): SettingsSectionSpec => ({
  id: SETTINGS_STREAM_SECTION_ID,
  title: SETTINGS_PAGE_TEXT.advanced.streamThrottle.heading,
  order: 25, // 放在 behavior (20) 之后
  validate: () => true,
  render: () => {
    return <StreamSettingsSection />;
  },
});
