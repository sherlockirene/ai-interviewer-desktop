// settingsPageText defines copy and UI labels for SettingsPage.
import { createI18nTextProxy } from 'i18n/proxyText';
import { behaviorSectionText } from './behaviorSectionText';
import { commonSectionText } from './commonSectionText';
import { providerSectionText } from './providerSectionText';
import { softwareUpdateSectionText } from './softwareUpdateSectionText';

const SETTINGS_PAGE_TEXT_FALLBACK = {
  progressive: {
    voiceHeading: 'Recognition behavior',
    professionalHeading: 'Professional tuning',
    emptyKnowledgeBase:
      'No knowledge bases yet. Import a file below to get started.',
    voiceDescription:
      'Choose when speech is submitted and how audio is prepared.',
    presetHeading: 'Recognition profile',
    presetDescription: 'Choose a profile for your recording environment.',
    voiceLabels: {
      silenceLabel: 'Pause before submitting (ms)',
      sentenceWindowLabel: 'Maximum audio segment (seconds)',
      sentenceMinSpeechMsLabel: 'Minimum valid speech (ms)',
      vadEngineLabel: 'Speech detection',
      sentenceTrimLeadingSilenceLabel: 'Trim silence before speech',
      vadCompactEnabledLabel: 'Compress pauses within speech',
    },
  },
  ...commonSectionText,
  softwareUpdate: softwareUpdateSectionText,
  providerSettings: providerSectionText,
  advanced: behaviorSectionText,
} as const;

export const SETTINGS_PAGE_TEXT = createI18nTextProxy(
  'settings',
  'page',
  SETTINGS_PAGE_TEXT_FALLBACK
);
