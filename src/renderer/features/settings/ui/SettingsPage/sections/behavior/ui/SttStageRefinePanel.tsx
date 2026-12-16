// Refine stage panel for STT tuning pipeline.
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';

import { SETTINGS_INPUT_C_XS } from '../../../fieldStyles';
import { SettingsFieldsGrid } from '../../common/ui/SettingsFieldsGrid';
import { SettingsLabeledField } from '../../common/ui/SettingsLabeledField';
import { BehaviorSwitchGroup } from './BehaviorSwitchGroup';
import { SettingsNumberInput } from './SettingsNumberInput';

type SttStageRefinePanelProps = {
  text: {
    refineSliceSec?: string;
    fallbackIntervalSec?: string;
    minUnrefinedSec?: string;
    maxQueuePending?: string;
    degradeFailThreshold?: string;
    recoverProbeSec?: string;
    eventDrivenEnabled?: string;
    refineSliceSecTooltip?: string;
    fallbackIntervalSecTooltip?: string;
    minUnrefinedSecTooltip?: string;
    maxQueuePendingTooltip?: string;
    degradeFailThresholdTooltip?: string;
    recoverProbeSecTooltip?: string;
    eventDrivenEnabledTooltip?: string;
  };
  sttTuningConfig: SttTuningConfig;
  onSttTuningConfigChange?: (value: Partial<SttTuningConfig>) => void;
};

export const SttStageRefinePanel = ({
  text,
  sttTuningConfig,
  onSttTuningConfigChange,
}: SttStageRefinePanelProps) => {
  const switchClassName =
    'flex items-center justify-between gap-3 border-b border-[var(--ui-border)] px-0 pb-2 md:col-span-2';
  const inputClassName = `${SETTINGS_INPUT_C_XS}`;

  return (
    <SettingsFieldsGrid columns={2} className="gap-y-2">
      <SettingsLabeledField
        label={text.refineSliceSec ?? 'Refine slice (sec)'}
        labelTitle={text.refineSliceSecTooltip}
      >
        <SettingsNumberInput
          aria-label={text.refineSliceSec}
          className={inputClassName}
          min={1}
          max={15}
          step={0.5}
          value={sttTuningConfig.refineSliceSec}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              refineSliceSec: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.fallbackIntervalSec ?? 'Fallback interval (sec)'}
        labelTitle={text.fallbackIntervalSecTooltip}
      >
        <SettingsNumberInput
          aria-label={text.fallbackIntervalSec}
          className={inputClassName}
          min={1}
          max={20}
          step={0.5}
          value={sttTuningConfig.fallbackIntervalSec}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              fallbackIntervalSec: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.minUnrefinedSec ?? 'Min unrefined span (sec)'}
        labelTitle={text.minUnrefinedSecTooltip}
      >
        <SettingsNumberInput
          aria-label={text.minUnrefinedSec}
          className={inputClassName}
          min={0.5}
          max={10}
          step={0.1}
          value={sttTuningConfig.minUnrefinedSec}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              minUnrefinedSec: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.maxQueuePending ?? 'Max refine queue pending'}
        labelTitle={text.maxQueuePendingTooltip}
      >
        <SettingsNumberInput
          aria-label={text.maxQueuePending}
          className={inputClassName}
          min={1}
          max={64}
          step={1}
          value={sttTuningConfig.maxQueuePending}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              maxQueuePending: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.degradeFailThreshold ?? 'Degrade fail threshold'}
        labelTitle={text.degradeFailThresholdTooltip}
      >
        <SettingsNumberInput
          aria-label={text.degradeFailThreshold}
          className={inputClassName}
          min={1}
          max={20}
          step={1}
          value={sttTuningConfig.degradeFailThreshold}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              degradeFailThreshold: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.recoverProbeSec ?? 'Recover probe interval (sec)'}
        labelTitle={text.recoverProbeSecTooltip}
      >
        <SettingsNumberInput
          aria-label={text.recoverProbeSec}
          className={inputClassName}
          min={5}
          max={120}
          step={1}
          value={sttTuningConfig.recoverProbeSec}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              recoverProbeSec: value,
            })
          }
        />
      </SettingsLabeledField>
      <BehaviorSwitchGroup
        className={switchClassName}
        label={text.eventDrivenEnabled ?? 'Enable event-driven refine'}
        tooltip={text.eventDrivenEnabledTooltip}
        checked={sttTuningConfig.eventDrivenEnabled}
        onChange={value =>
          onSttTuningConfigChange?.({
            eventDrivenEnabled: value,
          })
        }
      />
    </SettingsFieldsGrid>
  );
};
