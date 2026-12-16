import { useTranslation } from 'react-i18next';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';

/** Preferences for the text-model fallback path. */
export function CapabilityFallbackSettings() {
  const { t } = useTranslation('settings');
  const enabled = useSettingsStore(state => state.capabilityFallbackEnabled);
  const cloudAllowed = useSettingsStore(
    state => state.capabilityFallbackCloudAllowed
  );
  const setEnabled = useSettingsStore(
    state => state.setCapabilityFallbackEnabled
  );
  const setCloudAllowed = useSettingsStore(
    state => state.setCapabilityFallbackCloudAllowed
  );
  return (
    <section className="space-y-4">
      <GroupTitle
        title={t('capabilityFallback.title')}
        description={t('capabilityFallback.description')}
      />
      <div
        data-settings-module-card="capability-fallback"
        className={[
          'space-y-6 rounded-xl px-4 py-4 sm:px-5',
          UI_SURFACE.surface1,
          UI_SURFACE.ring,
        ].join(' ')}
      >
        <label className="flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-foreground">
            {t('capabilityFallback.automatic')}
          </span>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              checked={enabled}
              onChange={event => setEnabled(event.target.checked)}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)]" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4" />
          </span>
        </label>
        <label className="flex items-center justify-between gap-4">
          <span>
            <span className="block text-sm font-medium text-foreground">
              {t('capabilityFallback.cloud')}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              {t('capabilityFallback.cloudDescription')}
            </span>
          </span>
          <span className="relative inline-flex items-center">
            <input
              type="checkbox"
              checked={cloudAllowed}
              disabled={!enabled}
              onChange={event => setCloudAllowed(event.target.checked)}
              className="peer sr-only"
            />
            <span className="h-5 w-9 rounded-full bg-[var(--ui-control-track)] peer-checked:bg-[var(--ui-action)] peer-disabled:opacity-40" />
            <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[var(--ui-control-thumb)] peer-checked:translate-x-4 peer-disabled:opacity-40" />
          </span>
        </label>
      </div>
    </section>
  );
}
