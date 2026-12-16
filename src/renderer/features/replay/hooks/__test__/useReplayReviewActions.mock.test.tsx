// 模拟会话作为面试者也必须能够触发首题生成。
// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useReplayReviewActions } from '../useReplayReviewActions';
import type { InterviewReplayService } from 'renderer/application/domain/replay/core/facade/InterviewReplayService';

const notifications = vi.hoisted(() => ({ notify: vi.fn() }));
vi.mock('renderer/application/runtime/bootstrap/notificationRuntime', () => ({ getNotificationRuntime: () => ({ center: notifications }) }));

it('模型重复出题时通过消息中心说明原因', async () => {
  const service = { getViewState: () => ({ selectedSessionId: 'mock-1', selectedSession: { metadata: { kind: 'mock' } } }), submitMockAnswer: vi.fn().mockRejectedValue(new Error('mock_question_repeated')) } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  await expect(result.current.onSubmitMockAnswer('q1', '回答')).rejects.toThrow('mock_question_repeated');
  expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ code: 'mock_question_repeated', messageTranslation: { key: 'mockInterview.repeatedQuestion' } }));
  expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ action: expect.objectContaining({ id: 'open_session', sessionId: 'mock-1' }) }));
});

it('转写结束前切换会话，回答仍交给原模拟会话的后台任务', async () => {
  const submitMockAnswer = vi.fn().mockResolvedValue({ cardId: 'q2' });
  const service = { getViewState: () => ({ selectedSessionId: 'other', selectedSession: { metadata: {} }, sessions: [{ id: 'mock-1', metadata: { kind: 'mock' } }] }), submitMockAnswer } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  await result.current.onSubmitMockAnswer('q1', '回答', 'mock-1');
  expect(submitMockAnswer).toHaveBeenCalledWith('mock-1', 'q1', '回答');
});

it('面试者模式下为模拟会话请求首题', () => {
  const generateInterviewerFirstQuestion = vi.fn().mockResolvedValue(null);
  const service = { getViewState: () => ({ selectedSessionId: 'mock-1', selectedSession: { id: 'mock-1', metadata: { kind: 'mock' } } }), generateInterviewerFirstQuestion } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  act(() => result.current.onGenerateFirstQuestion(''));
  expect(generateInterviewerFirstQuestion).toHaveBeenCalledWith('mock-1', '');
});

it('提交模拟回答先保存成功再生成下一题', async () => {
  let save!: () => void;
  const updateCandidateAnswer = vi.fn((_sessionId: string, _cardId: string, _answer: string) => new Promise<void>(resolve => { save = resolve; }));
  const generateMockNextQuestion = vi.fn().mockResolvedValue({ cardId: 'q2' });
  const service = { getViewState: () => ({ selectedSessionId: 'mock-1', selectedSession: { metadata: { kind: 'mock' } } }), updateCandidateAnswer, generateMockNextQuestion, submitMockAnswer: async (sessionId: string, cardId: string, answer: string) => { await updateCandidateAnswer(sessionId, cardId, answer); return generateMockNextQuestion(sessionId, cardId); } } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  const submit = (result.current as unknown as { onSubmitMockAnswer?: (cardId: string, text: string) => Promise<void> }).onSubmitMockAnswer;
  expect(submit).toBeTypeOf('function');
  if (!submit) return;
  let pending!: Promise<void>;
  act(() => { pending = submit('q1', '回答'); });
  expect(updateCandidateAnswer).toHaveBeenCalledWith('mock-1', 'q1', '回答');
  expect(generateMockNextQuestion).not.toHaveBeenCalled();
  await act(async () => { save(); await pending; });
  expect(generateMockNextQuestion).toHaveBeenCalledWith('mock-1', 'q1');
});

it('停止模拟出题将真实会话与题卡交给取消入口', () => {
  const cancelMockNextQuestion = vi.fn();
  const service = { cancelMockNextQuestion } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  expect(result.current.onCancelMockAnswer).toBeTypeOf('function');
  result.current.onCancelMockAnswer?.('mock-1', 'q1');
  expect(cancelMockNextQuestion).toHaveBeenCalledWith('mock-1', 'q1');
});

