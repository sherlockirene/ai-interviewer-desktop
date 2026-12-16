// Behavior and advanced settings section for SettingsPage.
import type {
  QuestionFormatStrategy,
  SttVadEngine,
} from 'renderer/store/settings/useSettingsStore';
import {
  STT_TUNING_DEFAULTS,
  type SttTuningConfig,
} from 'shared/stt/sttTuningConfig';
import type { SttTuningPresetResolvedId } from 'shared/stt/sttTuningPresets';
import type { SttSessionMode } from 'shared/stt/types';

import { GroupTitle } from 'renderer/shared/ui/shared/ui/GroupTitle';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import {
  SETTINGS_INPUT_C_SM,
  SETTINGS_SELECT_C_SM,
} from '../../../fieldStyles';
import { SETTINGS_PAGE_TEXT } from '../../../text/settingsPageText';
import { SettingsFieldsGrid } from '../../common/ui/SettingsFieldsGrid';
import { SettingsLabeledField } from '../../common/ui/SettingsLabeledField';
import { BEHAVIOR_SWITCH_CARD_CLASS_NAME } from '../behaviorItems';
import {
  DEFAULT_STT_SESSION_MODE,
  isContinuousStreamMode,
  isSentenceWindowCommitMode,
} from '../behaviorSchema';
import { BehaviorSwitchGroup } from './BehaviorSwitchGroup';
import { SettingsNumberInput } from './SettingsNumberInput';
import { SettingsSttTuningPipeline } from './SettingsSttTuningPipeline';

type AdvancedText = {
  heading: string;
  description: string;
  silenceLabel: string;
  minCharsLabel: string;
  sentenceWindowLabel: string;
  sentenceTrimLeadingSilenceLabel: string;
  sentenceMinSpeechMsLabel: string;
  vadEngineLabel: string;
  vadCompactEnabledLabel: string;
  vadEngineOptions: {
    energy: string;
    silero: string;
  };
  sttTuningHeading?: string;
  sttTuningDescription?: string;
  sttTuningResetButton?: string;
  sttTuningPreset?: {
    heading: string;
    customLabel: string;
    options: {
      balanced: string;
      'noisy-room': string;
      'soft-voice': string;
      'low-latency': string;
    };
    resetStageButtons: {
      capture: string;
      windowing: string;
      refine: string;
      commitDiagnostics: string;
    };
  };
  sttTuningStageStatus?: {
    enabled: string;
    disabled: string;
  };
  sttTuningLabels?: {
    energyGateEnabled?: string;
    adaptiveGateEnabled?: string;
    windowingEnabled?: string;
    sileroRefineEnabled?: string;
    captureWindowSec: string;
    preRollMs?: string;
    hangoverMs?: string;
    mergeGapMs?: string;
    rightEdgeProtectionSec: string;
    minSpeechMs: string;
    eventDrivenEnabled: string;
    fallbackIntervalSec: string;
    refineSliceSec: string;
    minUnrefinedSec: string;
    maxQueuePending: string;
    degradeFailThreshold: string;
    recoverProbeSec: string;
    sendRefineWaitMs?: string;
    patchHighlightMs: string;
    showRefineDiagnostics: string;
  };
  sttTuningGroupLabels?: {
    capture: string;
    windowing: string;
    refine: string;
    commitDiagnostics: string;
  };
  sttTuningGroupDescriptions?: {
    capture?: string;
    windowing?: string;
    refine?: string;
    commitDiagnostics?: string;
  };
  sttTuningLabelTooltips?: Partial<Record<keyof SttTuningConfig, string>>;
  timeoutLabel: string;
  formatLabel: string;
  formatOptions: {
    basic: string;
    structured: string;
  };
};

