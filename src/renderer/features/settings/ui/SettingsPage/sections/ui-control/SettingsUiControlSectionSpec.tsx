// UI control section spec and public entry.
import type { SettingsSectionSpec } from 'renderer/features/settings/model/SettingsSectionSpec';
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { SettingsUiControlSection } from '../common/ui/SettingsUiControlSection';

export { SettingsUiControlSection } from '../common/ui/SettingsUiControlSection';

export const SETTINGS_UI_CONTROL_SECTION_ID = 'ui-control';

export const createSettingsUiControlSectionSpec = (): SettingsSectionSpec => ({
  id: SETTINGS_UI_CONTROL_SECTION_ID,
  title: SETTINGS_PAGE_TEXT.uiControlPanel.heading,
  order: 50,
  validate: () => true,
  render: ({ props }) => (
    <SettingsUiControlSection
      themePreferences={props.themePreferences}
      onThemePreferencesChange={props.onThemePreferencesChange}
      uiFontFamily={props.uiFontFamily}
      onUiFontFamilyChange={props.onUiFontFamilyChange}
      uiFontScale={props.uiFontScale}
      onUiFontScaleChange={props.onUiFontScaleChange}
      overlayOpacity={props.overlayOpacity}
      alwaysOnTop={props.alwaysOnTop}
      languagePreference={props.languagePreference ?? 'auto'}
      onOverlayOpacityChange={props.onOverlayOpacityChange}
      onToggleAlwaysOnTop={props.onToggleAlwaysOnTop}
      onLanguagePreferenceChange={
        props.onLanguagePreferenceChange ?? (() => undefined)
      }
    />
  ),
});
