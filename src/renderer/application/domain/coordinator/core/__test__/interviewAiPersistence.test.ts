import { describe, expect, it, vi } from 'vitest';

import type {
  AiAnswer,
  AiPerformanceMetrics,
  PartialAnswer,
} from '../../../../../domain/ai/contracts';
import {
  createInterviewAiPersistencePort,
  createInterviewAiReplayCardWriter,
} from '../interviewAiPersistence';

/** 中文：测试用的卡片快照，验证 AI 结果写入时沿用现有问题信息。 */
const cardSnapshot = {
  cardId: 'card-1',
  questionText: '问题一',
  createdAt: 100,
};

/** 中文：测试用性能参数，确认结果写入不会丢失已有观测字段。 */
const performance: AiPerformanceMetrics = {
  totalDurationMs: 200,
  streamDeltaCount: 3,
  streamFallbackOccurred: false,
};

describe('interview AI persistence port', () => {
  it('writes a complete AI answer through the recorder exactly once', async () => {
    const recorder = {
      recordCard: vi.fn().mockResolvedValue(undefined),
    };
    const persistence = createInterviewAiPersistencePort({
      sessionCardSource: {
        getById: vi.fn(() => cardSnapshot),
      },
      replayRecorder: recorder,
    });
    const answer: AiAnswer = {
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      inputImages: ['app://image.png'],
      usage: {
        unit: 'token',
        inputQuantity: 10,
        outputQuantity: 5,
      },
      provider: { id: 'ollama', displayName: 'Ollama' },
      model: 'qwen',
      memorySearchStatus: 'degraded',
    };
    const commitContext = {
      scopeKey: 'qa:card-1',
      requestVersion: 2,
    };

    await persistence.saveAnswer(
      'card-1',
      answer,
      performance,
      commitContext
    );

    expect(recorder.recordCard).toHaveBeenCalledOnce();
    expect(recorder.recordCard).toHaveBeenCalledWith({
      cardId: 'card-1',
      questionText: '问题一',
      createdAt: 100,
      answerStatus: 'done',
      inputImages: ['app://image.png'],
      commitContext,
      answer: {
        summary: '摘要',
        keyPoints: ['要点'],
        explanation: '解释',
        reasoning: undefined,
        usage: { input: 10, output: 5 },
        provider: { id: 'ollama', displayName: 'Ollama' },
        model: 'qwen',
        performance,
        memorySearchStatus: 'degraded',
      },
    });
  });

  it('writes a meaningful partial AI answer through the same recorder', async () => {
    const recorder = {
      recordCard: vi.fn().mockResolvedValue(undefined),
    };
    const persistence = createInterviewAiPersistencePort({
      sessionCardSource: {
        getById: vi.fn(() => cardSnapshot),
      },
      replayRecorder: recorder,
    });
    const partial: PartialAnswer = {
      summary: '部分摘要',
      keyPoints: [],
      explanation: '',
      fieldStatus: {
        summary: 'done',
        keyPoints: 'pending',
        explanation: 'pending',
      },
    };

    await persistence.savePartial('card-1', partial, performance, {
      usage: {
        unit: 'token',
        inputQuantity: 8,
        outputQuantity: 2,
      },
      provider: { id: 'ollama', displayName: 'Ollama' },
      model: 'qwen',
      inputImages: ['app://image.png'],
      memorySearchStatus: 'degraded',
    });

    expect(recorder.recordCard).toHaveBeenCalledOnce();
    expect(recorder.recordCard).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'card-1',
        questionText: '问题一',
        createdAt: 100,
        answerStatus: 'partial',
        inputImages: ['app://image.png'],
        answer: expect.objectContaining({
          summary: '部分摘要',
          keyPoints: [],
          explanation: '',
          usage: { input: 8, output: 2 },
          provider: { id: 'ollama', displayName: 'Ollama' },
          model: 'qwen',
          performance,
          memorySearchStatus: 'degraded',
        }),
      })
    );
  });

  it('preserves existing card input images when the answer omits them', async () => {
    const recorder = {
      recordCard: vi.fn().mockResolvedValue(undefined),
    };
    const persistence = createInterviewAiPersistencePort({
      sessionCardSource: {
        getById: vi.fn(() => ({
          ...cardSnapshot,
          inputImages: ['app://existing-image.png'],
        })),
      },
      replayRecorder: recorder,
    });

    await persistence.saveAnswer(
      'card-1',
      {
        summary: '摘要',
        keyPoints: [],
        explanation: '',
      },
      performance
    );

    expect(recorder.recordCard).toHaveBeenCalledWith(
      expect.objectContaining({
        inputImages: ['app://existing-image.png'],
      })
    );
  });

  it('结果组装按请求固定会话读取卡片，不使用切换后的当前卡片', async () => {
    const recorder = {
      recordCard: vi.fn().mockResolvedValue(undefined),
    };
    const currentCard = {
      ...cardSnapshot,
      questionText: '切换后的当前会话问题',
      createdAt: 200,
    };
    const startedSessionCard = {
      ...cardSnapshot,
      questionText: '请求启动时的会话问题',
      createdAt: 100,
    };
    const currentCardReader = vi.fn(() => currentCard);
    const sessionCardReader = vi.fn(() => startedSessionCard);
    const persistence = createInterviewAiPersistencePort({
      sessionCardSource: { getById: currentCardReader },
      getCardBySessionId: sessionCardReader,
      replayRecorder: recorder,
    });

    await persistence.saveAnswer(
      'card-1',
      { summary: '摘要', keyPoints: [], explanation: '' },
      performance,
      undefined,
      'session-started'
    );

    expect(sessionCardReader).toHaveBeenCalledWith('session-started', 'card-1');
    expect(currentCardReader).not.toHaveBeenCalled();
    expect(recorder.recordCard).toHaveBeenCalledWith(
      expect.objectContaining({
        questionText: '请求启动时的会话问题',
        createdAt: 100,
        sessionId: 'session-started',
      })
    );
  });

  it('uses the current session card when history has the same card id', async () => {
    const recorder = {
      recordCard: vi.fn().mockResolvedValue(undefined),
    };
    const persistence = createInterviewAiPersistencePort({
      cardRepository: {
        getById: vi.fn(() => ({
          ...cardSnapshot,
          questionText: '历史同 ID 问题',
          createdAt: 1,
        })),
      },
      sessionCardSource: {
        getById: vi.fn(() => ({
          ...cardSnapshot,
          questionText: '当前会话问题',
          createdAt: 200,
        })),
      },
      replayRecorder: recorder,
    } as never);

    await persistence.saveAnswer(
      'card-1',
      {
        summary: '当前回答',
        keyPoints: [],
        explanation: '',
      },
      performance
    );

    expect(recorder.recordCard).toHaveBeenCalledWith(
      expect.objectContaining({
        questionText: '当前会话问题',
        createdAt: 200,
      })
    );
  });

  it('rejects a usage-only answer instead of overwriting a valid card', async () => {
    const recorder = {
      recordCard: vi.fn().mockResolvedValue(undefined),
    };
    const persistence = createInterviewAiPersistencePort({
      sessionCardSource: {
        getById: vi.fn(() => ({
          ...cardSnapshot,
          answerText: '已有有效回答',
        })),
      },
      replayRecorder: recorder,
    });

    await expect(
      persistence.saveAnswer(
        'card-1',
        {
          summary: '',
          keyPoints: [],
          explanation: '',
          usage: { unit: 'token', inputQuantity: 3, outputQuantity: 1 },
        },
        performance
      )
    ).rejects.toThrow('interview_ai_answer_empty');
    expect(recorder.recordCard).not.toHaveBeenCalled();
  });

  it('fails explicitly when the target card cannot be found', async () => {
    const persistence = createInterviewAiPersistencePort({
      sessionCardSource: {
        getById: vi.fn(() => undefined),
      },
      replayRecorder: { recordCard: vi.fn() },
    });

    await expect(
      persistence.saveAnswer('missing-card', {
        summary: '摘要',
        keyPoints: [],
        explanation: '',
      }, performance)
    ).rejects.toThrow('interview_ai_card_not_found');
  });

  it('让 Replay 复用统一结果字段映射并传递提交版本', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const writer = createInterviewAiReplayCardWriter({
      resolveSessionId: () => 'session-1',
      updateCard,
    });
    /** 中文：验证统一写入适配器会原样转发公共提交版本。 */
    const commitContext = {
      scopeKey: 'replay:session-1:card-1',
      requestVersion: 3,
    };

    await writer.recordCard({
      cardId: 'card-1',
      questionText: '问题一',
      createdAt: 100,
      answerStatus: 'done',
      commitContext,
      answer: {
        summary: '摘要',
        keyPoints: ['要点'],
        explanation: '解释',
        usage: { input: 10, output: 5 },
        provider: { id: 'ollama', displayName: 'Ollama' },
        model: 'qwen',
        performance,
        memorySearchStatus: 'degraded',
      },
    });

    expect(updateCard).toHaveBeenCalledOnce();
    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      {
        summary: '摘要',
        keyPoints: ['要点'],
        explanation: '解释',
        reasoning: undefined,
        answerText: '摘要',
        metadata: { answerStatus: 'done', memorySearchStatus: 'degraded' },
        finalTokenUsage: { input: 10, output: 5 },
        provider: { id: 'ollama', displayName: 'Ollama' },
        model: 'qwen',
        performance,
      },
      commitContext
    );
  });

  it('让 Replay 的 partial 结果保留状态和附加字段', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const writer = createInterviewAiReplayCardWriter({
      resolveSessionId: () => 'session-1',
      updateCard,
    });

    await writer.recordCard({
      cardId: 'card-1',
      questionText: '问题一',
      createdAt: 100,
      answerStatus: 'partial',
      inputImages: ['image-1'],
      answer: {
        summary: '部分摘要',
        keyPoints: ['部分要点'],
        explanation: '部分解释',
        reasoning: '部分推理',
        usage: { input: 4, output: 2 },
        provider: { id: 'ollama', displayName: 'Ollama' },
        model: 'qwen',
        performance,
      },
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      {
        summary: '部分摘要',
        keyPoints: ['部分要点'],
        explanation: '部分解释',
        reasoning: '部分推理',
        answerText: '部分摘要',
        metadata: { answerStatus: 'partial' },
        finalTokenUsage: { input: 4, output: 2 },
        provider: { id: 'ollama', displayName: 'Ollama' },
        model: 'qwen',
        inputImages: ['image-1'],
        performance,
      },
      undefined
    );
  });

  it('结果写回优先使用请求启动时捕获的会话，而不是结束时的当前会话', async () => {
    const updateCard = vi.fn().mockResolvedValue(undefined);
    const writer = createInterviewAiReplayCardWriter({
      // 中文：模拟请求结束前用户已经切换到另一会话。
      resolveSessionId: () => 'session-current',
      updateCard,
    });

    await writer.recordCard({
      cardId: 'card-1',
      // 中文：这是请求启动时固定的目标会话。
      sessionId: 'session-started',
      questionText: '问题一',
      createdAt: 100,
      answerStatus: 'done',
      answer: {
        summary: '摘要',
        keyPoints: [],
        explanation: '',
        performance,
      },
    });

    expect(updateCard).toHaveBeenCalledWith(
      'session-started',
      'card-1',
      expect.any(Object),
      undefined
    );
  });
});

