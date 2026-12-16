/** 中文：将现有音色目录和媒体状态投影到 TTS 专属模块。 */
import type {
  TtsSettingsCard,
  TtsVoicePreviewState,
} from 'renderer/features/settings/model/ttsSettingsModel';
import { SETTINGS_PAGE_TEXT } from '../../../../text/settingsPageText';
import type { CardVoice } from './capability/capabilityCardTypes';

export function buildTtsCardVoice(
  card: TtsSettingsCard,
  preview?: TtsVoicePreviewState
): CardVoice {
  const text = SETTINGS_PAGE_TEXT.providerSettings.available;
  const localVoiceNames: Readonly<Record<string, string>> =
    text.tts.localVoices;
  const current = preview?.key === card.key;
  const active =
    current &&
    (preview.status === 'playing' || preview.status === 'synthesizing');
  const hasSample =
    card.source === 'local' ||
    card.voices.some(voice => voice.id === card.voiceId && voice.previewUrl);
  return {
    field: {
      kind: 'choice',
      id: 'voice',
      label: text.tts.voice,
      value: card.voiceId,
      options: card.voices.map(voice => ({
        value: voice.id,
        label:
          card.source === 'local'
            ? (localVoiceNames[voice.id] ?? voice.label)
            : voice.label,
      })),
    },
    preview:
      hasSample && preview
        ? {
            id: active ? 'preview-stop' : 'preview',
            label: active
              ? text.tts.previewStop
              : card.source === 'local'
                ? text.tts.preview
                : text.tts.officialPreview,
            icon: active ? 'stop' : 'play',
            variant: 'secondary',
            disabled: !active && !card.canSelect,
          }
        : undefined,
    statusLabel: active
      ? preview.status === 'synthesizing'
        ? text.tts.previewBusy
        : text.tts.previewPlaying
      : undefined,
  };
}
