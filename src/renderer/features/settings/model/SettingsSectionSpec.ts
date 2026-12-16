// Settings section specification contracts for modular page composition.
import type { ReactNode } from 'react';
import type { SttSessionMode } from 'shared/stt/types';
import type { SttTuningPresetResolvedId } from 'shared/stt/sttTuningPresets';

import type { SettingsPageProps } from
  'renderer/features/settings/ui/SettingsPage/types/SettingsPage.types';
import type { SttVadEngine } from 'renderer/store/settings/useSettingsStore';
import type { SttTuningConfig } from 'shared/stt/sttTuningConfig';

export type SettingsSectionsContext = {
  props: SettingsPageProps;
  textAvailableProviders: SettingsPageProps['availableAiProviders'];
  sttSessionMode: SttSessionMode;
  sttSentenceWindowSec: number;
  sttSentenceTrimLeadingSilence: boolean;
  sttSentenceMinSpeechMs: number;
  sttVadEngine: SttVadEngine;
  sttVadCompactEnabled: boolean;
  sttTuningConfig: SttTuningConfig;
  sttTuningPresetSelection: SttTuningPresetResolvedId;
  sttTuningCustomSnapshot: SttTuningConfig;
  onSttSentenceWindowSecChange: (value: number) => void;
  onSttSentenceTrimLeadingSilenceChange: (value: boolean) => void;
  onSttSentenceMinSpeechMsChange: (value: number) => void;
  onSttVadEngineChange: (value: SttVadEngine) => void;
  onSttVadCompactEnabledChange: (value: boolean) => void;
  onSttTuningConfigChange: (value: Partial<SttTuningConfig>) => void;
  onSttTuningPresetSelectionChange: (
    value: SttTuningPresetResolvedId
  ) => void;
  onSttTuningCustomSnapshotChange: (value: Partial<SttTuningConfig>) => void;
  onResetSttTuningConfig: () => void;
};

export type SettingsSectionSpec = {
  id: string;
  title: string;
  order: number;
  featureFlag?: string;
  validate?: (context: SettingsSectionsContext) => boolean;
  render: (context: SettingsSectionsContext) => ReactNode;
};