it('保存回答期间切换会话仍为原会话继续生成', async () => {
  let finish!: () => void;
  let selected = 'mock-1';
  const updateCandidateAnswer = vi.fn((_sessionId: string, _cardId: string, _answer: string) => new Promise<void>(resolve => { finish = resolve; }));
  const generateMockNextQuestion = vi.fn().mockResolvedValue({ cardId: 'q2' });
  const service = { getViewState: () => ({ selectedSessionId: selected, selectedSession: { metadata: { kind: 'mock' } } }), updateCandidateAnswer, generateMockNextQuestion, submitMockAnswer: async (sessionId: string, cardId: string, answer: string) => { await updateCandidateAnswer(sessionId, cardId, answer); return generateMockNextQuestion(sessionId, cardId); } } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  let pending!: Promise<void>;
  act(() => { pending = result.current.onSubmitMockAnswer('q1', '回答', 'mock-1'); });
  selected = 'mock-2';
  await act(async () => { finish(); await pending; });
  expect(generateMockNextQuestion).toHaveBeenCalledWith('mock-1', 'q1');
});

it('保存回答失败时不发起下一题', async () => {
  const generateMockNextQuestion = vi.fn();
  const service = { getViewState: () => ({ selectedSessionId: 'mock-1', selectedSession: { metadata: { kind: 'mock' } } }), submitMockAnswer: vi.fn().mockRejectedValue(new Error('保存失败')), generateMockNextQuestion } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  await expect(result.current.onSubmitMockAnswer('q1', '回答')).rejects.toThrow('保存失败');
  expect(generateMockNextQuestion).not.toHaveBeenCalled();
});

it('停止转写期间切换会话后不将旧回答提交给新会话', async () => {
  const updateCandidateAnswer = vi.fn();
  const generateMockNextQuestion = vi.fn();
  const service = { getViewState: () => ({ selectedSessionId: 'mock-2', selectedSession: { metadata: { kind: 'mock' } }, sessions: [] }), updateCandidateAnswer, generateMockNextQuestion, submitMockAnswer: async (sessionId: string, cardId: string, answer: string) => { await updateCandidateAnswer(sessionId, cardId, answer); return generateMockNextQuestion(sessionId, cardId); } } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  await result.current.onSubmitMockAnswer('q1', '回答', 'mock-1');
  expect(updateCandidateAnswer).not.toHaveBeenCalled();
  expect(generateMockNextQuestion).not.toHaveBeenCalled();
});


it('下一题没有成功生成时明确反馈，已保存回答不丢失', async () => {
  const updateCandidateAnswer = vi.fn().mockResolvedValue(undefined);
  const service = { getViewState: () => ({ selectedSessionId: 'mock-1', selectedSession: { metadata: { kind: 'mock' } } }), updateCandidateAnswer, submitMockAnswer: vi.fn(async (sessionId: string, cardId: string, answer: string) => { await updateCandidateAnswer(sessionId, cardId, answer); return null; }) } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  await expect(result.current.onSubmitMockAnswer('q1', '回答')).rejects.toThrow('mock_question_not_created');
  expect(updateCandidateAnswer).toHaveBeenCalledWith('mock-1', 'q1', '回答');
});

it('模拟面试提交空回答时不保存或请求下一题', async () => {
  const updateCandidateAnswer = vi.fn();
  const generateMockNextQuestion = vi.fn();
  const service = { getViewState: () => ({ selectedSessionId: 'mock-1', selectedSession: { metadata: { kind: 'mock' } } }), updateCandidateAnswer, generateMockNextQuestion, submitMockAnswer: async (sessionId: string, cardId: string, answer: string) => { await updateCandidateAnswer(sessionId, cardId, answer); return generateMockNextQuestion(sessionId, cardId); } } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  await expect(result.current.onSubmitMockAnswer('q1', '  ')).rejects.toThrow('candidate_answer_required');
  expect(updateCandidateAnswer).not.toHaveBeenCalled();
  expect(generateMockNextQuestion).not.toHaveBeenCalled();
});

it('单题复盘失败由工作流展示后，页面动作收口异步错误', () => {
  const catchError = vi.fn();
  const service = { getViewState: () => ({ selectedSessionId: 's1' }), generateCardReview: vi.fn().mockReturnValue({ catch: catchError }) } as unknown as InterviewReplayService;
  const { result } = renderHook(() => useReplayReviewActions({ runtimeService: service, interviewMode: 'interviewee', blockSessionReviewForRealtimeStt: () => false, onOverlayAction: vi.fn() }));
  act(() => result.current.onGenerateCardReview('q1'));
  expect(catchError).toHaveBeenCalledOnce();
});
