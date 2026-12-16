// @vitest-environment jsdom
// 模拟面试播放使用题卡持久资产和当前音色。
import { expect, it, vi } from 'vitest';
import { createReviewQuestionSpeechRuntime } from '../createReviewQuestionSpeechRuntime';

const assets = vi.hoisted(() => ({
  ensure: vi.fn(),
  ensureCurrentVoice: vi.fn(),
  prefetch: vi.fn(),
  stopPrefetch: vi.fn(),
}));
vi.mock('renderer/application/domain/speech/CardQuestionSpeechService', () => ({
  CardQuestionSpeechService: class { constructor() { return assets; } },
}));

it('模拟面试播放按当前音色读取题卡资产', async () => {
  assets.ensureCurrentVoice.mockResolvedValue({ id: 'a', voice: { providerId: 'p', serviceId: 's', model: 'm', voiceId: 'v' }, audio: { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' } });
  const runtime = createReviewQuestionSpeechRuntime(() => 'card', { useCurrentVoice: true });
  const result = await runtime.resolveRoute();
  expect(assets.ensureCurrentVoice).toHaveBeenCalledWith('card');
  expect(result.route.selectionKey).toBe('a');
});
