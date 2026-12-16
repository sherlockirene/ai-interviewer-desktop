// Preset selection bar for STT tuning presets.
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';
import {
  STT_TUNING_PRESETS,
  STT_TUNING_PRESET_IDS,
  type SttTuningPresetId,
  type SttTuningPresetResolvedId,
} from 'shared/stt/sttTuningPresets';

/** 中文：预设栏仅展示当前选择，并通过原回调交付预设配置。 */
type SttPresetBarProps = {
  heading: string;
  customLabel: string;
  activePresetId: SttTuningPresetResolvedId;
  options: {
    balanced: string;
    'noisy-room': string;
    'soft-voice': string;
    'low-latency': string;
  };
  /** 中文：presetId 为用户选项，config 为对应的完整调优配置。 */
  onSelectPreset: (
    presetId: SttTuningPresetId,
    config: SttTuningConfig
  ) => void;
  onSelectCustom?: () => void;
};

export const SttPresetBar = ({
  heading,
  customLabel,
  activePresetId,
  options,
  onSelectPreset,
  onSelectCustom,
}: SttPresetBarProps) => {
  return (
    <section className="space-y-2" data-testid="stt-preset-select">
      <div className="flex items-center justify-between gap-2">
        <h4 className="select-text text-[length:var(--ui-font-size-11px)] font-semibold uppercase tracking-wide text-muted-foreground">
          {heading}
        </h4>
      </div>
      <div className="flex flex-wrap gap-2">
        {STT_TUNING_PRESET_IDS.map(presetId => {
          const active = activePresetId === presetId;
          return (
            <button
              key={presetId}
              type="button"
              className={[
                'rounded-md border px-2 py-1 text-xs transition',
                active
                  ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[color:var(--ui-action)]'
                  : 'border-[var(--ui-border)] text-muted-foreground hover:text-foreground',
              ].join(' ')}
              data-preset-id={presetId}
              data-selected={active ? 'true' : 'false'}
              onClick={() =>
                onSelectPreset(presetId, STT_TUNING_PRESETS[presetId])
              }
            >
              {options[presetId]}
            </button>
          );
        })}
        <button
          type="button"
          className={[
            'rounded-md border px-2 py-1 text-xs transition',
            activePresetId === 'custom'
              ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[color:var(--ui-action)]'
              : 'border-[var(--ui-border)] text-muted-foreground hover:text-foreground',
          ].join(' ')}
          data-preset-id="custom"
          data-selected={activePresetId === 'custom' ? 'true' : 'false'}
          onClick={() => onSelectCustom?.()}
        >
          {customLabel}
        </button>
      </div>
    </section>
  );
};
