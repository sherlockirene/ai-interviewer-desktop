// @vitest-environment jsdom
// 模拟会话结束后接入正式音频证据恢复流程。
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMockQuestionEvidence } from '../useMockQuestionEvidence';
const notify = vi.hoisted(() => vi.fn());
vi.mock('renderer/application/domain/reviewPlan/reviewSpeechNotifications', () => ({ reportReviewSpeechIssue: notify }));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({ getNotificationRuntime: () => ({ center: {} }) }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('结束后的模拟题把语音迁入问题证据并刷新卡片', async () => {
  const asset = { id: 'a', cardId: 'c', questionText: 'q', createdAt: 1, voice: { providerId: 'p', serviceId: 's', model: 'm', voiceId: 'v' }, audio: { bytes: new ArrayBuffer(48), mimeType: 'audio/wav' } };
  Object.assign(window, { App: { reviewPlan: { getCardQuestionSpeechHistory: vi.fn(async () => [asset]) }, audioRecording: { saveGeneratedPlaybackAudio: vi.fn(async () => ({ path: '/recordings/a.wav' })) } } });
  const bindAudioSegment = vi.fn(async () => ({ kind: 'bound', cardId: 'c', slot: 'questionSource', semanticRole: 'question_source' }));
  const service = { bindAudioSegment, getViewState: () => ({ selectedSessionId: 's' }) };
  const reload = vi.fn(async () => undefined);
  renderHook(() => useMockQuestionEvidence({ session: { id: 's', title: '模拟', startedAt: 1, endedAt: 2, description: '', interviewer: '', tags: [], metadata: { kind: 'mock' } }, card: { cardId: 'c', interviewId: 's', metadata: {} }, activeCardId: 'c', service: service as never, reload }));
  await waitFor(() => expect(bindAudioSegment).toHaveBeenCalledOnce());
  expect(reload).toHaveBeenCalledWith('s', 'c');
});
it('恢复音频证据失败时通过消息中心提示', async () => {
  Object.assign(window, { App: { reviewPlan: { getCardQuestionSpeechHistory: vi.fn(async () => { throw new Error('offline'); }) }, audioRecording: { saveGeneratedPlaybackAudio: vi.fn() } } });
  const service = { bindAudioSegment: vi.fn(), getViewState: () => ({ selectedSessionId: 's' }) };
  renderHook(() => useMockQuestionEvidence({ session: { id: 's', title: '模拟', startedAt: 1, endedAt: 2, description: '', interviewer: '', tags: [], metadata: { kind: 'mock' } }, card: { cardId: 'c', interviewId: 's', metadata: {} }, activeCardId: 'c', service: service as never, reload: vi.fn() }));
  await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.anything(), 'tts_evidence_restore_failed'));
});
