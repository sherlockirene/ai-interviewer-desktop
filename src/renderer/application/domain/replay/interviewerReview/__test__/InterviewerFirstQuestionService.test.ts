import { describe, expect, it, vi } from 'vitest';

import { createAiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createAiTaskDeliveryContext } from 'renderer/application/flows/ai/aiTaskOutcome';
import { InterviewerFirstQuestionService } from '../InterviewerFirstQuestionService';

it('保存回答时即登记请求，停止后不再发起复盘', async () => {
  let finish!: () => void;
  const saveAnswer = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const setStatus = vi.fn();
  const loadFullCards = vi.fn();
  const service = new InterviewerFirstQuestionService({ getSession: () => ({ id: 's1', metadata: { kind: 'mock' } } as never), getKnownCardCount: () => 1, loadFullCards, createCardFromInput: vi.fn(), setStatus, now: () => 0, executor: {} as never });
  const pending = service.generateNext({ sessionId: 's1', cardId: 'q1', saveAnswer });
  expect(setStatus).toHaveBeenCalledWith('generating', undefined, 's1');
  service.cancelMockGeneration('s1', 'q1');
  finish();
  expect(await pending).toBeNull();
  expect(loadFullCards).not.toHaveBeenCalled();
});

const firstQuestion = {
  questionText: '请说明一个可核验的项目结果。',
  referenceAnswer: {
    summary: '回答应包含背景、行动和结果。',
    keyPoints: ['背景', '行动', '结果'],
    explanation: '需要说明个人负责范围和可核验结果。',
  },
  evaluationFocus: ['个人责任', '结果证据'],
  difficulty: 'intermediate' as const,
  rationale: '补齐结果证据。',
};

describe('InterviewerFirstQuestionService', () => {
  it('首题保存失败时仍返回可展示卡片并结束为未保存', async () => {
    const setStatus = vi.fn();
    const createCardFromInput = vi
      .fn()
      .mockRejectedValue(new Error('persist failed'));
    const service = new InterviewerFirstQuestionService({
      executor: {
        generateFirstQuestion: vi.fn(async () =>
          createAiTaskBusinessDelivery({
            outcome: {
              status: 'complete',
              result: firstQuestion,
              terminalReason: 'completed',
            },
            presentationScope: {
              sessionId: 'session-1',
              taskType: 'interviewer-first-question',
              target: 'session',
              requestId: 'first-question-persistence-failed',
            },
            context: {
              canCommit: vi.fn(() => true),
              acceptCommit: vi.fn(() => true),
              runGuardedCommit: vi.fn(async operation => operation()),
              registerAfterCommit: vi.fn(),
              completeCommit: vi.fn().mockResolvedValue(false),
            },
          })
        ),
      },
      getSession: () => ({ id: 'session-1', metadata: {} } as never),
      getKnownCardCount: () => 0,
      loadFullCards: vi.fn().mockResolvedValue([]),
      createCardFromInput,
      setStatus,
      now: () => 100,
    });

    const result = await service.generate({ sessionId: 'session-1' });

    expect(result).toMatchObject({
      result: {
        cardId: 'first-session-1',
        questionText: firstQuestion.questionText,
      },
      terminalEvent: {
        status: 'persistence_failed',
        hasUsableResult: true,
        persistence: 'failed',
      },
    });
    expect(setStatus).toHaveBeenLastCalledWith(
      'error',
      '首题已生成，但尚未保存。',
      'session-1'
    );
    expect(createCardFromInput).toHaveBeenCalledOnce();
  });

  it('公共交付上下文失效时不创建迟到的首题卡片', async () => {
    const generateFirstQuestion = vi.fn(async () =>
      createAiTaskBusinessDelivery({
        outcome: {
          status: 'complete',
          result: firstQuestion,
          terminalReason: 'completed',
        },
        presentationScope: {
          sessionId: 'session-1',
          taskType: 'interviewer-first-question',
          target: 'session',
          requestId: 'first-question-test',
        },
        context: {
          canCommit: () => false,
          acceptCommit: () => false,
          runGuardedCommit: vi.fn().mockResolvedValue(false),
          registerAfterCommit: vi.fn(),
          completeCommit: vi.fn().mockResolvedValue(false),
        },
      })
    );
    const createCardFromInput = vi.fn().mockResolvedValue({
      cardId: 'first-session-1',
    });
    const service = new InterviewerFirstQuestionService({
      executor: { generateFirstQuestion },
      getSession: () => ({ id: 'session-1', metadata: {} } as never),
      getKnownCardCount: () => 0,
      loadFullCards: vi.fn().mockResolvedValue([]),
      createCardFromInput,
      setStatus: vi.fn(),
      now: () => 100,
    });

    const result = await service.generate({
      sessionId: 'session-1',
      userDirection: '项目结果',
    });

    expect(result).toBeNull();
    expect(createCardFromInput).not.toHaveBeenCalled();
  });

  it('首题卡片创建通过公共受保护提交边界执行', async () => {
    const acceptCommit = vi.fn().mockReturnValue(true);
    const runGuardedCommit = vi.fn(async operation => {
      await operation();
      return true;
    });
    const generateFirstQuestion = vi.fn(async () =>
      createAiTaskBusinessDelivery({
        outcome: {
          status: 'complete',
          result: firstQuestion,
          terminalReason: 'completed',
        },
        presentationScope: {
          sessionId: 'session-1',
          taskType: 'interviewer-first-question',
          target: 'session',
          requestId: 'first-question-test',
        },
        context: {
          canCommit: vi.fn().mockReturnValue(true),
          acceptCommit,
          runGuardedCommit,
          registerAfterCommit: vi.fn(),
          completeCommit: vi.fn().mockResolvedValue(true),
        },
      })
    );
    const createCardFromInput = vi.fn().mockResolvedValue({
      cardId: 'first-session-1',
    });
    const service = new InterviewerFirstQuestionService({
      executor: { generateFirstQuestion },
      getSession: () => ({ id: 'session-1', metadata: {} } as never),
      getKnownCardCount: () => 0,
      loadFullCards: vi.fn().mockResolvedValue([]),
      createCardFromInput,
      setStatus: vi.fn(),
      now: () => 100,
    });

    const result = await service.generate({ sessionId: 'session-1' });

    expect(result).toMatchObject({ cardId: 'first-session-1' });
    expect(runGuardedCommit).toHaveBeenCalledOnce();
    expect(acceptCommit).not.toHaveBeenCalled();
  });
});

