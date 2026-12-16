import type { SettingsBehaviorSectionProps } from './ui/SettingsBehaviorSection';

// behaviorFieldSchema defines the behavior-field keys rendered in section view.
export type BehaviorFieldSchema = keyof Pick<
  SettingsBehaviorSectionProps,
  | 'sttAutoCommitSilenceMs'
  | 'sttAutoCommitMinChars'
  | 'sttSentenceWindowSec'
  | 'sttSentenceMinSpeechMs'
  | 'sttVadEngine'
  | 'sttVadCompactEnabled'
  | 'aiRequestTimeoutMs'
  | 'questionFormatStrategy'
>;
