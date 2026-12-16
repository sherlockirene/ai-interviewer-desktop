import type { SettingsSectionSpec } from 'renderer/features/settings/model/SettingsSectionSpec';
// Behavior section spec and public entry.
import { SETTINGS_PAGE_TEXT } from 'renderer/features/settings/ui/SettingsPage/text/settingsPageText';
import { SettingsBehaviorSection } from './ui/SettingsBehaviorSection';

export { SettingsBehaviorSection } from './ui/SettingsBehaviorSection';

export const SETTINGS_BEHAVIOR_SECTION_ID = 'behavior';

export const createSettingsBehaviorSectionSpec = (): SettingsSectionSpec => ({
  id: SETTINGS_BEHAVIOR_SECTION_ID,
  title: SETTINGS_PAGE_TEXT.advanced.heading,
  order: 20,
  validate: () => true,
  render: context => {
    const { props } = context;
    return (
      <SettingsBehaviorSection
        progressiveDisclosure
        text={{
          ...SETTINGS_PAGE_TEXT.advanced,
          ...SETTINGS_PAGE_TEXT.progressive.voiceLabels,
          description: SETTINGS_PAGE_TEXT.progressive.voiceDescription,
          sttTuningHeading: SETTINGS_PAGE_TEXT.progressive.presetHeading,
          sttTuningDescription:
            SETTINGS_PAGE_TEXT.progressive.presetDescription,
        }}
        sttAutoCommitSilenceMs={props.sttAutoCommitSilenceMs}
        sttAutoCommitMinChars={props.sttAutoCommitMinChars}
        sttSentenceWindowSec={context.sttSentenceWindowSec}
        sttSentenceTrimLeadingSilence={context.sttSentenceTrimLeadingSilence}
        sttSentenceMinSpeechMs={context.sttSentenceMinSpeechMs}
        sttVadEngine={context.sttVadEngine}
        sttVadCompactEnabled={context.sttVadCompactEnabled}
        sttTuningConfig={context.sttTuningConfig}
        sttTuningPresetSelection={context.sttTuningPresetSelection}
        sttTuningCustomSnapshot={context.sttTuningCustomSnapshot}
        sttSessionMode={context.sttSessionMode}
        aiRequestTimeoutMs={props.aiRequestTimeoutMs}
        questionFormatStrategy={props.questionFormatStrategy}
        onSttAutoCommitSilenceMsChange={props.onSttAutoCommitSilenceMsChange}
        onSttAutoCommitMinCharsChange={props.onSttAutoCommitMinCharsChange}
        onSttSentenceWindowSecChange={context.onSttSentenceWindowSecChange}
        onSttSentenceTrimLeadingSilenceChange={
          context.onSttSentenceTrimLeadingSilenceChange
        }
        onSttSentenceMinSpeechMsChange={context.onSttSentenceMinSpeechMsChange}
        onSttVadEngineChange={context.onSttVadEngineChange}
        onSttVadCompactEnabledChange={context.onSttVadCompactEnabledChange}
        onSttTuningConfigChange={context.onSttTuningConfigChange}
        onSttTuningPresetSelectionChange={
          context.onSttTuningPresetSelectionChange
        }
        onSttTuningCustomSnapshotChange={
          context.onSttTuningCustomSnapshotChange
        }
        onResetSttTuningConfig={context.onResetSttTuningConfig}
        onAiRequestTimeoutMsChange={props.onAiRequestTimeoutMsChange}
        onQuestionFormatStrategyChange={props.onQuestionFormatStrategyChange}
      />
    );
  },
});