it('模拟会话首题使用模拟出题任务和所选难度', async () => {
  const delivery = () => ({ ...createAiTaskBusinessDelivery({
    outcome: { status: 'complete', result: firstQuestion, terminalReason: 'completed' },
    telemetry: { requestKey: 'q1', lifecycle: 'completed', snapshot: { estimatedInputTokens: 100, estimatedOutputTokens: 30, actualInputTokens: 89, actualOutputTokens: 21, source: 'provider_usage', provider: { id: 'ollama', displayName: 'Ollama' }, model: 'model-1' } },
    presentationScope: { sessionId: 'mock-1', taskType: 'mock-interview-question', target: 'session', requestId: 'mock-first' },
    context: { canCommit: () => true, acceptCommit: () => true, runGuardedCommit: async operation => { await operation(); return true; }, registerAfterCommit: vi.fn(), completeCommit: async () => true },
  }), contextUsage: { interviewContext: true, shortTermTurns: 0, knowledgeChunks: 1, details: { shortTerm: [], knowledge: [{ content: '知识' }] }, estimatedTokens: { system: 1, question: 2, interview: 3, shortTerm: 0, knowledge: 4 } } });
  const generateFirstQuestion = vi.fn(async () => delivery());
  const generateMockQuestion = vi.fn(async () => delivery());
  const createCardFromInput = vi.fn(async input => input);
  const service = new InterviewerFirstQuestionService({
    executor: { generateFirstQuestion, generateMockQuestion } as never,
    getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock', mockDifficulty: 'challenge' } } as never),
    getKnownCardCount: () => 0, loadFullCards: async () => [], createCardFromInput, setStatus: vi.fn(), now: () => 1,
  });
  await service.generate({ sessionId: 'mock-1' });
  expect(generateMockQuestion).toHaveBeenCalledWith({ sessionId: 'mock-1', difficulty: 'challenge' });
  expect(generateFirstQuestion).not.toHaveBeenCalled();
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ taskType: 'mock-interview-question' }) }));
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ finalTokenUsage: { input: 89, output: 21 }, provider: { id: 'ollama', displayName: 'Ollama' }, model: 'model-1' }));
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ contextUsage: expect.objectContaining({ knowledgeChunks: 1 }) }) }));
});

