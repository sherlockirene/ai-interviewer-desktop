// 中文：验证独立出题任务可接收两种视角的事实与上下文预算。
import { expect, it } from 'vitest';
import { createAiContextBudgetTools } from '../../context/aiContextBudget';
import { createNextQuestionSuggestionTaskSpec } from '../interviewerReviewTaskSpecs';

const input = {
  sessionId: 's1', cardId: 'q1', questionText: '如何治理积压？',
  referenceAnswer: { summary: '定位消费瓶颈', keyPoints: ['监控延迟'], explanation: '先检查消费者处理耗时' },
  candidateAnswerText: '检查消费者延迟', nextQuestionIntent: 'follow_up' as const,
  interviewContext: '岗位：后端工程师',
  questionContext: { historySummary: '之前讨论过缓存', evaluationSummary: '回答缺少重试边界', knowledgeContext: 'Kafka 消费者配置', askedQuestions: ['如何设计缓存？'], difficulty: 'standard' as const },
};

it('将方向、难度和去重重试转换为模型可直接执行的本次任务', () => {
  const request = createNextQuestionSuggestionTaskSpec().composeRequest({ ...input, questionContext: { ...input.questionContext, avoidRepeatedQuestion: true } });
  expect(request.question).toContain('【本次任务：追问】');
  expect(request.question).toContain('【本次难度：标准】');
  expect(request.question).toContain('上一次生成的问题与已问问题重复');
  expect(request.question).not.toContain('nextQuestionIntent');
  expect(request.question).not.toContain('avoidRepeatedQuestion');
});

it('预算紧张时仍保留用户选定的难度', () => {
  const spec = createNextQuestionSuggestionTaskSpec();
  const selected = spec.contextPolicy!.selectInput({ ...input, questionContext: { difficulty: 'challenge', knowledgeContext: '大量知识'.repeat(100) } }, { inputBudgetTokens: 80, tools: createAiContextBudgetTools({ estimateTokens: text => text.length }) });
  expect(spec.composeRequest(selected).question).toContain('【本次难度：挑战】');
});

it('三档用户难度明确映射到已有输出枚举', () => {
  const spec = createNextQuestionSuggestionTaskSpec();
  for (const [difficulty, expected] of [['easy', 'basic'], ['standard', 'intermediate'], ['challenge', 'advanced']] as const) {
    expect(spec.composeRequest({ ...input, questionContext: { difficulty } }).question).toContain(`difficulty 为 ${expected}`);
  }
});

it('独立出题请求携带评分或复盘摘要、历史、知识和难度', () => {
  const result = createNextQuestionSuggestionTaskSpec().composeRequest(input);
  expect(JSON.parse(result.question)).toMatchObject({ '近期面试记录': '之前讨论过缓存', '当前题复盘或评分（仅供参考）': '回答缺少重试边界', '知识资料（仅供参考）': 'Kafka 消费者配置', '已问过的其他题目': ['如何设计缓存？'] });
  expect(result.question).toContain('【本次难度：标准】');
});

it('输入预算不足时保留当前题和回答并裁掉可选上下文', () => {
  const spec = createNextQuestionSuggestionTaskSpec();
  const selected = spec.contextPolicy!.selectInput(input, { inputBudgetTokens: 80, tools: createAiContextBudgetTools({ estimateTokens: text => text.length }) });
  const result = JSON.parse(spec.composeRequest(selected).question);
  expect(result['当前题']).toBe(input.questionText);
  expect(result['候选人实际回答']).toBe(input.candidateAnswerText);
  expect(result['知识资料（仅供参考）']).toBeUndefined();
});

it('选择可选上下文时为方向指令保留输入预算', () => {
  const spec = createNextQuestionSuggestionTaskSpec();
  const largeInput = { ...input, questionContext: { knowledgeContext: '知'.repeat(90) } };
  const base = spec.composeRequest({ ...largeInput, questionContext: undefined }).question.length;
  const budget = base + 130;
  const selected = spec.contextPolicy!.selectInput(largeInput, { inputBudgetTokens: budget, tools: createAiContextBudgetTools({ estimateTokens: text => text.length }) });
  expect(spec.composeRequest(selected).question.length).toBeLessThanOrEqual(budget);
});
