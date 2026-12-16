// 受控外观选择，只提交 UI 意图，不读取 Store 或系统状态。
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { ThemePreferences } from './themeTypes';

/** 外观选择的受控参数。 */
export interface ThemePreferenceControlsProps {
  /** 当前用户偏好，system 不等同当前生效的明暗。 */
  preferences: ThemePreferences;
  /** 提交完整偏好，保留没有被本次操作修改的维度。 */
  onChange: (preferences: ThemePreferences) => void;
  /** 外层已有“外观”分组标题时，避免重复展示字段标题。 */
  showAppearanceLabel?: boolean;
}

export function ThemePreferenceControls({
  preferences,
  onChange,
  showAppearanceLabel = true,
}: ThemePreferenceControlsProps) {
  const { t } = useTranslation('settings');
  const id = useId();
  return (
    <div className="space-y-4" data-testid="theme-preference-controls">
      <fieldset className="flex flex-wrap items-center justify-between gap-3">
        <legend className="sr-only">{t('theme.appearance')}</legend>
        {showAppearanceLabel ? (
          <span
            aria-hidden="true"
            className="text-sm font-medium text-foreground"
          >
            {t('theme.appearance')}
          </span>
        ) : null}
        <div className="inline-flex rounded-lg bg-muted p-1">
          {(['light', 'dark', 'system'] as const).map(mode => (
            <label key={mode} className="relative cursor-pointer">
              <input
                type="radio"
                name={`${id}-mode`}
                value={mode}
                checked={preferences.mode === mode}
                onChange={() => onChange({ ...preferences, mode })}
                className="peer sr-only"
              />
              <span className="block rounded-md px-3 py-1.5 text-xs text-muted-foreground peer-checked:bg-card peer-checked:text-foreground peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ui-action">
                {t(`theme.${mode}`)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-wrap items-center justify-between gap-3">
        <legend className="sr-only">{t('theme.accent')}</legend>
        <span
          aria-hidden="true"
          className="text-sm font-medium text-foreground"
        >
          {t('theme.accent')}
        </span>
        <div className="flex flex-wrap gap-2">
          {(['mint', 'blue', 'violet'] as const).map(accent => (
            <label key={accent} className="relative cursor-pointer">
              <input
                type="radio"
                name={`${id}-accent`}
                value={accent}
                checked={preferences.accent === accent}
                onChange={() => onChange({ ...preferences, accent })}
                className="peer sr-only"
              />
              <span className="flex items-center gap-2 rounded-md border border-transparent px-2.5 py-1.5 text-xs text-muted-foreground peer-checked:border-border peer-checked:bg-muted peer-checked:text-foreground peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ui-action">
                <span
                  aria-hidden="true"
                  data-theme-swatch={accent}
                  className="h-3 w-3 rounded-full"
                />
                {t(`theme.${accent}`)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
