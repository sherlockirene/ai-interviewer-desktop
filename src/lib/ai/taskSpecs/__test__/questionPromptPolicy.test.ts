// 出题规则覆盖资料归属、追问换题和难度；保留现有任务及输出契约。
import { expect, it } from 'vitest';
import { createCandidateAssessmentTaskSpec, createNextQuestionSuggestionTaskSpec } from '../interviewerReviewTaskSpecs';
import { createMockInterviewQuestionTaskSpec } from '../mockInterviewQuestionTaskSpec';

const facts = {
  sessionId: 's', cardId: 'c', questionText: '如何实现 Promise.all？',
  referenceAnswer: { summary: '保持顺序', keyPoints: ['顺序'], explanation: '按序保存结果。' },
  candidateAnswerText: '使用链式调用处理错误。',
};

it('重复题重试指令位于出题请求末尾并明确禁止重复原题', () => {
  const request = createNextQuestionSuggestionTaskSpec().composeRequest({ ...facts, nextQuestionIntent: 'follow_up', questionContext: { avoidRepeatedQuestion: true } } as never);
  const payload = JSON.parse(request.question);
  expect(payload['出题任务']).toContain('上一次生成的问题与已问问题重复');
  expect(payload['出题任务']).toContain('不要重复已问过的问题');
});

it('独立出题使用第三版结构与既有输出契约', () => {
  const task = createNextQuestionSuggestionTaskSpec();
  const request = task.composeRequest({ ...facts, nextQuestionIntent: 'change_topic', questionContext: { difficulty: 'challenge' } });
  expect(request.systemPrompt).toContain('【角色】你是专业面试官');
  expect(request.systemPrompt).toContain('仅候选人实际回答是候选人说过的话');
  expect(request.question).toContain('【本次任务：换题】');
  expect(request.question).toContain('【本次难度：挑战】');
  expect(request.outputJsonSchema?.required).toContain('questionText');
});

it('模拟出题将知识库与候选人事实分开，并解释用户难度', () => {
  const request = createMockInterviewQuestionTaskSpec().composeRequest({ sessionId: 's', difficulty: 'easy', interviewContext: '候选人负责钱包软件', knowledgeContext: '知识库 shared_mutex', previousQuestion: '项目做了什么', candidateAnswer: '实现通信接口' });
  expect(request.systemPrompt).toContain('不能把知识资料当作候选人的经历或回答');
  expect(request.systemPrompt).toContain('不得在题目中提及知识库');
  expect(request.systemPrompt).toContain('easy：');
  expect(request.systemPrompt).toContain('standard：');
  expect(request.systemPrompt).toContain('challenge：');
});

it('评分任务产出的首道建议题也遵循资料归属与方向规则', () => {
  const request = createCandidateAssessmentTaskSpec().composeRequest(facts);
  expect(request.systemPrompt).toContain('不能把知识资料当作候选人的经历或回答');
  expect(request.systemPrompt).toContain('题目必须能够脱离上一题独立理解');
});

it('更新后的出题和评分提示词使用新版本以便追踪', () => {
  expect(createNextQuestionSuggestionTaskSpec().promptContractVersion).toBe('next-question-v7');
  expect(createCandidateAssessmentTaskSpec().promptContractVersion).toBe('candidate-assessment-v5');
  expect(createMockInterviewQuestionTaskSpec().promptContractVersion).toBe('mock-interview-question-v2');
});

it('追问和换题共享稳定指令，方向由输入指定', () => {
  const spec = createNextQuestionSuggestionTaskSpec();
  const follow = spec.composeRequest({ ...facts, nextQuestionIntent: 'follow_up' });
  const change = spec.composeRequest({ ...facts, nextQuestionIntent: 'change_topic' });
  expect(follow.systemPrompt).toBe(change.systemPrompt);
  expect(follow.question).toContain('【本次任务：追问】');
  expect(change.question).toContain('【本次任务：换题】');
});

it('换题规则不把具体技术话题强加给所有面试', () => {
  const request = createNextQuestionSuggestionTaskSpec().composeRequest({ ...facts, nextQuestionIntent: 'change_topic' });
  expect(request.systemPrompt).not.toContain('例如：上题考察 Promise.all');
});

it('将本次生成方向放在输入末尾，避免被历史资料淹没', () => {
  const request = createNextQuestionSuggestionTaskSpec().composeRequest({ ...facts, nextQuestionIntent: 'change_topic' });
  const input = JSON.parse(request.question);
  expect(Object.keys(input).at(-1)).toBe('出题任务');
  expect(input['出题任务']).toContain('【本次任务：换题】');
});
