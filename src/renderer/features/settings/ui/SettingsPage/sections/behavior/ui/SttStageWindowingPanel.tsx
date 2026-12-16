// Windowing stage panel for STT tuning pipeline.
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';

import { SETTINGS_INPUT_C_XS } from '../../../fieldStyles';
import { SettingsFieldsGrid } from '../../common/ui/SettingsFieldsGrid';
import { SettingsLabeledField } from '../../common/ui/SettingsLabeledField';
import { SettingsNumberInput } from './SettingsNumberInput';

type SttStageWindowingPanelProps = {
  text: {
    captureWindowSec?: string;
    rightEdgeProtectionSec?: string;
    captureWindowSecTooltip?: string;
    rightEdgeProtectionSecTooltip?: string;
  };
  sttTuningConfig: SttTuningConfig;
  onSttTuningConfigChange?: (value: Partial<SttTuningConfig>) => void;
};

export const SttStageWindowingPanel = ({
  text,
  sttTuningConfig,
  onSttTuningConfigChange,
}: SttStageWindowingPanelProps) => {
  return (
    <SettingsFieldsGrid columns={2} className="gap-y-2">
      <SettingsLabeledField
        label={text.captureWindowSec ?? 'Capture window (sec)'}
        labelTitle={text.captureWindowSecTooltip}
      >
        <SettingsNumberInput
          aria-label={text.captureWindowSec}
          className={`${SETTINGS_INPUT_C_XS}`}
          min={10}
          max={60}
          step={1}
          value={sttTuningConfig.captureWindowSec}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              captureWindowSec: value,
            })
          }
        />
      </SettingsLabeledField>
      <SettingsLabeledField
        label={text.rightEdgeProtectionSec ?? 'Right-edge protection (sec)'}
        labelTitle={text.rightEdgeProtectionSecTooltip}
      >
        <SettingsNumberInput
          aria-label={text.rightEdgeProtectionSec}
          className={`${SETTINGS_INPUT_C_XS}`}
          min={0.2}
          max={5}
          step={0.1}
          value={sttTuningConfig.rightEdgeProtectionSec}
          onValueChange={value =>
            onSttTuningConfigChange?.({
              rightEdgeProtectionSec: value,
            })
          }
        />
      </SettingsLabeledField>
    </SettingsFieldsGrid>
  );
};