export type SettingsBehaviorSectionProps = {
  /** 中文：只折叠专业调优，不改变模式条件和参数回调。 */
  progressiveDisclosure?: boolean;
  text: AdvancedText;
  sttAutoCommitSilenceMs: number;
  sttAutoCommitMinChars: number;
  sttSentenceWindowSec: number;
  sttSentenceTrimLeadingSilence: boolean;
  sttSentenceMinSpeechMs: number;
  sttVadEngine: SttVadEngine;
  sttVadCompactEnabled: boolean;
  sttTuningConfig?: SttTuningConfig;
  sttTuningPresetSelection?: SttTuningPresetResolvedId;
  sttTuningCustomSnapshot?: SttTuningConfig;
  sttSessionMode?: SttSessionMode;
  aiRequestTimeoutMs: number;
  questionFormatStrategy: QuestionFormatStrategy;
  onSttAutoCommitSilenceMsChange: (value: number) => void;
  onSttAutoCommitMinCharsChange: (value: number) => void;
  onSttSentenceWindowSecChange: (value: number) => void;
  onSttSentenceTrimLeadingSilenceChange: (value: boolean) => void;
  onSttSentenceMinSpeechMsChange: (value: number) => void;
  onSttVadEngineChange: (value: SttVadEngine) => void;
  onSttVadCompactEnabledChange: (value: boolean) => void;
  onSttTuningConfigChange?: (value: Partial<SttTuningConfig>) => void;
  onSttTuningPresetSelectionChange?: (value: SttTuningPresetResolvedId) => void;
  onSttTuningCustomSnapshotChange?: (value: Partial<SttTuningConfig>) => void;
  onResetSttTuningConfig?: () => void;
  onAiRequestTimeoutMsChange: (value: number) => void;
  onQuestionFormatStrategyChange: (value: QuestionFormatStrategy) => void;
};

