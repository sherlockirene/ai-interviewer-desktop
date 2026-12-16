import { useTranslation } from 'react-i18next';
// UI control section wrapper for SettingsPage.
import { UIControlPanel } from 'renderer/shared/ui/UIControlPanel/UIControlPanel';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { ThemePreferenceControls } from 'renderer/shared/ui/theme/ThemePreferenceControls';
import type { InterfaceFontScale } from 'renderer/shared/ui/theme/interfaceTypography';
import type { ThemePreferences } from 'renderer/shared/ui/theme/themeTypes';
import type { SettingsLanguagePreference } from 'renderer/store/settings/useSettingsStore';
import { SettingsFontPreferenceRow } from './SettingsFontPreferenceRow';
import { SettingsFontScaleRow } from './SettingsFontScaleRow';

export type SettingsUiControlSectionProps = {
  /** 当前外观偏好，由正式设置视图模型提供。 */
  themePreferences?: ThemePreferences;
  /** 保存外观偏好，不影响悬浮或语言设置。 */
  onThemePreferencesChange?: (value: ThemePreferences) => void;
  /** 中文：当前界面字体家族；空值代表系统默认字体。 */
  uiFontFamily?: string | null;
  /** 中文：保存当前用户选择的系统字体。 */
  onUiFontFamilyChange?: (value: string | null) => void;
  /** 中文：当前全局字号档位；未接线的隔离区块不显示该设置。 */
  uiFontScale?: InterfaceFontScale;
  /** 中文：提交用户选择的全局字号档位。 */
  onUiFontScaleChange?: (value: InterfaceFontScale) => void;
  overlayOpacity: number;
  alwaysOnTop: boolean;
  languagePreference: SettingsLanguagePreference;
  onOverlayOpacityChange: (value: number) => void;
  onToggleAlwaysOnTop: () => void;
  onLanguagePreferenceChange: (value: SettingsLanguagePreference) => void;
};

export function SettingsUiControlSection({
  overlayOpacity,
  alwaysOnTop,
  languagePreference,
  onOverlayOpacityChange,
  onToggleAlwaysOnTop,
  onLanguagePreferenceChange,
  themePreferences,
  onThemePreferencesChange,
  uiFontFamily,
  onUiFontFamilyChange,
  uiFontScale,
  onUiFontScaleChange,
}: SettingsUiControlSectionProps) {
  const { t } = useTranslation('settings');
  const hasAppearanceSettings = Boolean(
    (themePreferences && onThemePreferencesChange) ||
      (uiFontFamily !== undefined && onUiFontFamilyChange) ||
      (uiFontScale !== undefined && onUiFontScaleChange)
  );

  return (
    <div className="space-y-8">
      {hasAppearanceSettings ? (
        <section className="space-y-3">
          <GroupTitle title={t('theme.appearance')} />
          <div
            className={['space-y-6', UI_SURFACE.surface1, UI_SURFACE.ring].join(
              ' '
            )}
            data-settings-module-card="appearance"
            data-testid="settings-appearance-card"
          >
            {themePreferences && onThemePreferencesChange ? (
              <ThemePreferenceControls
                preferences={themePreferences}
                onChange={onThemePreferencesChange}
                showAppearanceLabel={false}
              />
            ) : null}
            {uiFontFamily !== undefined && onUiFontFamilyChange ? (
              <SettingsFontPreferenceRow
                value={uiFontFamily}
                onChange={onUiFontFamilyChange}
              />
            ) : null}
            {uiFontScale !== undefined && onUiFontScaleChange ? (
              <SettingsFontScaleRow
                value={uiFontScale}
                onChange={onUiFontScaleChange}
              />
            ) : null}
          </div>
        </section>
      ) : null}
      <UIControlPanel
        overlayOpacity={overlayOpacity}
        alwaysOnTop={alwaysOnTop}
        languagePreference={languagePreference}
        onOpacityChange={onOverlayOpacityChange}
        onToggleAlwaysOnTop={onToggleAlwaysOnTop}
        onLanguagePreferenceChange={onLanguagePreferenceChange}
      />
    </div>
  );
}
