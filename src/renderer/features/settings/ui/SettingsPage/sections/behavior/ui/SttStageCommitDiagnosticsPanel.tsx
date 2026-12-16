// Commit and diagnostics stage panel for STT tuning pipeline.
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';

import { SETTINGS_INPUT_C_XS } from '../../../fieldStyles';
import { SettingsFieldsGrid } from '../../common/ui/SettingsFieldsGrid';
import { SettingsLabeledField } from '../../common/ui/SettingsLabeledField';
import { BehaviorSwitchGroup } from './BehaviorSwitchGroup';
import { SettingsNumberInput } from './SettingsNumberInput';

type SttStageCommitDiagnosticsPanelProps = {
  text: {
    sendRefineWaitMs?: string;
    patchHighlightMs?: string;
    showRefineDiagnostics?: string;
    sendRefineWaitMsTooltip?: string;
    patchHighlightMsTooltip?: string;
    showRefineDiagnosticsTooltip?: string;
  };
  sttTuningConfig: SttTuningConfig;
  onSttTuningConfigChange?: (value: Partial<SttTuningConfig>) => void;
};

export const SttStageCommitDiagnosticsPanel = ({
  text,
  sttTuningConfig,
  onSttTuningConfigChange,
}: SttStageCommitDiagnosticsPanelProps) => {
  const switchClassName =
    'flex items-center justify-between gap-3 border-b border-[var(--ui-border)] px-0 pb-2 md:col-span-2';
  const inputClassName = `${SETTINGS_INPUT_C_XS}`;

  return (
    <SettingsFieldsGrid columns={2} className="gap-y-2">
      <SettingsLabeledField
        label={text.sendRefineWaitMs ?? 'Commit wait for refine (ms)'}
        labelTitle={text.sendRefineWaitMsTooltip}
      >
        <SettingsNumberInput
          aria-label={text.sendRefineWaitMs}
          className={inputClassName}
          min={0}
          max={800}
          step={50}
          value={sttTuningConfig.sendRefineWaitMs}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              sendRefineWaitMs: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.patchHighlightMs ?? 'Patch highlight (ms)'}
        labelTitle={text.patchHighlightMsTooltip}
      >
        <SettingsNumberInput
          aria-label={text.patchHighlightMs}
          className={inputClassName}
          min={100}
          max={3000}
          step={50}
          value={sttTuningConfig.patchHighlightMs}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              patchHighlightMs: value,
            })
          }
        />
      </SettingsLabeledField>
      <BehaviorSwitchGroup
        className={switchClassName}
        label={text.showRefineDiagnostics ?? 'Show refine diagnostics'}
        tooltip={text.showRefineDiagnosticsTooltip}
        checked={sttTuningConfig.showRefineDiagnostics}
        onChange={value =>
          onSttTuningConfigChange?.({
            showRefineDiagnostics: value,
          })
        }
      />
    </SettingsFieldsGrid>
  );
};
