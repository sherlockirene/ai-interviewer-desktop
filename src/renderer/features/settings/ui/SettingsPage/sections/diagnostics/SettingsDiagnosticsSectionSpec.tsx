// Diagnostics section spec and public entry.
import type { SettingsSectionSpec } from
  'renderer/features/settings/model/SettingsSectionSpec';
import { SETTINGS_PAGE_TEXT } from
  'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { SettingsDiagnosticsSection } from './ui/SettingsDiagnosticsSection';

export { SettingsDiagnosticsSection } from './ui/SettingsDiagnosticsSection';

export const SETTINGS_DIAGNOSTICS_SECTION_ID = 'diagnostics';

export const createSettingsDiagnosticsSectionSpec = (): SettingsSectionSpec => ({
  id: SETTINGS_DIAGNOSTICS_SECTION_ID,
  title: SETTINGS_PAGE_TEXT.diagnostics.heading,
  order: 80,
  validate: () => true,
  render: () => (
    <SettingsDiagnosticsSection
      text={SETTINGS_PAGE_TEXT.diagnostics}
    />
  ),
});