/** 中文：模拟复盘决策后交付独立出题结果。 */
const createTestNextStrategy = (generate: (...args: never[]) => Promise<unknown>) => ({
  prepare: vi.fn(async (input: never) => ({ status: 'ready' as const, direction: 'follow_up' as const, reason: '需要核实', delivery: await generate(input) })),
});

it('根据已保存回答生成并保存下一道模拟题', async () => {
  const setStatus = vi.fn();
  const cards = [{ cardId: 'q1', interviewId: 'mock-1', questionText: '如何设计缓存？', metadata: { candidateAnswerText: '使用重试队列' } }] as never[];
  const generateMockQuestion = vi.fn(async () => ({ ...createAiTaskBusinessDelivery({
    outcome: { status: 'complete', result: firstQuestion, terminalReason: 'completed' },
    telemetry: { requestKey: 'q2', lifecycle: 'completed', snapshot: { estimatedInputTokens: 100, estimatedOutputTokens: 30, actualInputTokens: 95, actualOutputTokens: 25, source: 'provider_usage' } },
    presentationScope: { sessionId: 'mock-1', taskType: 'mock-interview-question', target: 'session', requestId: 'mock-next' },
    context: { canCommit: () => true, acceptCommit: () => true, runGuardedCommit: async operation => { await operation(); return true; }, registerAfterCommit: vi.fn(), completeCommit: async () => true },
  }), contextUsage: { interviewContext: true, shortTermTurns: 1, knowledgeChunks: 0, details: { shortTerm: [{ question: '旧题', answer: '旧答' }], knowledge: [] }, estimatedTokens: { system: 1, question: 2, interview: 3, shortTerm: 4, knowledge: 0 } } }));
  const createCardFromInput = vi.fn(async input => input);
  const service = new InterviewerFirstQuestionService({
    executor: { generateFirstQuestion: vi.fn(), generateMockQuestion } as never,
    nextQuestionStrategy: createTestNextStrategy(generateMockQuestion as never) as never,
    getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock', mockDifficulty: 'challenge' } } as never),
    getKnownCardCount: () => 1, loadFullCards: async () => cards, createCardFromInput, setStatus, now: () => 100,
  });
  const next = (service as unknown as { generateNext?: (input: { sessionId: string; cardId: string }) => Promise<unknown> }).generateNext;
  expect(next).toBeTypeOf('function');
  if (!next) return;
  await next.call(service, { sessionId: 'mock-1', cardId: 'q1' });
  expect(generateMockQuestion).toHaveBeenCalledWith(expect.objectContaining({ card: expect.objectContaining({ questionText: '如何设计缓存？', metadata: { candidateAnswerText: '使用重试队列' } }), difficulty: 'challenge' }));
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ interviewId: 'mock-1', questionText: firstQuestion.questionText }));
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ finalTokenUsage: { input: 95, output: 25 } }));
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ contextUsage: expect.objectContaining({ shortTermTurns: 1 }) }) }));
  expect(setStatus).toHaveBeenLastCalledWith('idle', undefined, 'mock-1');
});

it('模型重复已有题目时重试一次并只保存不同的新题', async () => {
  const duplicate = { ...firstQuestion, questionText: '如何设计缓存？' };
  const discard = vi.fn().mockResolvedValue(undefined);
  const firstDelivery = { outcome: { status: 'complete', result: duplicate }, discard, complete: async ({ persist }: { persist: () => Promise<boolean> }) => { await persist(); return { status: 'completed' }; } };
  const secondDelivery = createAiTaskBusinessDelivery({
    outcome: { status: 'complete', result: firstQuestion, terminalReason: 'completed' },
    presentationScope: { sessionId: 'mock-1', taskType: 'mock-interview-question', target: 'session', requestId: 'retry' },
    context: { canCommit: () => true, acceptCommit: () => true, runGuardedCommit: async operation => { await operation(); return true; }, registerAfterCommit: vi.fn(), completeCommit: async () => true },
  });
  const generateMockQuestion = vi.fn().mockResolvedValueOnce(firstDelivery).mockResolvedValueOnce(secondDelivery);
  const createCardFromInput = vi.fn(async input => input);
  const service = new InterviewerFirstQuestionService({ executor: { generateFirstQuestion: vi.fn(), generateMockQuestion } as never,
    nextQuestionStrategy: createTestNextStrategy(generateMockQuestion as never) as never, getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock' } } as never), getKnownCardCount: () => 1, loadFullCards: async () => [{ cardId: 'q1', questionText: '如何设计缓存？', metadata: { candidateAnswerText: '重试' } }] as never, createCardFromInput, setStatus: vi.fn(), now: () => 2 });
  await service.generateNext({ sessionId: 'mock-1', cardId: 'q1' });
  expect(discard).toHaveBeenCalledOnce();
  expect(generateMockQuestion).toHaveBeenCalledTimes(2);
  expect(generateMockQuestion).toHaveBeenLastCalledWith(expect.objectContaining({ askedQuestions: ['如何设计缓存？'] }));
  expect(createCardFromInput).toHaveBeenCalledOnce();
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ questionText: firstQuestion.questionText }));
});

