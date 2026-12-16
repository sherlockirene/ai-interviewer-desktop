// 模拟面试任务必须以用户资料和本轮回答决定提问，不让知识库劫持话题。
import { expect, it, vi } from 'vitest';
import * as specs from '../interviewerReviewTaskSpecs';

it('将难度与本轮回答传给独立的模拟出题任务', () => {
  const create = (specs as Record<string, unknown>).createMockInterviewQuestionTaskSpec as undefined | (() => { taskType: string; composeRequest: (input: Record<string, unknown>) => { question: string; systemPrompt?: string } });
  expect(create).toBeTypeOf('function');
  if (!create) return;
  const task = create();
  const request = task.composeRequest({ sessionId: 's1', difficulty: 'challenge', interviewContext: '后端岗位', previousQuestion: '如何保障一致性？', candidateAnswer: '重试与对账' });
  expect(task.taskType).toBe('mock-interview-question');
  expect(request.question).toContain('后端岗位');
  expect(request.question).toContain('重试与对账');
  expect(request.question).toContain('challenge');
  expect(request.systemPrompt).toContain('知识');
});

it('上下文预算必须计入用户本轮回答', () => {
  const create = (specs as Record<string, unknown>).createMockInterviewQuestionTaskSpec as () => { contextPolicy: { selectInput: (input: unknown, context: unknown) => unknown } };
  const assertWithinBudget = vi.fn(() => 10);
  create().contextPolicy.selectInput({ sessionId: 's1', difficulty: 'standard', candidateAnswer: '本轮作答' }, { inputBudgetTokens: 100, tools: { assertWithinBudget, selectWithinBudget: () => [] } });
  expect(assertWithinBudget).toHaveBeenCalledWith(expect.stringContaining('本轮作答'), 100);
});