it('完整回答经持久化适配器与复盘写入器后保留上下文详情', async () => {
  const updateCard = vi.fn().mockResolvedValue(undefined);
  const writer = createInterviewAiReplayCardWriter({ resolveSessionId: () => 'session-1', updateCard });
  const persistence = createInterviewAiPersistencePort({ sessionCardSource: { getById: () => cardSnapshot }, replayRecorder: writer });
  const contextUsage = { interviewContext: true, shortTermTurns: 1, knowledgeChunks: 1, details: { shortTerm: [{ question: '前题', answer: '前答' }], knowledge: [{ content: '片段', source: '资料.md' }] }, estimatedTokens: { system: 1, question: 2, interview: 3, shortTerm: 4, knowledge: 5 } };
  await persistence.saveAnswer('card-1', { summary: '摘要', keyPoints: [], explanation: '解释', contextUsage, usage: { unit: 'token', inputQuantity: 11, outputQuantity: 7 } }, performance);
  expect(updateCard).toHaveBeenCalledWith('session-1', 'card-1', expect.objectContaining({ metadata: expect.objectContaining({ contextUsage }), finalTokenUsage: { input: 11, output: 7 } }), undefined);
});

it('部分回答保留已发送的上下文详情', async () => {
  const recordCard = vi.fn().mockResolvedValue(undefined);
  const persistence = createInterviewAiPersistencePort({ sessionCardSource: { getById: () => cardSnapshot }, replayRecorder: { recordCard } });
  const contextUsage = { interviewContext: false, shortTermTurns: 1, knowledgeChunks: 0, details: { shortTerm: [{ question: '历史问题' }], knowledge: [] }, estimatedTokens: { system: 0, question: 1, interview: 0, shortTerm: 1, knowledge: 0 } };
  await persistence.savePartial('card-1', { summary: '部分回答', keyPoints: [], explanation: '', fieldStatus: { summary: 'done', keyPoints: 'pending', explanation: 'pending' } }, performance, { contextUsage });
  expect(recordCard).toHaveBeenCalledWith(expect.objectContaining({ answer: expect.objectContaining({ contextUsage }), answerStatus: 'partial' }));
});
