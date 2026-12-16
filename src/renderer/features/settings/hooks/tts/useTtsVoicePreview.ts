// 设置音色试听的组合边界；合成与播放由共用朗读流程拥有。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getNotificationRuntime } from 'renderer/application/runtime/bootstrap/notificationRuntime';
import { createQuestionSpeechRuntime } from 'renderer/application/runtime/factories/createQuestionSpeechRuntime';
import { PreloadTtsFacade } from 'renderer/facade/preload/ttsFacade';
import { createVoicePreviewFacade } from 'renderer/facade/preload/voicePreviewFacade';
import { useQuestionSpeech } from 'renderer/features/speech/hooks/useQuestionSpeech';
import type { SpeechIntent, TtsCapabilityRoute } from 'shared/tts/types';
import type {
  TtsSettingsCard,
  TtsVoicePreviewState,
} from '../../model/ttsSettingsModel';
import { SETTINGS_PAGE_TEXT } from '../../ui/SettingsPage/text/settingsPageText';

const SAMPLE: Record<'zh' | 'en', SpeechIntent> = {
  zh: { text: '你好，这是语音试听。请介绍一下你自己。', language: 'zh' },
  en: {
    text: 'Hello. This is a voice preview. Please introduce yourself.',
    language: 'en',
  },
};

/** 显式点击捕获候选路由；音色变化/离页/录音沿用共用流程停止旧播放。 */
export const useTtsVoicePreview = (input: {
  cards: readonly TtsSettingsCard[];
  resolveRoute: (key: string) => TtsCapabilityRoute | null;
}): TtsVoicePreviewState => {
  const [request, setRequest] = useState<{
    /** 中文：拥有本次试听的设置卡片。 */
    key: string;
    /** 中文：点击时冻结的候选音色。 */
    voiceId: string;
    /** 中文：点击时冻结的型号，切换型号终止旧试听。 */
    model: string;
    /** 中文：Local 合成样本文字；云端仅使用公开样音。 */
    intent: SpeechIntent;
  } | null>(null);
  const route = useRef<TtsCapabilityRoute | null>(null);
  const sample = useRef<string | undefined>(undefined);
  const createRuntime = useCallback(
    () => ({
      ...createQuestionSpeechRuntime({
        tts: createVoicePreviewFacade({
          local: new PreloadTtsFacade(),
          resolveSampleUrl: () => sample.current,
        }),
      }),
      resolveRoute: async () =>
        route.current
          ? { status: 'available' as const, route: route.current }
          : {
              status: 'unavailable' as const,
              error: { code: 'provider_not_configured' as const },
            },
    }),
    []
  );
  const card = input.cards.find(item => item.key === request?.key);
  const valid = Boolean(
    card?.canSelect &&
      (card.source === 'local' ||
        card.voices.some(
          voice => voice.id === card.voiceId && voice.previewUrl
        )) &&
      card.model === request?.model &&
      card.voiceId === request?.voiceId
  );
  const target = useMemo(
    () =>
      request && valid
        ? {
            scopeKey: 'settings-voice-preview',
            questionKey: request.key,
            intent: request.intent,
          }
        : null,
    [request, valid]
  );
  const speech = useQuestionSpeech({ target, blocked: false, createRuntime });
  useEffect(() => {
    if (speech.status !== 'error') return;
    const center = getNotificationRuntime().center;
    const text = SETTINGS_PAGE_TEXT.providerSettings.available.tts;
    const notification = center.notify({
      code: 'tts_preview_failed',
      reason: speech.errorPhase ?? 'synthesis',
      level: 'warning',
      dedupeKey: 'settings-voice-preview',
      message:
        speech.errorPhase === 'playback'
          ? text.previewPlaybackError
          : text.previewError,
    });
    center.dismiss(notification.id);
  }, [speech.status, speech.errorPhase]);
  // 只有显式点击产生的新 request 才触发试听，改变音色不会自动合成。
  useEffect(() => {
    if (request) void speech.onPlay();
  }, [request, speech.onPlay]);
  return {
    key: valid ? (request?.key ?? null) : null,
    status: speech.status,
    errorPhase: speech.errorPhase,
    onStop: speech.onStop,
    onPreview: key => {
      const candidate = input.resolveRoute(key);
      const item = input.cards.find(value => value.key === key);
      if (!item?.canSelect || !candidate) return;
      const voice = item.voices.find(value => value.id === candidate.voiceId);
      if (candidate.source !== 'local' && !voice?.previewUrl) return;
      sample.current = voice?.previewUrl;
      route.current = candidate;
      setRequest({
        key,
        voiceId: candidate.voiceId,
        model: candidate.model,
        intent:
          SAMPLE[
            item.voices.find(voice => voice.id === candidate.voiceId)
              ?.previewLanguage ?? 'zh'
          ],
      });
    },
  };
};