it('模型复述追问指令时拒绝建卡并重新出题', async () => {
  const discard = vi.fn().mockResolvedValue(undefined);
  const leaked = { outcome: { status: 'complete', result: { ...firstQuestion, questionText: '针对当前问题或真实回答，深入核验一个具体考点。' } }, discard, complete: async ({ persist }: { persist: () => Promise<boolean> }) => { await persist(); return { status: 'completed' }; } };
  const valid = createAiTaskBusinessDelivery({ outcome: { status: 'complete', result: firstQuestion, terminalReason: 'completed' }, presentationScope: { sessionId: 'mock-1', taskType: 'mock-interview-question', target: 'session', requestId: 'retry-instruction' }, context: { canCommit: () => true, acceptCommit: () => true, runGuardedCommit: async operation => { await operation(); return true; }, registerAfterCommit: vi.fn(), completeCommit: async () => true } });
  const generate = vi.fn().mockResolvedValueOnce(leaked).mockResolvedValueOnce(valid);
  const createCardFromInput = vi.fn(async input => input);
  const service = new InterviewerFirstQuestionService({ executor: { generateFirstQuestion: vi.fn(), generateMockQuestion: generate } as never, nextQuestionStrategy: createTestNextStrategy(generate as never) as never, getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock' } } as never), getKnownCardCount: () => 1, loadFullCards: async () => [{ cardId: 'q1', questionText: '如何设计缓存？', metadata: { candidateAnswerText: '重试' } }] as never, createCardFromInput, setStatus: vi.fn(), now: () => 2 });
  await service.generateNext({ sessionId: 'mock-1', cardId: 'q1' });
  expect(discard).toHaveBeenCalledOnce();
  expect(generate).toHaveBeenCalledTimes(2);
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ questionText: firstQuestion.questionText }));
});

