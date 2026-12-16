// Shortcut settings section spec and public entry.
import type { SettingsSectionSpec } from
  'renderer/features/settings/model/SettingsSectionSpec';
import { SETTINGS_PAGE_TEXT } from
  'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { ShortcutSettingsView } from 'renderer/features/settings/ui/shortcutSettings/ShortcutSettingsView';

export { ShortcutSettingsView } from 'renderer/features/settings/ui/shortcutSettings/ShortcutSettingsView';

export const SETTINGS_SHORTCUT_SECTION_ID = 'shortcut';

export const createSettingsShortcutSectionSpec = (): SettingsSectionSpec => ({
  id: SETTINGS_SHORTCUT_SECTION_ID,
  title: SETTINGS_PAGE_TEXT.shortcuts.heading,
  order: 60,
  validate: () => true,
  render: () => (
    <ShortcutSettingsView />
  ),
});
