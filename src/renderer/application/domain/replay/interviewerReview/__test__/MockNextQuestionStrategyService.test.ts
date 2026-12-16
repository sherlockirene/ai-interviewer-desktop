// 验证模拟面试使用已有复盘和共用方向决策。
import { expect, it, vi } from 'vitest';
import { MockNextQuestionStrategyService } from '../MockNextQuestionStrategyService';
import { readInterviewContextSummaries } from '../CandidateAssessmentUseCase';

it('从原会话的简历与岗位重建上下文，切换其他会话也不串用', () => {
  const context = readInterviewContextSummaries({ interviewContext: { resume: { rawText: '候选人熟悉 Redis' }, jobDescription: { rawText: '岗位要求高并发' } } });
  expect(context.interviewContext).toContain('候选人熟悉 Redis');
  expect(context.interviewContext).toContain('岗位要求高并发');
});

it('复盘后按共用方向调用独立出题任务', async () => {
  const reviewCard = vi.fn().mockResolvedValue({ intent: '缓存', expectedCapabilities: [], reviewFocus: '', candidateAssessment: { correctness: 'partial', strengths: [], weaknesses: [], gapAnalysis: '未说明失败保障', improvementAdvice: [] } });
  const delivery = { outcome: { status: 'complete' } };
  const suggestQuestion = vi.fn().mockResolvedValue(delivery);
  const service = new MockNextQuestionStrategyService({ reviewCard, suggestQuestion });
  const result = await service.prepare({ sessionId: 's1', card: { cardId: 'q1', interviewId: 's1', questionText: '如何处理缓存失败', createdAt: 1, metadata: { candidateAnswerText: '我会重试' } }, difficulty: 'standard' });
  expect(reviewCard).toHaveBeenCalledBefore(suggestQuestion);
  expect(suggestQuestion).toHaveBeenCalledWith(expect.objectContaining({ nextQuestionIntent: 'follow_up', candidateAnswerText: '我会重试', questionContext: expect.objectContaining({ difficulty: 'standard', evaluationSummary: expect.stringContaining('未说明失败保障') }) }));
  expect(result).toMatchObject({ direction: 'follow_up', delivery });
});

it('复盘证据不足时保留回答并不出题', async () => {
  const suggestQuestion = vi.fn();
  const service = new MockNextQuestionStrategyService({ reviewCard: vi.fn().mockResolvedValue({ intent: '', expectedCapabilities: [], reviewFocus: '' }), suggestQuestion });
  await expect(service.prepare({ sessionId: 's1', card: { cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1, metadata: { candidateAnswerText: '回答' } }, difficulty: 'standard' })).rejects.toThrow('question_direction_uncertain');
  expect(suggestQuestion).not.toHaveBeenCalled();
});

it('重试重复题目时向独立出题任务明确传递去重原因', async () => {
  const suggestQuestion = vi.fn().mockResolvedValue({ outcome: { status: 'complete' } });
  const service = new MockNextQuestionStrategyService({ reviewCard: vi.fn().mockResolvedValue({ intent: '缓存', expectedCapabilities: [], reviewFocus: '', candidateAssessment: { correctness: 'partial', strengths: [], weaknesses: [], gapAnalysis: '未说明失败保障', improvementAdvice: [] } }), suggestQuestion });
  await service.prepare({ sessionId: 's1', card: { cardId: 'q1', interviewId: 's1', questionText: '旧问题', createdAt: 1, metadata: { candidateAnswerText: '回答' } }, difficulty: 'standard', askedQuestions: ['旧问题'], avoidRepeatedQuestion: true });
  expect(suggestQuestion).toHaveBeenCalledWith(expect.objectContaining({ questionContext: expect.objectContaining({ avoidRepeatedQuestion: true }) }));
});

it('复盘完成时来源回答已变化则不发起下一题', async () => {
  const suggestQuestion = vi.fn();
  const service = new MockNextQuestionStrategyService({ reviewCard: vi.fn().mockResolvedValue({ intent: '缓存', expectedCapabilities: [], reviewFocus: '', candidateAssessment: { correctness: 'partial', strengths: [], weaknesses: [], gapAnalysis: '缺少保障', improvementAdvice: [] } }), suggestQuestion, isCurrent: vi.fn().mockResolvedValue(false) });
  await expect(service.prepare({ sessionId: 's1', card: { cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1, metadata: { candidateAnswerText: '旧回答' } }, difficulty: 'standard' })).rejects.toThrow('mock_answer_changed');
  expect(suggestQuestion).not.toHaveBeenCalled();
});

it('复盘完成时已经停止则不再请求下一题', async () => {
  const suggestQuestion = vi.fn();
  const service = new MockNextQuestionStrategyService({ reviewCard: vi.fn().mockResolvedValue({}), suggestQuestion });
  await expect(service.prepare({ sessionId: 's1', card: { cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1, metadata: { candidateAnswerText: '回答' } }, difficulty: 'standard', isCancelled: () => true })).rejects.toThrow('mock_cancelled');
  expect(suggestQuestion).not.toHaveBeenCalled();
});
