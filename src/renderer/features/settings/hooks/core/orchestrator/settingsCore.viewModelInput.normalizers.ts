// Normalizer functions for view-model input values.
import type { SettingsPageProps } from 'renderer/features/settings/ui';

import type {
  MacosAuthStatusInput,
  QuestionFormatInput,
} from './settingsCore.viewModelInput.types';

export const normalizeQuestionFormatStrategy = (
  value: QuestionFormatInput
): SettingsPageProps['questionFormatStrategy'] =>
  value === 'default' ? 'basic' : value;

export const normalizeMacosAuthStatus = (
  value: MacosAuthStatusInput
): SettingsPageProps['sttMacosAuthStatus'] =>
  value === 'unknown' ? null : value;
