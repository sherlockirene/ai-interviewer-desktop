// Capture stage panel for STT tuning pipeline.
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';

import { SETTINGS_INPUT_C_XS } from '../../../fieldStyles';
import { SettingsFieldsGrid } from '../../common/ui/SettingsFieldsGrid';
import { SettingsLabeledField } from '../../common/ui/SettingsLabeledField';
import { BehaviorSwitchGroup } from './BehaviorSwitchGroup';
import { SettingsNumberInput } from './SettingsNumberInput';

type SttStageCapturePanelProps = {
  text: {
    adaptiveGateEnabled?: string;
    minSpeechMs?: string;
    preRollMs?: string;
    hangoverMs?: string;
    mergeGapMs?: string;
    adaptiveGateEnabledTooltip?: string;
    minSpeechMsTooltip?: string;
    preRollMsTooltip?: string;
    hangoverMsTooltip?: string;
    mergeGapMsTooltip?: string;
  };
  sttTuningConfig: SttTuningConfig;
  onSttTuningConfigChange?: (value: Partial<SttTuningConfig>) => void;
};

export const SttStageCapturePanel = ({
  text,
  sttTuningConfig,
  onSttTuningConfigChange,
}: SttStageCapturePanelProps) => {
  return (
    <SettingsFieldsGrid columns={2} className="gap-y-2">
      <BehaviorSwitchGroup
        className="flex items-center justify-between gap-3 border-b border-[var(--ui-border)] px-0 pb-2 md:col-span-2"
        label={text.adaptiveGateEnabled ?? 'Enable adaptive gate'}
        tooltip={text.adaptiveGateEnabledTooltip}
        checked={sttTuningConfig.adaptiveGateEnabled}
        onChange={value =>
          onSttTuningConfigChange?.({
            adaptiveGateEnabled: value,
          })
        }
      />
      <SettingsLabeledField
        label={text.minSpeechMs ?? 'Min speech (ms)'}
        labelTitle={text.minSpeechMsTooltip}
      >
        <SettingsNumberInput
          aria-label={text.minSpeechMs}
          className={`${SETTINGS_INPUT_C_XS}`}
          min={80}
          max={3000}
          step={10}
          value={sttTuningConfig.minSpeechMs}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              minSpeechMs: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.preRollMs ?? 'Pre-roll (ms)'}
        labelTitle={text.preRollMsTooltip}
      >
        <SettingsNumberInput
          aria-label={text.preRollMs}
          className={`${SETTINGS_INPUT_C_XS}`}
          min={80}
          max={400}
          step={10}
          value={sttTuningConfig.preRollMs}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              preRollMs: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.hangoverMs ?? 'Hangover (ms)'}
        labelTitle={text.hangoverMsTooltip}
      >
        <SettingsNumberInput
          aria-label={text.hangoverMs}
          className={`${SETTINGS_INPUT_C_XS}`}
          min={120}
          max={600}
          step={10}
          value={sttTuningConfig.hangoverMs}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              hangoverMs: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.mergeGapMs ?? 'Merge gap (ms)'}
        labelTitle={text.mergeGapMsTooltip}
      >
        <SettingsNumberInput
          aria-label={text.mergeGapMs}
          className={`${SETTINGS_INPUT_C_XS}`}
          min={80}
          max={500}
          step={10}
          value={sttTuningConfig.mergeGapMs}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              mergeGapMs: value,
            })
          }
        />
      </SettingsLabeledField>
    </SettingsFieldsGrid>
  );
};
