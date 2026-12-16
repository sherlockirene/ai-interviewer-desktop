// 三来源共用同一 Renderer 合成/播放组合，场景只提供题干。
import { SpeechPlaybackService } from 'renderer/application/domain/speech/SpeechPlaybackService';
import type { TtsFacade } from 'renderer/facade/domain/TtsFacade';
import { createByteAudioPlayback } from 'renderer/facade/preload/byteAudioPlayback';
import { PreloadTtsFacade } from 'renderer/facade/preload/ttsFacade';
import { resolveSelectedTtsSpeechRoute } from './selectedTtsCapabilityRoute';

/** 每个场景拥有一个实例；云端路由不依赖本地资源探测成功。 */
export const createQuestionSpeechRuntime = (
  /** 中文：设置试听可注入公开样音 IO，继续复用相同播放与取消服务。 */
  options?: { tts?: TtsFacade }
) => {
  const tts = options?.tts ?? new PreloadTtsFacade();
  return {
    service: new SpeechPlaybackService({
      tts,
      player: createByteAudioPlayback(),
    }),
    resolveRoute: () => resolveSelectedTtsSpeechRoute(tts),
  };
};
export type QuestionSpeechRuntime = ReturnType<
  typeof createQuestionSpeechRuntime
>;
