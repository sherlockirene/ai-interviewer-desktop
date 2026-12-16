import i18n from 'i18n';
// Quit-confirm section: toggle to suppress the Cmd+Q exit confirmation dialog.
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { SettingsSectionSpec } from 'renderer/features/settings/model/SettingsSectionSpec';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';

const SETTINGS_KEY = 'quit.suppressConfirm';

type SettingsAccess = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};

const resolveSettingsAccess = (): SettingsAccess | null => {
  if (typeof window === 'undefined' || !window.App?.settings) {
    return null;
  }
  return window.App.settings;
};

const useSuppressQuitConfirm = (): {
  suppressed: boolean;
  toggle: () => void;
  ready: boolean;
} => {
  const [suppressed, setSuppressed] = useState(false);
  const [ready, setReady] = useState(false);
  const api = resolveSettingsAccess();

  useEffect(() => {
    if (!api) {
      setReady(true);
      return;
    }
    api
      .getItem(SETTINGS_KEY)
      .then(value => {
        setSuppressed(value === 'true');
        setReady(true);
      })
      .catch(() => {
        setReady(true);
      });
  }, [api]);

  const toggle = useCallback(() => {
    const next = !suppressed;
    setSuppressed(next);
    if (!api) return;
    const value = next ? 'true' : 'false';
    api.setItem(SETTINGS_KEY, value).catch(() => undefined);
  }, [api, suppressed]);

  return { suppressed, toggle, ready };
};

export const SETTINGS_QUIT_CONFIRM_SECTION_ID = 'quit-confirm';

export const createSettingsQuitConfirmSectionSpec =
  (): SettingsSectionSpec => ({
    id: SETTINGS_QUIT_CONFIRM_SECTION_ID,
    title: i18n.t('quitConfirm.title', { ns: 'settings' }),
    order: 48,
    validate: () => true,
    render: () => <SettingsQuitConfirmSection />,
  });

const switchCardClass = [
  'flex items-center justify-between gap-4 px-0 py-2 md:col-span-2',
].join(' ');

export function SettingsQuitConfirmSection() {
  const { t } = useTranslation('settings');
  const { suppressed, toggle, ready } = useSuppressQuitConfirm();

  return (
    <section className="space-y-2">
      <div className="space-y-1">
        <h2 className="text-sm font-semibold text-foreground">
          {t('quitConfirm.title')}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t('quitConfirm.description')}
        </p>
      </div>
      <div
        className={[
          'flex flex-col gap-2 rounded-xl px-4 py-3',
          UI_SURFACE.surface1,
          UI_SURFACE.ring,
        ].join(' ')}
        data-settings-module-card="quit-confirm"
      >
        <label className={switchCardClass}>
          <span className="select-text text-xs font-medium text-muted-foreground">
            {t('quitConfirm.confirmBeforeQuit')}
          </span>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              checked={!suppressed}
              disabled={!ready}
              onChange={toggle}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)] peer-disabled:opacity-40" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
          </span>
        </label>
      </div>
    </section>
  );
}
