// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { createMemoryReplayStore } from '../acceptanceReplayBridge';
import { createMockInterviewAiBridge } from '../acceptanceServiceBridges';
import { createNextQuestionSuggestionTaskSpec } from 'lib/ai/taskSpecs/interviewerReviewTaskSpecs';

it('验收桥接使用正式下一题输入生成不同题目', async () => {
  const bridge = createMockInterviewAiBridge();
  const request = createNextQuestionSuggestionTaskSpec().composeRequest({ sessionId: 's1', cardId: 'c1', questionText: '请介绍一次你负责的缓存设计。', candidateAnswerText: '使用缓存', nextQuestionIntent: 'follow_up', referenceAnswer: { summary: '摘要', keyPoints: ['要点'], explanation: '说明' } });
  const result = await bridge.executeAiTask!(request as never);
  expect(JSON.parse(result.rawText).questionText).toBe('如果缓存删除失败，你会如何保证最终一致性？');
});

it('模拟面试验收数据包含已提取的简历和岗位', async () => {
  const store = await createMemoryReplayStore('mock-interview');
  const session = [...store.sessions.values()].find(item => item.id === 'storybook-mock-interview');
  expect(session?.metadata).toMatchObject({ kind: 'mock', interviewContext: { resume: { extractedInfo: { name: expect.any(String) } }, jobDescription: { extractedInfo: { title: expect.any(String) } } } });
  expect(store.cards.get('storybook-mock-interview')?.size).toBe(0);
});

it('模拟出题桥根据上一题返回不同的可解析题卡', async () => {
  const bridge = createMockInterviewAiBridge();
  const first = await bridge.executeAiTask!({ question: '{}', requestMeta: { taskType: 'mock-interview-question' } } as never);
  const second = await bridge.executeAiTask!({ question: JSON.stringify({ previousQuestion: JSON.parse(first.rawText).questionText }), requestMeta: { taskType: 'mock-interview-question' } } as never);
  expect(JSON.parse(second.rawText).questionText).not.toBe(JSON.parse(first.rawText).questionText);
});

it('模拟场景的简历与岗位提取返回符合正式契约的演示数据', async () => {
  const bridge = createMockInterviewAiBridge();
  for (const taskType of ['interview-context-resume', 'interview-context-job']) {
    const result = await bridge.executeAiTask!({ question: '示例文本', requestMeta: { taskType } } as never);
    expect(JSON.parse(result.rawText)).toMatchObject({ extractedInfo: expect.any(Object) });
  }
});

it('模拟场景为复盘与独立下一题提供符合契约的数据', async () => {
  const bridge = createMockInterviewAiBridge();
  const review = await bridge.executeAiTask!({ question: '{}', requestMeta: { taskType: 'replay-card-review' } } as never);
  expect(JSON.parse(review.rawText)).toMatchObject({ dimensions: { coverage: { detail: { gap: expect.any(String) } } }, overall: { summary: expect.any(String) } });
  const next = await bridge.executeAiTask!({ question: JSON.stringify({ questionText: '请介绍一次你负责的缓存设计。' }), requestMeta: { taskType: 'interviewer-next-question-suggestion' } } as never);
  expect(JSON.parse(next.rawText).questionText).not.toBe('请介绍一次你负责的缓存设计。');
});
