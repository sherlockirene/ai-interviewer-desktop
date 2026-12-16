// 卡片持久语音与既有播放服务的组合根，不复制 Provider 或扣费流程。
import { CardQuestionSpeechService } from 'renderer/application/domain/speech/CardQuestionSpeechService';
import { SpeechPlaybackService } from 'renderer/application/domain/speech/SpeechPlaybackService';
import { createByteAudioPlayback } from 'renderer/facade/preload/byteAudioPlayback';
import { createCardQuestionSpeechStorage } from 'renderer/facade/preload/cardQuestionSpeechStorage';
import { PreloadTtsFacade } from 'renderer/facade/preload/ttsFacade';
import type { CardQuestionSpeechAsset } from 'shared/tts/cardQuestionSpeech';
import { resolveSelectedTtsSpeechRoute } from './selectedTtsCapabilityRoute';

let identity: unknown;
let shared: CardQuestionSpeechService | undefined;
/** 每个桥接安装拥有独立资产协调器；生产窗口跨页面复用同一个调度器。 */
export const getCardQuestionSpeechService = (): CardQuestionSpeechService => {
  const api = window.App?.reviewPlan;
  if (shared && identity === api) return shared;
  identity = api;
  const ttsApi = window.App?.tts;
  const tts = new PreloadTtsFacade(() => ttsApi);
  shared = new CardQuestionSpeechService({
    storage: createCardQuestionSpeechStorage(api),
    getCard: id => api?.getPracticeCard(id) ?? Promise.resolve(null),
    tts,
    resolveRoute: () => resolveSelectedTtsSpeechRoute(tts),
    now: () => Date.now(),
    createId: () => `card-speech:${crypto.randomUUID()}`,
  });
  return shared;
};
/** 播放用路由来自已准备资产，无需再次验证旧的账户/凭据。 */
export const createReviewQuestionSpeechRuntime = (
  getCardId: () => string | null,
  /** 模拟面试按当前音色选择语音；复习仍默认使用保存的原语音。 */
  options?: { useCurrentVoice?: boolean }
) => {
  const assets = getCardQuestionSpeechService();
  let prepared: CardQuestionSpeechAsset | null = null;
  return {
    service: new SpeechPlaybackService({
      tts: {
        synthesize: async request => {
          if (!prepared || prepared.id !== request.route.selectionKey)
            throw new Error('card_speech_asset_changed');
          return prepared.audio;
        },
        cancel: () => undefined,
        getLocalStatus: async () => ({ ready: true }),
      },
      player: createByteAudioPlayback(),
    }),
    resolveRoute: async () => {
      const cardId = getCardId();
      if (!cardId) throw new Error('card_speech_card_unavailable');
      const asset = options?.useCurrentVoice
        ? await assets.ensureCurrentVoice(cardId)
        : await assets.ensure(cardId);
      if (cardId !== getCardId()) throw new Error('card_speech_card_changed');
      prepared = asset;
      return {
        status: 'available' as const,
        route: {
          domain: 'tts' as const,
          ...asset.voice,
          source: asset.voice.source ?? 'local',
          baseUrl: '',
          selectionKey: asset.id,
          fallbackReason: null,
        },
      };
    },
    prefetch: (ids: readonly string[]) => assets.prefetch(ids),
    regenerate: async (id: string) => {
      await assets.ensure(id, true);
    },
    cancelRegenerate: (id: string) => assets.cancel(id),
    stopPrefetch: () => assets.stopPrefetch(),
  };
};
export type ReviewQuestionSpeechRuntime = ReturnType<
  typeof createReviewQuestionSpeechRuntime
>;