it('重试仍重复时保留当前题并返回明确原因', async () => {
  const discard = vi.fn().mockResolvedValue(undefined);
  const generateMockQuestion = vi.fn(async () => ({ outcome: { status: 'complete', result: { ...firstQuestion, questionText: '如何设计缓存？' } }, discard, complete: async ({ persist }: { persist: () => Promise<boolean> }) => { await persist(); return { status: 'completed' }; } }));
  const createCardFromInput = vi.fn();
  const setStatus = vi.fn();
  const service = new InterviewerFirstQuestionService({ executor: { generateFirstQuestion: vi.fn(), generateMockQuestion } as never,
    nextQuestionStrategy: createTestNextStrategy(generateMockQuestion as never) as never, getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock' } } as never), getKnownCardCount: () => 1, loadFullCards: async () => [{ cardId: 'q1', questionText: '如何设计缓存？', metadata: { candidateAnswerText: '已作答' } }] as never, createCardFromInput, setStatus, now: () => 2 });
  await expect(service.generateNext({ sessionId: 'mock-1', cardId: 'q1' })).rejects.toThrow('mock_question_repeated');
  expect(generateMockQuestion).toHaveBeenCalledTimes(2);
  expect(createCardFromInput).not.toHaveBeenCalled();
  expect(discard).toHaveBeenCalledTimes(2);
});

it('重复提交及切换会话后的迟到结果不会创建下一题', async () => {
  let finish!: (value: never) => void;
  const pending = new Promise<never>(resolve => { finish = resolve; });
  const generateMockQuestion = vi.fn(() => pending);
  const createCardFromInput = vi.fn();
  let selected = true;
  const service = new InterviewerFirstQuestionService({
    executor: { generateFirstQuestion: vi.fn(), generateMockQuestion } as never,
    nextQuestionStrategy: createTestNextStrategy(generateMockQuestion as never) as never,
    getSession: () => selected ? ({ id: 'mock-1', metadata: { kind: 'mock' } } as never) : undefined,
    getKnownCardCount: () => 1,
    loadFullCards: async () => [{ cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '回答' } }] as never,
    createCardFromInput, setStatus: vi.fn(), now: () => 1,
  });
  const first = service.generateNext({ sessionId: 'mock-1', cardId: 'q1' });
  await vi.waitFor(() => expect(generateMockQuestion).toHaveBeenCalledOnce());
  expect(await service.generateNext({ sessionId: 'mock-1', cardId: 'q1' })).toBeNull();
  selected = false;
  const discard = vi.fn();
  finish({ outcome: { status: 'complete', result: firstQuestion }, discard, complete: vi.fn().mockResolvedValue({ status: 'completed' }) } as never);
  expect(await first).toBeNull();
  expect(discard).toHaveBeenCalledOnce();
  expect(createCardFromInput).not.toHaveBeenCalled();
});

it('切换会话后仍将下一题保存到原会话', async () => {
  let finish!: (value: never) => void;
  const pending = new Promise<never>(resolve => { finish = resolve; });
  let current = true;
  const createCardFromInput = vi.fn(async input => input);
  const service = new InterviewerFirstQuestionService({
    executor: { generateFirstQuestion: vi.fn(), generateMockQuestion: () => pending } as never,
    nextQuestionStrategy: createTestNextStrategy((() => pending) as never) as never,
    getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock' } } as never),
    isCurrentSession: () => current,
    getKnownCardCount: () => 1, loadFullCards: async () => [{ cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '已作答' } }] as never,
    createCardFromInput, setStatus: vi.fn(), now: () => 1,
  } as never);
  const first = service.generateNext({ sessionId: 'mock-1', cardId: 'q1' });
  await Promise.resolve();
  current = false;
  const discard = vi.fn();
  finish({ outcome: { status: 'complete', result: firstQuestion }, discard, complete: async ({ persist }: { persist: () => Promise<boolean> }) => { await persist(); return { status: 'completed' }; } } as never);
  expect(await first).toMatchObject({ interviewId: 'mock-1', questionText: firstQuestion.questionText });
  expect(discard).not.toHaveBeenCalled();
  expect(createCardFromInput).toHaveBeenCalledOnce();
});

