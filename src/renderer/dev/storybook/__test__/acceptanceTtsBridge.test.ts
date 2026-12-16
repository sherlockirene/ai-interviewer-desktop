import { createAcceptanceTtsBridge } from '../acceptanceTtsBridge';
// 内存 TTS 仅返回固定静音 WAV；取消与清理不依赖原生/网络服务。
import { describe, expect, it } from 'vitest';
import { createAcceptanceReviewPlanBridge } from '../acceptanceReviewPlanBridge';
import type { TtsSynthesisRequest } from 'shared/tts/types';
const request: TtsSynthesisRequest = {
  requestKey: 'tts-test', intent: { text: '已确认题干' },
  route: { domain: 'tts', providerId: 'local-kokoro', source: 'local',
    serviceId: 'kokoro-v1_1', model: 'kokoro-v1_1', voiceId: '3',
    selectionKey: 'local', fallbackReason: null, baseUrl: '' },
};
describe('acceptance TTS bridge', () => {
  it('返回可播放的有界 WAV，并支持取消/离页立即释放在途任务', async () => {
    const api = createAcceptanceTtsBridge();
    const audio = await api.synthesize(request);
    expect(new TextDecoder().decode(audio.bytes.slice(0, 4))).toBe('RIFF');
    expect(new TextDecoder().decode(audio.bytes.slice(8, 12))).toBe('WAVE');
    expect(audio.bytes.byteLength).toBeLessThan(1024 * 1024);
    const pending = api.synthesize(request);
    expect(api.cancel(request.requestKey)).toBe(true);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    const closing = api.synthesize({ ...request, requestKey: 'dispose' });
    api.dispose();
    await expect(closing).rejects.toMatchObject({ name: 'AbortError' });
    expect(api.cancel('unknown')).toBe(false);
  });
  it('考试验收从已有计划数据恢复冻结考试队列', async () => {
    const bridge = createAcceptanceReviewPlanBridge('normal', true);
    expect(await bridge.getPracticeSession('acceptance-tts-exam')).toMatchObject({
      status: 'active', practiceMode: 'exam', currentIndex: 0,
      queueItems: expect.arrayContaining([expect.objectContaining({ practiceMode: 'exam' })]),
    });
  });
});

it('完整应用桥可读取并保存模拟面试题卡语音', async () => {
  const card = { cardId: 'mock-card', questionText: '模拟问题', metadata: {}, contentVersion: 1 };
  const bridge = createAcceptanceReviewPlanBridge('normal', false, 'zh-CN', id => id === card.cardId ? card : null);
  expect(await bridge.getPracticeCard(card.cardId)).toEqual(card);
  const asset = { id: 'mock-audio', cardId: card.cardId, questionText: card.questionText, createdAt: 1, voice: { providerId: 'p', serviceId: 's', model: 'm', voiceId: 'v' }, audio: { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' as const } };
  await bridge.saveCardQuestionSpeech({ asset });
  expect(await bridge.getCardQuestionSpeechHistory(card.cardId)).toEqual([asset]);
});

it('正式复习恢复冻结队列，卡片语音资产在当前 Story 的 IO 内存中持久复用', async () => {
  const bridge = createAcceptanceReviewPlanBridge('normal', 'scheduled');
  const session = await bridge.getPracticeSession('acceptance-tts-review');
  expect(session).toMatchObject({ practiceMode: 'scheduled', status: 'active' });
  expect(bridge.getCardQuestionSpeech).toBeTypeOf('function');
  expect(bridge.getCardQuestionSpeechHistory).toBeTypeOf('function');
  const cardId = session!.queueItems![0].cardId;
  const card = await bridge.getPracticeCard(cardId);
  const asset = { id: 'audio', cardId, questionText: card!.questionText, createdAt: 1,
    voice: { providerId: 'local-kokoro', serviceId: 'kokoro-v1_1', model: 'kokoro-v1_1', voiceId: '3' },
    audio: { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' as const } };
  await bridge.saveCardQuestionSpeech({ asset });
  expect(await bridge.getCardQuestionSpeech(cardId)).toEqual(asset);
  expect(await bridge.getCardQuestionSpeechHistory(cardId)).toEqual([asset]);
});
