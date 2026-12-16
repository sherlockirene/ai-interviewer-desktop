// 验证严格模式下模拟面试与真实朗读 Hook 的首次播放时序。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { MockInterviewSession } from '../MockInterviewSession';

const audio = vi.hoisted(() => ({ play: vi.fn(), resolve: vi.fn(), createPersistent: vi.fn(), regenerate: vi.fn(), notify: vi.fn() }));
vi.mock('renderer/application/domain/reviewPlan/reviewSpeechNotifications', () => ({ reportReviewSpeechIssue: audio.notify }));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({ getNotificationRuntime: () => ({ center: {} }) }));
vi.mock('renderer/application/runtime/factories/createReviewQuestionSpeechRuntime', () => ({
  createReviewQuestionSpeechRuntime: audio.createPersistent,
}));
vi.mock('renderer/application/runtime/factories/createQuestionSpeechRuntime', () => ({
  createQuestionSpeechRuntime: () => ({
    service: { subscribe: () => () => {}, setTarget: vi.fn(), stop: vi.fn(), dispose: vi.fn(), play: audio.play },
    resolveRoute: audio.resolve,
  }),
}));
vi.mock('renderer/application/runtime/bootstrap/reviewPlanRuntime', () => ({ getReviewPlanRuntime: () => ({ createPracticeSpeechService: () => ({}) }) }));
vi.mock('renderer/features/reviewPlan/hooks/usePracticeSpeechSession', () => ({ usePracticeSpeechSession: () => ({ speech: { availability: 'unavailable', captureStatus: 'stopped', devices: [] }, isStopping: false, toggleCapture: vi.fn(), stopForReveal: vi.fn(), selectDevice: vi.fn(), detect: vi.fn(), submitBuffered: vi.fn() }) }));
vi.mock('renderer/features/reviewPlan/ui/practice/PracticeSpeechControls', () => ({ PracticeSpeechControls: () => null }));
vi.mock('renderer/features/interview/ui/replayReview/CandidateAnswerEditor', () => ({ CandidateAnswerEditor: () => null }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('严格模式首次进入时实际发起题目朗读', async () => {
  useSettingsStore.setState({ ttsAutoReadEnabled: true, practiceAutoAnswerEnabled: false });
  audio.resolve.mockResolvedValue({ status: 'available', route: { providerId: 'test' } });
  audio.play.mockResolvedValue(undefined);
  audio.createPersistent.mockReturnValue({ service: { subscribe: () => () => {}, setTarget: vi.fn(), stop: vi.fn(), dispose: vi.fn(), play: audio.play }, resolveRoute: audio.resolve, regenerate: vi.fn() });
  render(<StrictMode><MockInterviewSession card={{ cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1 }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} /></StrictMode>);
  await waitFor(() => expect(audio.play).toHaveBeenCalledOnce());
  expect(audio.createPersistent).toHaveBeenCalledWith(expect.any(Function), { useCurrentVoice: true });
});
it('手动重建失败时保留旧音频并提示，不触发播放新题', async () => {
  useSettingsStore.setState({ ttsAutoReadEnabled: false, practiceAutoAnswerEnabled: false });
  audio.regenerate.mockRejectedValueOnce(new Error('offline'));
  audio.createPersistent.mockReturnValue({ service: { subscribe: () => () => {}, setTarget: vi.fn(), stop: vi.fn(), dispose: vi.fn(), play: audio.play }, resolveRoute: audio.resolve, regenerate: audio.regenerate });
  render(<MockInterviewSession card={{ cardId: 'q2', interviewId: 's1', questionText: '问题', createdAt: 1 }} onSave={vi.fn()} onSubmit={vi.fn()} onEnd={vi.fn()} generating={false} />);
  fireEvent.click(screen.getByRole('button', { name: '更多朗读选项' }));
  fireEvent.click(screen.getByRole('button', { name: '重新生成题目语音' }));
  await waitFor(() => expect(audio.notify).toHaveBeenCalledWith(expect.anything(), 'tts_regeneration_failed'));
  expect(audio.regenerate).toHaveBeenCalledWith('q2');
  expect(audio.play).not.toHaveBeenCalled();
});