export function SettingsBehaviorSection({
  progressiveDisclosure = false,
  text,
  sttAutoCommitSilenceMs,
  sttAutoCommitMinChars,
  sttSentenceWindowSec,
  sttSentenceTrimLeadingSilence,
  sttSentenceMinSpeechMs,
  sttVadEngine,
  sttVadCompactEnabled,
  sttTuningConfig = STT_TUNING_DEFAULTS,
  sttTuningPresetSelection = 'balanced',
  sttTuningCustomSnapshot = STT_TUNING_DEFAULTS,
  sttSessionMode = DEFAULT_STT_SESSION_MODE,
  aiRequestTimeoutMs,
  questionFormatStrategy,
  onSttAutoCommitSilenceMsChange,
  onSttAutoCommitMinCharsChange,
  onSttSentenceWindowSecChange,
  onSttSentenceTrimLeadingSilenceChange,
  onSttSentenceMinSpeechMsChange,
  onSttVadEngineChange,
  onSttVadCompactEnabledChange,
  onSttTuningConfigChange,
  onSttTuningPresetSelectionChange,
  onSttTuningCustomSnapshotChange,
  onResetSttTuningConfig,
  onAiRequestTimeoutMsChange,
  onQuestionFormatStrategyChange,
}: SettingsBehaviorSectionProps) {
  const compactNumberInputClass = `${SETTINGS_INPUT_C_SM} ${UI_SURFACE.textPrimary}`;
  const compactSelectClass = `${SETTINGS_SELECT_C_SM} ${UI_SURFACE.textPrimary}`;

  const windowingEnabled = sttTuningConfig.windowingEnabled ?? true;
  const sileroRefineEnabled = sttTuningConfig.sileroRefineEnabled ?? true;
  const effectiveVadEngine: SttVadEngine = sileroRefineEnabled
    ? sttVadEngine
    : 'energy';
  return (
    <>
      <section className="space-y-2">
        <GroupTitle
          title={
            progressiveDisclosure
              ? SETTINGS_PAGE_TEXT.progressive.voiceHeading
              : text.heading
          }
          description={text.description}
        />
        <div data-settings-module-card="voice">
          <SettingsFieldsGrid columns={2} className="gap-x-4 gap-y-2.5">
            {isContinuousStreamMode(sttSessionMode) ||
            isSentenceWindowCommitMode(sttSessionMode) ? (
              <SettingsLabeledField label={text.silenceLabel}>
                <SettingsNumberInput
                  aria-label={text.silenceLabel}
                  className={compactNumberInputClass}
                  min={0}
                  step={50}
                  value={sttAutoCommitSilenceMs}
                  onValueChange={onSttAutoCommitSilenceMsChange}
                />
              </SettingsLabeledField>
            ) : null}
            {isContinuousStreamMode(sttSessionMode) ? (
              <>
                <SettingsLabeledField label={text.minCharsLabel}>
                  <SettingsNumberInput
                    aria-label={text.minCharsLabel}
                    className={compactNumberInputClass}
                    min={1}
                    step={1}
                    value={sttAutoCommitMinChars}
                    onValueChange={onSttAutoCommitMinCharsChange}
                  />
                </SettingsLabeledField>
              </>
            ) : null}
            {isSentenceWindowCommitMode(sttSessionMode) ? (
              <>
                <SettingsLabeledField label={text.sentenceWindowLabel}>
                  <SettingsNumberInput
                    aria-label={text.sentenceWindowLabel}
                    className={compactNumberInputClass}
                    min={10}
                    max={60}
                    step={1}
                    value={sttSentenceWindowSec}
                    onValueChange={onSttSentenceWindowSecChange}
                  />
                </SettingsLabeledField>
                <SettingsLabeledField label={text.sentenceMinSpeechMsLabel}>
                  <SettingsNumberInput
                    aria-label={text.sentenceMinSpeechMsLabel}
                    className={compactNumberInputClass}
                    min={100}
                    step={50}
                    value={sttSentenceMinSpeechMs}
                    onValueChange={onSttSentenceMinSpeechMsChange}
                  />
                </SettingsLabeledField>
                <SettingsLabeledField label={text.vadEngineLabel}>
                  <select
                    aria-label={text.vadEngineLabel}
                    className={compactSelectClass}
                    value={effectiveVadEngine}
                    disabled={!sileroRefineEnabled}
                    onChange={event =>
                      onSttVadEngineChange(event.target.value as SttVadEngine)
                    }
                  >
                    <option value="energy">
                      {text.vadEngineOptions.energy}
                    </option>
                    <option value="silero">
                      {text.vadEngineOptions.silero}
                    </option>
                  </select>
                </SettingsLabeledField>
                <BehaviorSwitchGroup
                  className={BEHAVIOR_SWITCH_CARD_CLASS_NAME}
                  label={text.sentenceTrimLeadingSilenceLabel}
                  checked={sttSentenceTrimLeadingSilence}
                  onChange={onSttSentenceTrimLeadingSilenceChange}
                />
                <BehaviorSwitchGroup
                  className={BEHAVIOR_SWITCH_CARD_CLASS_NAME}
                  label={text.vadCompactEnabledLabel}
                  checked={sttVadCompactEnabled}
                  onChange={onSttVadCompactEnabledChange}
                />
              </>
            ) : null}
            <SettingsLabeledField label={text.timeoutLabel}>
              <SettingsNumberInput
                aria-label={text.timeoutLabel}
                className={compactNumberInputClass}
                min={500}
                step={100}
                value={aiRequestTimeoutMs}
                onValueChange={onAiRequestTimeoutMsChange}
              />
            </SettingsLabeledField>
            <SettingsLabeledField label={text.formatLabel}>
              <select
                aria-label={text.formatLabel}
                className={compactSelectClass}
                value={questionFormatStrategy}
                onChange={event =>
                  onQuestionFormatStrategyChange(
                    event.target.value as QuestionFormatStrategy
                  )
                }
              >
                <option value="basic">{text.formatOptions.basic}</option>
                <option value="structured" disabled>
                  {text.formatOptions.structured}
                </option>
              </select>
            </SettingsLabeledField>
          </SettingsFieldsGrid>
        </div>
        {isSentenceWindowCommitMode(sttSessionMode) ? (
          <SettingsSttTuningPipeline
            progressiveDisclosure={progressiveDisclosure}
            text={text}
            sttTuningConfig={sttTuningConfig}
            sttTuningPresetSelection={sttTuningPresetSelection}
            windowingEnabled={windowingEnabled}
            sileroRefineEnabled={sileroRefineEnabled}
            onSttTuningConfigChange={onSttTuningConfigChange}
            onSttTuningPresetSelectionChange={onSttTuningPresetSelectionChange}
            onSttTuningCustomSnapshotChange={onSttTuningCustomSnapshotChange}
            onResetSttTuningConfig={onResetSttTuningConfig}
          />
        ) : null}
      </section>
    </>
  );
}
