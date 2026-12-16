// UIControlPanel manages overlay window behavior controls and display hints.
import { createI18nTextProxy } from 'i18n/proxyText';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import type { SettingsLanguagePreference } from 'renderer/store/settings/useSettingsStore';

export interface UIControlPanelProps {
  overlayOpacity: number;
  alwaysOnTop: boolean;
  languagePreference: SettingsLanguagePreference;
  onOpacityChange: (value: number) => void;
  onToggleAlwaysOnTop: () => void;
  onLanguagePreferenceChange: (value: SettingsLanguagePreference) => void;
}

const UI_CONTROL_PANEL_TEXT_FALLBACK = {
  heading: 'UI Controls',
  description: 'Adjust overlay behavior without affecting the interview view.',
  opacity: {
    label: 'Overlay opacity',
    hint: 'Lower values keep the overlay discreet during interviews.',
  },
  language: {
    title: 'Language',
  },
  alwaysOnTop: {
    title: 'Always on top',
    description: 'Keep the overlay visible above other windows.',
  },
  aria: {
    opacity: 'Overlay opacity',
  },
};

const TEXT = createI18nTextProxy(
  'settings',
  'uiControlPanel',
  UI_CONTROL_PANEL_TEXT_FALLBACK
);

function formatOpacity(value: number) {
  return `${value}%`;
}

export function UIControlPanel({
  overlayOpacity,
  alwaysOnTop,
  languagePreference,
  onOpacityChange,
  onToggleAlwaysOnTop,
  onLanguagePreferenceChange,
}: UIControlPanelProps) {
  const { t } = useTranslation('settings');

  return (
    <section className="space-y-4">
      <GroupTitle title={TEXT.heading} description={TEXT.description} />
      <div
        className={[
          'space-y-6 rounded-xl px-4 py-4 sm:px-5',
          UI_SURFACE.surface1,
          UI_SURFACE.ring,
        ].join(' ')}
        data-settings-module-card="general-controls"
        data-testid="settings-ui-controls-card"
      >
        <div className="min-w-0" data-settings-control-row="opacity">
          <div className="flex items-center justify-between">
            <p className="select-text text-sm font-medium text-foreground">
              {TEXT.opacity.label}
            </p>
            <span className="select-text text-xs text-muted-foreground">
              {formatOpacity(overlayOpacity)}
            </span>
          </div>
          <input
            type="range"
            min={60}
            max={100}
            step={1}
            value={overlayOpacity}
            style={
              {
                '--settings-range-progress': `${((overlayOpacity - 60) / 40) * 100}%`,
              } as CSSProperties
            }
            onChange={event => onOpacityChange(Number(event.target.value))}
            className="mt-3 w-full"
            aria-label={TEXT.aria.opacity}
          />
          <p className="mt-2 select-text text-xs text-muted-foreground">
            {TEXT.opacity.hint}
          </p>
        </div>

        <label
          className="flex items-center justify-between gap-4"
          data-settings-control-row="language"
        >
          <div>
            <p className="select-text text-sm font-medium text-foreground">
              {TEXT.language.title}
            </p>
          </div>
          <select
            value={languagePreference}
            onChange={event =>
              onLanguagePreferenceChange(
                event.target.value as SettingsLanguagePreference
              )
            }
            className={[
              'ui-field rounded-md border border-border/60 bg-muted/20 px-2 py-1',
              'text-xs text-foreground transition hover:bg-muted/40',
              'focus:outline-none focus:ring-1 focus:ring-foreground/40',
            ].join(' ')}
            aria-label={t('language.label')}
          >
            <option value="auto">{t('language.auto')}</option>
            <option value="zh-CN">{t('language.zh')}</option>
            <option value="en">{t('language.en')}</option>
          </select>
        </label>

        <label
          className="flex items-center justify-between gap-4"
          data-settings-control-row="always-on-top"
        >
          <div>
            <p className="select-text text-sm font-medium text-foreground">
              {TEXT.alwaysOnTop.title}
            </p>
            <p className="mt-1 select-text text-xs text-muted-foreground">
              {TEXT.alwaysOnTop.description}
            </p>
          </div>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              checked={alwaysOnTop}
              onChange={onToggleAlwaysOnTop}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
          </span>
        </label>
      </div>
    </section>
  );
}
