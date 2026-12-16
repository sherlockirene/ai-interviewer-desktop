// 场景集成测试仅替换合成/媒体 IO，保留正式共享播放服务及 Hook。
import { vi } from 'vitest';
import { SpeechPlaybackService } from 'renderer/application/domain/speech/SpeechPlaybackService';
import type { AudioPlaybackEvent } from 'renderer/facade/domain/AudioPlaybackPort';
import type { TtsSynthesisRequest } from 'shared/tts/types';

export const speechFixture = {
  synthesize: vi.fn(async (_request: TtsSynthesisRequest) => ({
    bytes: new ArrayBuffer(44), mimeType: 'audio/wav' as const,
  })),
  cancel: vi.fn(),
  callbacks: [] as Array<(event: AudioPlaybackEvent) => void>,
  stop: vi.fn(),
};
let sequence = 0;
/** 与正式运行时形状一致；不接收 Attempt、队列推进或评分依赖。 */
export const createQuestionSpeechRuntime = () => ({
  service: new SpeechPlaybackService({
    tts: { ...speechFixture, getLocalStatus: async () => ({ ready: true }) },
    player: {
      play: async (_audio, onEvent) => { speechFixture.callbacks.push(onEvent); },
      stop: speechFixture.stop,
    },
    createRequestKey: () => `speech-test-${++sequence}`,
  }),
  resolveRoute: async () => ({
    status: 'available' as const,
    route: {
      domain: 'tts' as const, providerId: 'local-kokoro', source: 'local' as const,
      serviceId: 'kokoro-v1_1', model: 'kokoro-v1_1', voiceId: '3',
      selectionKey: 'local', fallbackReason: null, baseUrl: '',
    },
  }),
});
