import {
  STREAM_THROTTLE_PRESETS,
  type StreamThrottlePreset,
  detectPresetFromSettings,
} from 'lib/ai/stream/streamThrottlePresets';
// src/renderer/features/settings/ui/SettingsPage/sections/stream/StreamSettingsSection.tsx
import type React from 'react';
import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { SETTINGS_PAGE_TEXT } from '../../text/settingsPageText';
import { BehaviorSwitchGroup } from '../behavior/ui/BehaviorSwitchGroup';

export const StreamSettingsSection: React.FC = () => {
  const streamThrottleSettings = useSettingsStore(
    state => state.streamThrottleSettings
  );
  const updateStreamThrottleSettings = useSettingsStore(
    state => state.updateStreamThrottleSettings
  );
  const setStreamThrottleEnabled = useSettingsStore(
    state => state.setStreamThrottleEnabled
  );
  const setStreamThrottleContentInterval = useSettingsStore(
    state => state.setStreamThrottleContentInterval
  );
  const setStreamThrottleReasoningInterval = useSettingsStore(
    state => state.setStreamThrottleReasoningInterval
  );

  const activePreset = detectPresetFromSettings(streamThrottleSettings);

  const applyPreset = (preset: StreamThrottlePreset) => {
    const presetConfig = STREAM_THROTTLE_PRESETS[preset];
    updateStreamThrottleSettings(presetConfig);
  };

  const handleEnabledChange = (enabled: boolean) => {
    setStreamThrottleEnabled(enabled);
  };

  const handleContentIntervalChange = (interval: number) => {
    setStreamThrottleContentInterval(interval);
  };

  const handleReasoningIntervalChange = (interval: number) => {
    setStreamThrottleReasoningInterval(interval);
  };

  return (
    <section className="space-y-3">
      <GroupTitle
        title={SETTINGS_PAGE_TEXT.advanced.streamThrottle.heading}
        description={SETTINGS_PAGE_TEXT.advanced.streamThrottle.description}
      />

      <div
        data-settings-module-card="stream"
        className="grid gap-2.5 border-t border-[var(--ui-border)] pt-2"
      >
        <BehaviorSwitchGroup
          className="flex w-full items-center justify-between gap-3 px-0 py-0.5"
          label={SETTINGS_PAGE_TEXT.advanced.streamThrottle.enabledLabel}
          checked={streamThrottleSettings.enabled}
          onChange={handleEnabledChange}
        />

        {streamThrottleSettings.enabled ? (
          <>
            <div className="grid grid-cols-3 gap-2">
              {(
                ['smooth', 'balanced', 'performance'] as StreamThrottlePreset[]
              ).map(preset => (
                <button
                  key={preset}
                  onClick={() => applyPreset(preset)}
                  className={[
                    'h-7.5 rounded-md text-xs font-medium transition-colors',
                    activePreset === preset
                      ? 'bg-[var(--ui-action)] text-[color:var(--ui-action-foreground)]'
                      : 'border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-foreground hover:bg-[var(--ui-neutral-hover)]',
                  ].join(' ')}
                >
                  {SETTINGS_PAGE_TEXT.advanced.streamThrottle.presets[preset]}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="select-text text-xs text-muted-foreground">
                    {
                      SETTINGS_PAGE_TEXT.advanced.streamThrottle
                        .contentIntervalLabel
                    }
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="select-text text-xs text-muted-foreground">
                      {streamThrottleSettings.contentBaseInterval}ms
                    </span>
                  </div>
                </div>
                <input
                  aria-label={
                    SETTINGS_PAGE_TEXT.advanced.streamThrottle
                      .contentIntervalLabel
                  }
                  type="range"
                  min={30}
                  max={100}
                  value={streamThrottleSettings.contentBaseInterval}
                  style={
                    {
                      '--settings-range-progress': `${((streamThrottleSettings.contentBaseInterval - 30) / 70) * 100}%`,
                    } as React.CSSProperties
                  }
                  onChange={e =>
                    handleContentIntervalChange(Number(e.target.value))
                  }
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--ui-control-track)] accent-[var(--ui-action)]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="select-text text-xs text-muted-foreground">
                    {
                      SETTINGS_PAGE_TEXT.advanced.streamThrottle
                        .reasoningIntervalLabel
                    }
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="select-text text-xs text-muted-foreground">
                      {streamThrottleSettings.reasoningBaseInterval}ms
                    </span>
                  </div>
                </div>
                <input
                  aria-label={
                    SETTINGS_PAGE_TEXT.advanced.streamThrottle
                      .reasoningIntervalLabel
                  }
                  type="range"
                  min={30}
                  max={100}
                  value={streamThrottleSettings.reasoningBaseInterval}
                  style={
                    {
                      '--settings-range-progress': `${((streamThrottleSettings.reasoningBaseInterval - 30) / 70) * 100}%`,
                    } as React.CSSProperties
                  }
                  onChange={e =>
                    handleReasoningIntervalChange(Number(e.target.value))
                  }
                  className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--ui-control-track)] accent-[var(--ui-action)]"
                />
              </div>
            </div>

            <p className="select-text text-[length:var(--ui-font-size-11px)] text-[color:var(--ui-text-subtle)]">
              {SETTINGS_PAGE_TEXT.advanced.streamThrottle.helperText}
            </p>
          </>
        ) : null}
      </div>
    </section>
  );
};
