// 已保存的模拟题语音应迁入实时面试共用的问题音频证据链。
import { expect, it, vi } from 'vitest';
import { restoreGeneratedQuestionEvidence } from '../restoreGeneratedQuestionEvidence';

it('只为尚未绑定的题目语音创建证据文件并绑定到对应题卡', async () => {
  const asset = { id: 'speech-1', cardId: 'card', questionText: '问题', createdAt: 10, voice: { providerId: 'p', serviceId: 's', model: 'm', voiceId: 'v' }, audio: { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' as const } };
  const load = vi.fn(async () => [asset]);
  const save = vi.fn(async () => ({ path: '/recordings/speech.wav' }));
  const bind = vi.fn(async () => ({ kind: 'bound' as const, cardId: 'card', slot: 'questionSource' as const, semanticRole: 'question_source' as const }));
  await restoreGeneratedQuestionEvidence({ sessionId: 'session', cardId: 'card', boundSegmentIds: [], load, save, bind });
  expect(bind).toHaveBeenCalledWith(expect.objectContaining({ sessionId: 'session', activeCardId: 'card', mode: 'interviewee', segment: expect.objectContaining({ segmentId: 'speech-1', storageRef: '/recordings/speech.wav', audioParty: 'remote', captureConfig: expect.objectContaining({ source: 'generated_tts' }) }) }));
  await restoreGeneratedQuestionEvidence({ sessionId: 'session', cardId: 'card', boundSegmentIds: ['speech-1'], load, save, bind });
  expect(save).toHaveBeenCalledTimes(1);
});
it('切换会话后迟到的资产读取不会绑定到其他会话', async () => {
  const bind = vi.fn();
  const save = vi.fn();
  await restoreGeneratedQuestionEvidence({ sessionId: 'old', cardId: 'card', boundSegmentIds: [], load: async () => [{ id: 'a', cardId: 'card', questionText: 'q', createdAt: 1, voice: { providerId: 'p', serviceId: 's', model: 'm', voiceId: 'v' }, audio: { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' } }], save, bind, isCurrent: () => false });
  expect(save).not.toHaveBeenCalled();
  expect(bind).not.toHaveBeenCalled();
});