it('主动停止会取消对应请求并丢弃迟到结果', async () => {
  let finish!: (value: never) => void;
  const pending = new Promise<never>(resolve => { finish = resolve; });
  const cancelMockRequest = vi.fn();
  const createCardFromInput = vi.fn();
  const service = new InterviewerFirstQuestionService({ executor: { generateFirstQuestion: vi.fn(), generateMockQuestion: () => pending } as never, nextQuestionStrategy: createTestNextStrategy((() => pending) as never) as never, getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock' } } as never), getKnownCardCount: () => 1, loadFullCards: async () => [{ cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '回答' } }] as never, createCardFromInput, setStatus: vi.fn(), now: () => 1, cancelMockRequest } as never);
  const request = service.generateNext({ sessionId: 'mock-1', cardId: 'q1' });
  await Promise.resolve();
  expect(service.cancelMockGeneration).toBeTypeOf('function');
  service.cancelMockGeneration?.('mock-1', 'q1');
  expect(cancelMockRequest).toHaveBeenCalledWith('mock-1', 'q1');
  const discard = vi.fn().mockResolvedValue(undefined);
  finish({ outcome: { status: 'complete', result: firstQuestion }, discard, complete: vi.fn() } as never);
  expect(await request).toBeNull();
  expect(discard).toHaveBeenCalledOnce();
  expect(createCardFromInput).not.toHaveBeenCalled();
});

it('首题生成期间切换会话后仍保存到原会话', async () => {
  let finish!: (value: never) => void;
  const pending = new Promise<never>(resolve => { finish = resolve; });
  let current = true;
  const createCardFromInput = vi.fn(async input => input);
  const service = new InterviewerFirstQuestionService({
    executor: { generateFirstQuestion: vi.fn(), generateMockQuestion: () => pending } as never,
    getSession: () => ({ id: 'mock-1', metadata: { kind: 'mock' } } as never),
    isCurrentSession: () => current,
    getKnownCardCount: () => 0, loadFullCards: async () => [],
    createCardFromInput, setStatus: vi.fn(), now: () => 1,
  });
  const first = service.generate({ sessionId: 'mock-1' });
  await Promise.resolve();
  current = false;
  const discard = vi.fn();
  finish({ outcome: { status: 'complete', result: firstQuestion }, discard, complete: async ({ persist }: { persist: () => Promise<boolean> }) => { await persist(); return { status: 'completed' }; } } as never);
  expect(await first).toMatchObject({ interviewId: 'mock-1', questionText: firstQuestion.questionText });
  expect(discard).not.toHaveBeenCalled();
  expect(createCardFromInput).toHaveBeenCalledOnce();
});

it('模拟面试没有实际回答时不生成下一题', async () => {
  const generateMockQuestion = vi.fn();
  const service = new InterviewerFirstQuestionService({
    executor: { generateFirstQuestion: vi.fn(), generateMockQuestion },
    getSession: () => ({ id: 's1', metadata: { kind: 'mock' } } as never),
    getKnownCardCount: () => 1,
    loadFullCards: vi.fn().mockResolvedValue([{ cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: '  ' } }]),
    createCardFromInput: vi.fn(), setStatus: vi.fn(), now: () => 1,
  });
  await expect(service.generateNext({ sessionId: 's1', cardId: 'q1' })).rejects.toThrow('candidate_answer_required');
  expect(generateMockQuestion).not.toHaveBeenCalled();
});

it('模拟下一题通过复盘决策服务生成并保存方向', async () => {
  const prepared = { direction: 'change_topic' as const, reason: '候选人表示不会', status: 'ready' as const, delivery: createAiTaskBusinessDelivery({ outcome: { status: 'complete', result: firstQuestion, terminalReason: 'completed' }, presentationScope: { sessionId: 's1', taskType: 'interviewer-next-question-suggestion', target: 'card', cardId: 'q1', requestId: 'mock-strategy-test' }, context: createAiTaskDeliveryContext() }) };
  const prepare = vi.fn().mockResolvedValue(prepared);
  const generateMockQuestion = vi.fn().mockResolvedValue(prepared.delivery);
  const createCardFromInput = vi.fn(async input => input);
  const service = new InterviewerFirstQuestionService({ executor: { generateFirstQuestion: vi.fn(), generateMockQuestion }, nextQuestionStrategy: { prepare }, getSession: () => ({ id: 's1', metadata: { kind: 'mock' } } as never), getKnownCardCount: () => 1, loadFullCards: vi.fn().mockResolvedValue([{ cardId: 'q1', interviewId: 's1', questionText: '旧问题', createdAt: 1, metadata: { candidateAnswerText: '我不会' } }]), createCardFromInput, setStatus: vi.fn(), now: () => 2 } as never);
  await service.generateNext({ sessionId: 's1', cardId: 'q1' });
  expect(prepare).toHaveBeenCalledOnce();
  expect(generateMockQuestion).not.toHaveBeenCalled();
  expect(createCardFromInput).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ questionStrategy: expect.objectContaining({ direction: 'change_topic', sourceCardId: 'q1' }) }) }));
});

it('没有复盘决策服务时模拟下一题不会回退旧出题流程', async () => {
  const generateMockQuestion = vi.fn().mockResolvedValue({ outcome: { status: 'failed', error: new Error('old_path') } });
  const service = new InterviewerFirstQuestionService({ executor: { generateFirstQuestion: vi.fn(), generateMockQuestion }, getSession: () => ({ id: 's1', metadata: { kind: 'mock' } } as never), getKnownCardCount: () => 1, loadFullCards: vi.fn().mockResolvedValue([{ cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1, metadata: { candidateAnswerText: '回答' } }]), createCardFromInput: vi.fn(), setStatus: vi.fn(), now: () => 1 } as never);
  await expect(service.generateNext({ sessionId: 's1', cardId: 'q1' })).rejects.toThrow('mock_strategy_unavailable');
  expect(generateMockQuestion).not.toHaveBeenCalled();
});
