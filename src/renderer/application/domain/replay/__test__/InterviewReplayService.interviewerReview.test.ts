import { describe, expect, it, vi } from 'vitest';

import type { AiProviderTransportResult } from 'lib/ai/types';
import type { ReplayAiRuntime } from '../core/ai/replayAiRuntime';
import { InterviewReplayService } from '../core/facade/InterviewReplayService';
import { InterviewerFirstQuestionService } from '../interviewerReview/InterviewerFirstQuestionService';
import { resolveCandidateAssessmentInputHash } from '../interviewerReview/CandidateAssessmentUseCase';
import { buildReviewScoreProfile } from '../scoring';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type {
  InterviewCard,
  InterviewCardUpdate,
  InterviewSession,
  InterviewSessionUpdate,
} from 'shared/interview-replay/types';

const session: InterviewSession = {
  id: 'session-1',
  title: '测试面试',
  description: '',
  interviewer: '',
  startedAt: 1,
  endedAt: null,
  tags: [],
  metadata: { review: { status: 'ready' } },
};

const card: InterviewCard = {
  cardId: 'card-1',
  interviewId: 'session-1',
  questionText: '解释 useMemo',
  answerText: '',
  summary: '缓存计算结果',
  keyPoints: ['依赖变化才重新计算'],
  explanation: '适合昂贵计算',
  createdAt: 1,
  metadata: {
    candidateAnswerText: 'useMemo 可以缓存计算。',
    candidateAnswerSource: 'capture_draft',
  },
};

it('复用会话服务向模拟题生成器传递会话和当前题卡', async () => {
  const next = vi.spyOn(InterviewerFirstQuestionService.prototype, 'generateNext').mockResolvedValue(card);
  try {
    const service = new InterviewReplayService({ facade: {} as never });
    const operation = (service as unknown as { generateMockNextQuestion?: (sessionId: string, cardId: string) => Promise<InterviewCard | null> }).generateMockNextQuestion;
    expect(operation).toBeTypeOf('function');
    if (!operation) return;
    expect(await operation.call(service, 'session-1', 'card-1')).toEqual(card);
    expect(next).toHaveBeenCalledWith({ sessionId: 'session-1', cardId: 'card-1' });
  } finally { next.mockRestore(); }
});

it('停止模拟题生成转交原会话和题卡', () => {
  const stop = vi.spyOn(InterviewerFirstQuestionService.prototype, 'cancelMockGeneration');
  try {
    const service = new InterviewReplayService({ facade: {} as never });
    expect(service.cancelMockNextQuestion).toBeTypeOf('function');
    service.cancelMockNextQuestion?.('session-1', 'card-1');
    expect(stop).toHaveBeenCalledWith('session-1', 'card-1');
  } finally { stop.mockRestore(); }
});

const assessmentDimensions = {
  relevance: { score: 80, evidence: '回答围绕 useMemo。' },
  reliability: { score: 75, evidence: '基本概念正确。' },
  coverage: { score: 70, evidence: '覆盖主要用途。' },
  substantiation: { score: 65, evidence: '给出部分使用依据。' },
  clarity: { score: 85, evidence: '表达清晰。' },
} as const;

const assessmentScoreProfile = buildReviewScoreProfile(assessmentDimensions);
if (!assessmentScoreProfile) throw new Error('test_score_profile_missing');

/** 构造整轮评分集成测试使用的真实 v2 单题评分。 */
const createReadyAssessment = (input?: {
  /** 覆盖单题结论。 */ summary?: string;
  /** 覆盖建议动作。 */ suggestedDecision?: 'pass' | 'follow_up';
  /** 覆盖更新时间。 */ updatedAt?: number;
}) => ({
  version: 2 as const,
  status: 'ready' as const,
  result: {
    dimensions: assessmentDimensions,
    correctness: 'good' as const,
    summary: input?.summary ?? '基础扎实',
    strengths: ['能说明缓存'],
    weaknesses: ['边界不足'],
    gapAnalysis: '缺少依赖变化',
    followUpAdvice: ['追问依赖数组'],
    capabilityScores: [],
    riskFlags: [],
    suggestedDecision: input?.suggestedDecision ?? ('follow_up' as const),
    competencySignals: [
      {
        competency: '前端基础',
        signal: 'mixed' as const,
        evidence: '能说明缓存用途，但边界证据不足。',
      },
    ],
    decisionRationale: '需要继续核验依赖变化与适用边界。',
  },
  scoreProfile: assessmentScoreProfile,
  scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
  insightCompleteness: { completed: 21, expected: 22, ratio: 21 / 22 },
  updatedAt: input?.updatedAt ?? 100,
});

const createAssessmentRawText = () =>
  JSON.stringify({
    assessment: {
      dimensions: assessmentDimensions,
      correctness: 'partial',
      score: 72,
      summary: '理解基本概念',
      strengths: ['答出缓存'],
      weaknesses: ['缺少依赖说明'],
      gapAnalysis: '没有说明依赖数组',
      followUpAdvice: ['追问依赖变化'],
      capabilityScores: [
        { name: 'React', score: 70, evidence: '答出 useMemo' },
      ],
      riskFlags: [],
      suggestedDecision: 'follow_up',
      competencySignals: [
        {
          competency: '前端基础',
          signal: 'mixed',
          evidence: '能说明缓存用途，但边界证据不足。',
        },
      ],
      decisionRationale: '需要继续核验依赖变化与适用边界。',
    },
    nextQuestion: {
      questionText: 'useMemo 和 React.memo 有什么区别？',
      referenceAnswer: {
        summary: '一个缓存值，一个缓存组件渲染',
        keyPoints: ['useMemo', 'React.memo'],
        explanation: '适用对象不同',
      },
      rationale: '继续考察性能优化边界',
      evaluationFocus: ['概念边界', '适用场景'],
      difficulty: 'intermediate',
    },
  });

/** 独立换题任务的模型输出不再包含当前题 assessment。 */
const createNextQuestionSuggestionRawText = () =>
  JSON.stringify({
    questionText: 'useMemo 和 React.memo 有什么区别？',
    referenceAnswer: {
      summary: '一个缓存值，一个缓存组件渲染',
      keyPoints: ['useMemo', 'React.memo'],
      explanation: '适用对象不同',
    },
    rationale: '继续考察性能优化边界',
    evaluationFocus: ['概念边界', '适用场景'],
    difficulty: 'intermediate',
  });

const createSessionReviewRawText = () =>
  JSON.stringify({
    overallSummary: '整体可进入下一轮',
    competencyThemes: [
      {
        id: 'frontend-foundation',
        name: '前端基础',
        verdict: 'mixed',
        summary: '基本概念成立，边界仍需核验。',
        supportingCardIds: ['card-1'],
        concernCardIds: ['card-1'],
        nextProbe: '追问依赖变化与适用边界。',
      },
    ],
    riskThemes: [],
    recommendation: {
      decision: 'mixed',
      rationale: '基础概念成立，但样本与边界证据不足。',
      supportingCardIds: ['card-1'],
      reservations: ['样本有限'],
    },
    nextRoundPlan: [
      {
        id: 'verify-boundary',
        priority: 1,
        objective: '核验 React 性能优化边界。',
        suggestedQuestion: '依赖变化时 useMemo 会发生什么？',
        positiveSignal: '准确说明重算条件和适用成本。',
        riskSignal: '将 useMemo 理解为无条件缓存。',
      },
    ],
  });

const createFirstQuestionRawText = () =>
  JSON.stringify({
    questionText: '请解释 C++20 协程帧的生命周期。',
    referenceAnswer: {
      summary: '说明协程帧创建、挂起、恢复与销毁。',
      keyPoints: ['协程帧', 'promise_type', 'destroy'],
      explanation: '应覆盖 initial_suspend、final_suspend 和资源释放。',
    },
    evaluationFocus: ['语言机制', '资源安全'],
    difficulty: 'advanced',
    rationale: '用户指定 C++ 方向。',
  });

const createRuntime = (rawText: string): ReplayAiRuntime => ({
  aiFacade: {
    executeAiTask: vi.fn(async input => ({
      rawText: input.requestMeta?.taskType === 'interviewer-next-question-suggestion'
        ? (() => { try { return JSON.stringify(JSON.parse(rawText).nextQuestion ?? JSON.parse(rawText)); } catch { return rawText; } })()
        : rawText,
      answer: {
        summary: '',
        keyPoints: [],
        explanation: '',
      },
      requestMeta: input.requestMeta,
    })),
    cancelAiTask: vi.fn(),
  },
  contextAssembler: {
    assembleAsMessages: vi.fn(),
    assembleStructured: vi.fn(),
    assemble: vi.fn(),
  },
  memoryProvider: {
    search: vi.fn(),
    write: vi.fn(),
  },
  getMemoryConfig: () => ({
    shortTermEnabled: false,
    longTermEnabled: false,
    shortTermN: 0,
    longTermTopK: 0,
  }),
  getAiRequestTimeoutMs: () => 10000,
});

const createReplayFacadeMock = (input?: {
  rawSession?: InterviewSession;
  rawCard?: InterviewCard;
  onAfterUpdateSession?: (input: {
    callIndex: number;
    currentSession: InterviewSession;
  }) => InterviewSession | void;
}): InterviewReplayFacade => {
  let currentSession = input?.rawSession ?? session;
  let currentCard = input?.rawCard ?? card;
  let updateSessionCallIndex = 0;
  return {
    listSessions: vi.fn().mockResolvedValue([currentSession]),
    countSessions: vi.fn().mockResolvedValue(1),
    getSession: vi.fn().mockResolvedValue(currentSession),
    upsertSession: vi.fn(),
    updateSession: vi.fn(async (_sessionId, patch: InterviewSessionUpdate) => {
      updateSessionCallIndex += 1;
      currentSession = {
        ...currentSession,
        ...patch,
        metadata: {
          ...(currentSession.metadata ?? {}),
          ...(patch.metadata ?? {}),
        },
      };
      currentSession =
        input?.onAfterUpdateSession?.({
          callIndex: updateSessionCallIndex,
          currentSession,
        }) ?? currentSession;
      return currentSession;
    }),
    deleteSession: vi.fn(),
    listCardsLite: vi.fn().mockResolvedValue([currentCard]),
    listFullCardsForExport: vi.fn(async () => {
      const assessment = currentCard.metadata?.interviewerAssessment as
        | Record<string, unknown>
        | undefined;
      if (
        assessment?.status !== 'ready' ||
        !assessment.result ||
        assessment.inputHash
      ) {
        return [currentCard];
      }
      const inputHash = await resolveCandidateAssessmentInputHash(
        currentCard,
        currentSession
      );
      return [
        {
          ...currentCard,
          metadata: {
            ...(currentCard.metadata ?? {}),
            interviewerAssessment: { ...assessment, inputHash },
          },
        },
      ];
    }),
    getCardDetail: vi.fn().mockResolvedValue(currentCard),
    upsertCard: vi.fn(async nextCard => {
      currentCard = {
        ...currentCard,
        ...nextCard,
      };
      return currentCard;
    }),
    updateCard: vi.fn(async (_sessionId, _cardId, patch) => {
      currentCard = {
        ...currentCard,
        ...patch,
        metadata: {
          ...(currentCard.metadata ?? {}),
          ...(patch.metadata ?? {}),
        },
      };
      return currentCard;
    }),
    deleteCard: vi.fn(),
    countCards: vi.fn().mockResolvedValue(1),
  };
};

describe('InterviewReplayService interviewer review state', () => {
  it('停止模拟面试时向正在复盘的真实 AI 作用域发出取消', async () => {
    const mockSession = { ...session, metadata: { kind: 'mock' } };
    const facade = createReplayFacadeMock({ rawSession: mockSession, rawCard: card });
    const runtime = createRuntime('{}');
    let reject!: (error: Error) => void;
    runtime.aiFacade.executeAiTask = vi.fn(() => new Promise<never>((_resolve, rejectRequest) => { reject = rejectRequest; }));
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');
    const running = service.generateMockNextQuestion('session-1', 'card-1');
    await vi.waitFor(() => expect(runtime.aiFacade.executeAiTask).toHaveBeenCalled());
    service.cancelMockNextQuestion('session-1', 'card-1');
    expect(runtime.aiFacade.cancelAiTask).toHaveBeenCalledWith('user_interrupt', { scopeKey: 'replay-card-review:session:session-1:card:card-1' });
    reject(new Error('cancelled'));
    await running;
  });
  it('exposes AI first-question generation on the replay facade', () => {
    const service = new InterviewReplayService({
      facade: createReplayFacadeMock(),
      ai: createRuntime(createFirstQuestionRawText()),
    });

    expect(
      (
        service as unknown as {
          generateInterviewerFirstQuestion?: unknown;
        }
      ).generateInterviewerFirstQuestion
    ).toBeTypeOf('function');
  });

  it('creates the first complete card atomically from the AI result', async () => {
    const emptySession = {
      ...session,
      metadata: { interviewContext: { promptContext: 'C++ 后端岗位' } },
    };
    const facade = createReplayFacadeMock({ rawSession: emptySession });
    vi.mocked(facade.listCardsLite).mockResolvedValue([]);
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([]);
    vi.mocked(facade.countCards).mockResolvedValue(0);
    vi.mocked(facade.upsertCard).mockImplementation(async input => input);
    const runtime = createRuntime(createFirstQuestionRawText());
    runtime.getInterviewContext = () => ({
      enabled: true,
      promptContext: 'C++ 后端岗位',
    });
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    const created = await service.generateInterviewerFirstQuestion(
      'session-1',
      'C++20 协程'
    );

    expect(created).toMatchObject({
      cardId: 'first-session-1',
      interviewId: 'session-1',
      questionText: '请解释 C++20 协程帧的生命周期。',
      summary: '说明协程帧创建、挂起、恢复与销毁。',
      keyPoints: ['协程帧', 'promise_type', 'destroy'],
      explanation: '应覆盖 initial_suspend、final_suspend 和资源释放。',
      metadata: {
        source: 'interviewer-first-question',
        taskType: 'interviewer-first-question',
        userDirection: 'C++20 协程',
        difficulty: 'advanced',
        evaluationFocus: ['语言机制', '资源安全'],
        rationale: '用户指定 C++ 方向。',
      },
    });
    expect(service.getViewState().firstQuestionStatus).toBe('idle');
  });

  it('更新 Embedding 依赖后，已创建的 replay Runtime 使用新的首题检索链路', async () => {
    /** 中文：旧设置绑定的上下文组装器，更新后不应再收到请求。 */
    const firstContextAssembler = {
      assembleAsMessages: vi.fn(),
      assembleStructured: vi.fn(),
      assemble: vi.fn(),
    };
    /** 中文：新设置绑定的上下文组装器，代表切换后的 Embedding Provider。 */
    const secondContextAssembler = {
      assembleAsMessages: vi.fn(),
      assembleStructured: vi.fn().mockResolvedValue({
        question: 'Embedding 路由更新',
        context: '新 Provider 的知识库上下文',
        prompt: 'unused',
      }),
      assemble: vi.fn(),
    };
    const runtime = createRuntime(createFirstQuestionRawText());
    runtime.contextAssembler = firstContextAssembler;
    runtime.getMemoryConfig = () => ({
      shortTermEnabled: false,
      longTermEnabled: true,
      shortTermN: 0,
      longTermTopK: 3,
      knowledgeBaseIds: ['kb-after-switch'],
    });
    const facade = createReplayFacadeMock({
      rawSession: {
        ...session,
        metadata: { interviewContext: { promptContext: '后端岗位' } },
      },
    });
    vi.mocked(facade.listCardsLite).mockResolvedValue([]);
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([]);
    vi.mocked(facade.countCards).mockResolvedValue(0);
    const service = new InterviewReplayService({
      facade,
      ai: runtime,
    });

    service.updateMemoryDeps(
      { search: vi.fn(), write: vi.fn() } as never,
      secondContextAssembler
    );

    await service.selectSession('session-1');
    await service.generateInterviewerFirstQuestion(
      'session-1',
      '验证新 Embedding'
    );

    expect(firstContextAssembler.assembleStructured).not.toHaveBeenCalled();
    expect(secondContextAssembler.assembleStructured).toHaveBeenCalledTimes(1);
  });

  it('isolates first-question failure state when switching sessions', async () => {
    let rejectGeneration: ((error: Error) => void) | undefined;
    const generation = new Promise<never>((_resolve, reject) => {
      rejectGeneration = reject;
    });
    const facade = createReplayFacadeMock();
    vi.mocked(facade.getSession).mockImplementation(async sessionId => ({
      ...session,
      id: sessionId,
      metadata: {},
    }));
    vi.mocked(facade.listCardsLite).mockResolvedValue([]);
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([]);
    vi.mocked(facade.countCards).mockResolvedValue(0);
    const runtime = createRuntime(createFirstQuestionRawText());
    const executeAiTask = vi.fn(() => generation);
    runtime.aiFacade.executeAiTask = executeAiTask;
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    const firstSessionGeneration = service.generateInterviewerFirstQuestion(
      'session-1',
      '系统设计'
    );
    await vi.waitFor(() => expect(executeAiTask).toHaveBeenCalled());
    expect(service.getViewState().firstQuestionStatus).toBe('generating');

    await service.selectSession('session-2');

    expect(service.getViewState().firstQuestionStatus).toBe('idle');
    expect(service.getViewState().firstQuestionErrorMessage).toBeUndefined();

    await service.selectSession('session-1');
    expect(service.getViewState().firstQuestionStatus).toBe('generating');
    await service.selectSession('session-2');

    rejectGeneration?.(new Error('provider unavailable'));
    await expect(firstSessionGeneration).rejects.toThrow(
      'provider unavailable'
    );
    expect(service.getViewState().selectedSessionId).toBe('session-2');
    expect(service.getViewState().firstQuestionStatus).toBe('idle');
    expect(service.getViewState().firstQuestionErrorMessage).toBeUndefined();
  });

  it('deduplicates concurrent generation and discards a late result after a card appears', async () => {
    let resolveAi:
      | ((value: {
          rawText: string;
          answer: { summary: string; keyPoints: string[]; explanation: string };
        }) => void)
      | undefined;
    const aiResult = new Promise<{
      rawText: string;
      answer: { summary: string; keyPoints: string[]; explanation: string };
    }>(resolve => {
      resolveAi = resolve;
    });
    const runtime = createRuntime(createFirstQuestionRawText());
    const executeAiTask = vi.fn(() => aiResult);
    runtime.aiFacade.executeAiTask = executeAiTask;
    const facade = createReplayFacadeMock();
    const fullCards: InterviewCard[] = [];
    vi.mocked(facade.listCardsLite).mockResolvedValue([]);
    vi.mocked(facade.listFullCardsForExport).mockImplementation(
      async () => fullCards
    );
    vi.mocked(facade.countCards).mockResolvedValue(0);
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    const first = service.generateInterviewerFirstQuestion(
      'session-1',
      '系统设计'
    );
    const duplicate = service.generateInterviewerFirstQuestion(
      'session-1',
      '另一方向'
    );
    await vi.waitFor(() => expect(executeAiTask).toHaveBeenCalledTimes(1));
    fullCards.push(card);
    resolveAi?.({
      rawText: createFirstQuestionRawText(),
      answer: { summary: '', keyPoints: [], explanation: '' },
    });

    await expect(duplicate).resolves.toBeNull();
    await expect(first).resolves.toBeNull();
    expect(facade.upsertCard).not.toHaveBeenCalled();
  });

  it.each<readonly [string, InterviewCardUpdate]>([
    ['question', { questionText: '修改后的问题' }],
    ['reference summary', { summary: '修改后的摘要' }],
    ['reference key points', { keyPoints: ['修改后的要点'] }],
    ['reference explanation', { explanation: '修改后的说明' }],
  ])('marks assessment stale after %s changes', async (_label, patch) => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: {
            status: 'ready',
            result: {
              correctness: 'good',
              summary: '旧评分',
              strengths: [],
              weaknesses: [],
              gapAnalysis: '',
              followUpAdvice: [],
              capabilityScores: [],
              riskFlags: [],
              suggestedDecision: 'pass',
            },
            inputHash: 'old-hash',
            updatedAt: 10,
          },
          nextQuestionDraft: {
            draftId: 'next-card-1-100',
            status: 'ready',
            sourceCardId: 'card-1',
            questionText: '旧下一题',
            referenceAnswer: {
              summary: '旧答案',
              keyPoints: [],
              explanation: '旧说明',
            },
            createdAt: 10,
            updatedAt: 10,
          },
        },
      },
    });
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');
    vi.mocked(facade.updateCard).mockClear();

    await service.updateCard('session-1', 'card-1', patch);

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        ...patch,
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({
            status: 'stale',
            result: expect.objectContaining({ summary: '旧评分' }),
            inputHash: 'old-hash',
          }),
          nextQuestionDraft: undefined,
        }),
      })
    );
  });

  it('marks every persisted assessment stale after interview context changes', async () => {
    const readyResult = {
      correctness: 'good' as const,
      score: 80,
      summary: '旧评分',
      strengths: [],
      weaknesses: [],
      gapAnalysis: '',
      followUpAdvice: [],
      capabilityScores: [],
      riskFlags: [],
      suggestedDecision: 'pass' as const,
    };
    const contextSession: InterviewSession = {
      ...session,
      metadata: {
        interviewContext: { promptContext: '旧上下文' },
        interviewerReview: {
          status: 'ready',
          result: {
            overallSummary: '旧整轮评分',
            dimensionSummary: [],
            strengths: [],
            weaknesses: [],
            hiringRecommendation: 'yes',
            nextRoundAdvice: [],
          },
          assessedCardIds: ['card-1', 'card-2'],
          unassessedCardIds: [],
          updatedAt: 10,
        },
      },
    };
    const fullCards: InterviewCard[] = ['card-1', 'card-2'].map(cardId => ({
      ...card,
      cardId,
      metadata: {
        ...card.metadata,
        interviewerAssessment: {
          status: 'ready',
          result: readyResult,
          inputHash: `hash-${cardId}`,
          updatedAt: 10,
        },
      },
    }));
    const facade = createReplayFacadeMock({
      rawSession: contextSession,
      rawCard: fullCards[0],
    });
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue(fullCards);
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');
    vi.mocked(facade.updateCard).mockClear();
    vi.mocked(facade.updateSession).mockClear();

    await service.updateSession('session-1', {
      metadata: {
        ...contextSession.metadata,
        interviewContext: { promptContext: '新上下文' },
      },
    });

    expect(facade.updateCard).toHaveBeenCalledTimes(2);
    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-2',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({
            status: 'stale',
            result: readyResult,
          }),
        }),
      })
    );
    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            status: 'stale',
          }),
        }),
      })
    );
  });

  it('persists retryable terminal states for interrupted generations on first session selection', async () => {
    const facade = createReplayFacadeMock({
      rawSession: {
        ...session,
        metadata: {
          review: {
            version: 1,
            status: 'generating',
            sourceCardCount: 1,
            sourceCardIds: ['card-1'],
            unreviewedCardIds: [],
          },
          interviewerReview: {
            status: 'generating',
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
            updatedAt: 10,
          },
        },
      },
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: { status: 'generating', updatedAt: 10 },
          nextQuestionDraft: {
            status: 'generating',
            sourceCardId: 'card-1',
            createdAt: 10,
            updatedAt: 10,
          },
        },
      },
    });
    const service = new InterviewReplayService({ facade });

    await service.selectSession('session-1');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({ status: 'error' }),
          nextQuestionDraft: expect.objectContaining({ status: 'error' }),
        }),
      })
    );
    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({ status: 'error' }),
          interviewerReview: expect.objectContaining({ status: 'error' }),
        }),
      })
    );
  });

  it('persists a ready assessment when the list card is lite and detail fields are loaded separately', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.listCardsLite).mockResolvedValueOnce([
      {
        cardId: card.cardId,
        interviewId: card.interviewId,
        questionText: card.questionText,
        createdAt: card.createdAt,
        metadata: card.metadata,
      },
    ]);
    vi.mocked(facade.getCardDetail!).mockResolvedValue(card);
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createAssessmentRawText()),
    });
    await service.selectSession('session-1');

    await service.generateInterviewerAssessment('session-1', 'card-1');

    expect(facade.updateCard).toHaveBeenLastCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: expect.objectContaining({ status: 'ready' }),
          nextQuestionDraft: expect.objectContaining({ status: 'ready' }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-next-question-suggestion:session:session-1:card:card-1',
      }
    );
  });

  it('writes card-level next-question generating before candidate assessment AI', async () => {
    const facade = createReplayFacadeMock();
    const runtime = createRuntime(createAssessmentRawText());
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    await service.generateInterviewerAssessment('session-1', 'card-1');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          nextQuestionDraft: expect.objectContaining({
            status: 'generating',
            sourceCardId: 'card-1',
          }),
        }),
      })
    );
    expect(facade.updateCard).toHaveBeenLastCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          nextQuestionDraft: expect.objectContaining({
            status: 'ready',
            sourceCardId: 'card-1',
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-next-question-suggestion:session:session-1:card:card-1',
      }
    );
  });

  it('writes safe assessment and next-question errors without losing candidate answer', async () => {
    const facade = createReplayFacadeMock();
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime('not json'),
    });
    await service.selectSession('session-1');

    await expect(
      service.generateInterviewerAssessment('session-1', 'card-1')
    ).rejects.toThrow('invalid_interviewer_assessment');

    expect(facade.updateCard).toHaveBeenLastCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerText: 'useMemo 可以缓存计算。',
          interviewerAssessment: expect.objectContaining({
            status: 'error',
            error: expect.objectContaining({
              code: 'invalid_interviewer_assessment',
            }),
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-candidate-assessment:session:session-1:card:card-1',
      }
    );
    expect(facade.updateCard).toHaveBeenLastCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          nextQuestionDraft: expect.objectContaining({
            status: 'error',
            sourceCardId: 'card-1',
            error: expect.objectContaining({
              code: 'invalid_interviewer_assessment',
            }),
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-candidate-assessment:session:session-1:card:card-1',
      }
    );
  });

  it('assessment error persistence failure preserves the original assessment error', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockImplementation(
      async (_sessionId, _cardId, patch) => {
        const assessment = patch.metadata?.interviewerAssessment as
          | { status?: unknown }
          | undefined;
        if (assessment?.status === 'error') {
          throw new Error('persist failed');
        }
        return {
          ...card,
          ...patch,
          metadata: {
            ...(card.metadata ?? {}),
            ...(patch.metadata ?? {}),
          },
        };
      }
    );
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime('not json'),
    });
    await service.selectSession('session-1');

    await expect(
      service.generateInterviewerAssessment('session-1', 'card-1')
    ).rejects.toThrow('invalid_interviewer_assessment');

    expect(
      service.getViewState().cards[0]?.metadata?.interviewerAssessment
    ).toMatchObject({
      status: 'error',
      error: { code: 'invalid_interviewer_assessment' },
    });
  });

  it('next-question persistence failure preserves the usable draft in local view', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockImplementation(
      async (_sessionId, _cardId, patch) => {
        const draft = patch.metadata?.nextQuestionDraft as
          | { status?: unknown }
          | undefined;
        if (draft?.status === 'ready') {
          throw new Error('persist failed');
        }
        return {
          ...card,
          ...patch,
          metadata: {
            ...(card.metadata ?? {}),
            ...(patch.metadata ?? {}),
          },
        };
      }
    );
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createNextQuestionSuggestionRawText()),
    });
    await service.selectSession('session-1');

    await service.regenerateNextQuestionDraft('session-1', 'card-1', 'follow_up');

    expect(
      service.getViewState().cards[0]?.metadata?.nextQuestionDraft
    ).toMatchObject({
      status: 'ready',
      questionText: 'useMemo 和 React.memo 有什么区别？',
    });
  });

  it('regenerates only the next-question draft through the service facade', async () => {
    const originalAssessment = {
      status: 'ready' as const,
      result: {
        correctness: 'good' as const,
        score: 88,
        summary: '原评分',
        strengths: ['基础扎实'],
        weaknesses: [],
        gapAnalysis: '',
        followUpAdvice: [],
        capabilityScores: [],
        riskFlags: [],
        suggestedDecision: 'pass' as const,
      },
      updatedAt: 100,
    };
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: expect.objectContaining(originalAssessment),
          nextQuestionDraft: {
            status: 'error',
            sourceCardId: 'card-1',
            createdAt: 100,
            updatedAt: 100,
          },
        },
      },
    });
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createNextQuestionSuggestionRawText()),
    });
    await service.selectSession('session-1');

    await service.regenerateNextQuestionDraft(
      'session-1',
      'card-1',
      'change_topic'
    );

    expect(facade.updateCard).toHaveBeenLastCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerAssessment: originalAssessment,
          nextQuestionDraft: expect.objectContaining({ status: 'ready' }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-next-question-suggestion:session:session-1:card:card-1',
      }
    );
  });

  it('cancels next-question regeneration and restores the previous draft', async () => {
    const previousDraft = {
      status: 'ready' as const,
      sourceCardId: 'card-1',
      questionText: '原来的下一题',
      referenceAnswer: {
        summary: '原摘要',
        keyPoints: ['原要点'],
        explanation: '原说明',
      },
      rationale: '原理由',
      createdAt: 100,
      updatedAt: 100,
    };
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          nextQuestionDraft: previousDraft,
        },
      },
    });
    let resolveRequest: (() => void) | undefined;
    const runtime = createRuntime(createNextQuestionSuggestionRawText());
    const executeAiTask: NonNullable<
      ReplayAiRuntime['aiFacade']['executeAiTask']
    > = async () =>
      await new Promise(resolve => {
          resolveRequest = () =>
            resolve({
              rawText: createNextQuestionSuggestionRawText(),
            });
        });
    runtime.aiFacade.executeAiTask = executeAiTask;
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    const pending = service.regenerateNextQuestionDraft(
      'session-1',
      'card-1',
      'follow_up'
    );
    while (!resolveRequest) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    const cancelNextQuestionDraftGeneration = (
      service as InterviewReplayService & {
        cancelNextQuestionDraftGeneration?: (cardId: string) => void;
      }
    ).cancelNextQuestionDraftGeneration;
    expect(cancelNextQuestionDraftGeneration).toBeTypeOf('function');
    cancelNextQuestionDraftGeneration?.call(service, 'card-1');
    expect(runtime.aiFacade.cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      {
        scopeKey:
          'interviewer-next-question-suggestion:session:session-1:card:card-1',
      }
    );

    resolveRequest?.();
    await pending;
    expect(
      service.getViewState().cards[0]?.metadata?.nextQuestionDraft
    ).toEqual(previousDraft);
  });

  it('keeps deterministic interviewer session aggregates when AI narrative fails', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
    });
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime('not json'),
    });
    await service.selectSession('session-1');

    await service.generateInterviewerSessionReview('session-1');

    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            status: 'generating',
            assessedCardIds: ['card-1'],
          }),
        }),
      })
    );
    expect(facade.updateSession).toHaveBeenLastCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            status: 'ready',
            assessedCardIds: ['card-1'],
            result: expect.objectContaining({
              report: expect.objectContaining({
                aggregate: expect.objectContaining({
                  includedCardIds: ['card-1'],
                }),
                quality: expect.objectContaining({
                  narrativeStatus: 'error',
                  narrativeError: expect.objectContaining({
                    code: 'invalid_interviewer_session_review',
                    message: '模型未生成有效的整轮评分，请重试或更换模型。',
                    retryable: true,
                  }),
                }),
              }),
            }),
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-session-review:session:session-1',
      }
    );
  });

  it('writes interviewer session review ready after generating state', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
    });
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createSessionReviewRawText()),
    });
    await service.selectSession('session-1');

    await service.generateInterviewerSessionReview('session-1');

    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            status: 'generating',
            assessedCardIds: ['card-1'],
          }),
        }),
      })
    );
    expect(facade.updateSession).toHaveBeenLastCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            status: 'ready',
            assessedCardIds: ['card-1'],
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-session-review:session:session-1',
      }
    );
  });

  it('interviewer session review persistence failure still closes the local generating state', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => {
        const review = patch.metadata?.interviewerReview as
          | { status?: unknown }
          | undefined;
        if (review?.status === 'ready' || review?.status === 'error') {
          throw new Error('persist failed');
        }
        return {
          ...session,
          ...patch,
          metadata: {
            ...(session.metadata ?? {}),
            ...(patch.metadata ?? {}),
          },
        };
      }
    );
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createSessionReviewRawText()),
    });
    await service.selectSession('session-1');

    await expect(
      service.generateInterviewerSessionReview('session-1')
    ).resolves.toBeUndefined();

    expect(service.getViewState()).toMatchObject({
      reviewStatus: 'error',
      errorMessage: '整轮评价已生成，但尚未保存。',
      selectedSession: {
        metadata: {
          interviewerReview: expect.objectContaining({
            status: 'ready',
            result: expect.objectContaining({ contractVersion: 2 }),
          }),
        },
      },
    });
  });

  it('interviewer session batch persistence failure still closes the local generating state', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => {
        const review = patch.metadata?.interviewerReview as
          | { status?: unknown }
          | undefined;
        if (review?.status === 'ready' || review?.status === 'error') {
          throw new Error('persist failed');
        }
        return {
          ...session,
          ...patch,
          metadata: {
            ...(session.metadata ?? {}),
            ...(patch.metadata ?? {}),
          },
        };
      }
    );
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createSessionReviewRawText()),
    });
    await service.selectSession('session-1');

    await expect(
      service.generateInterviewerSessionReviewWithMissing(
        'session-1',
        'generating_session'
      )
    ).resolves.toBeUndefined();

    expect(service.getViewState()).toMatchObject({
      reviewStatus: 'error',
      errorMessage: '整轮评价已生成，但尚未保存。',
      selectedSession: {
        metadata: {
          interviewerReview: expect.objectContaining({
            status: 'ready',
            result: expect.objectContaining({ contractVersion: 2 }),
          }),
        },
      },
    });
  });

  it('keeps global review progress active while completing missing interviewer assessments', async () => {
    const facade = createReplayFacadeMock({ rawCard: card });
    let fullCards = [card];
    vi.mocked(facade.listFullCardsForExport).mockImplementation(
      async () => fullCards
    );
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createSessionReviewRawText()),
    });
    await service.selectSession('session-1');
    const inputHash = await resolveCandidateAssessmentInputHash(card, session);
    let resolveAssessment: (() => void) | undefined;
    const generateAssessment = vi.spyOn(
      service,
      'generateInterviewerAssessment'
    ).mockImplementation(async () => {
      await new Promise<void>(resolve => {
            resolveAssessment = resolve;
      });
      fullCards = [
        {
          ...card,
          metadata: {
            ...card.metadata,
            interviewerAssessment: {
              ...createReadyAssessment({
                summary: '评分完成',
                suggestedDecision: 'pass',
                updatedAt: 2,
              }),
              inputHash,
            },
          },
        },
      ];
    });

    const pending = service.generateInterviewerSessionReviewWithMissing(
      'session-1'
    );

    while (!resolveAssessment) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    expect(service.getViewState()).toMatchObject({
      reviewStatus: 'generating',
      reviewProgress: {
        phase: 'reviewing_cards',
        completed: 0,
        total: 1,
        currentCardIndex: 1,
      },
    });
    resolveAssessment?.();
    await pending;

    expect(generateAssessment).toHaveBeenCalledWith('session-1', 'card-1');
    expect(service.getViewState()).toMatchObject({
      reviewStatus: 'ready',
      reviewProgress: { phase: 'generating_session', completed: 1, total: 1 },
    });
  });

  it('completes missing assessments from every persisted card', async () => {
    const secondCard: InterviewCard = {
      ...card,
      cardId: 'card-2',
      questionText: '解释 React.memo',
    };
    const facade = createReplayFacadeMock({ rawCard: card });
    let fullCards = [card, secondCard];
    vi.mocked(facade.listFullCardsForExport).mockImplementation(
      async () => fullCards
    );
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createSessionReviewRawText()),
    });
    await service.selectSession('session-1');
    const generateAssessment = vi
      .spyOn(service, 'generateInterviewerAssessment')
      .mockImplementation(async (_sessionId, cardId) => {
        fullCards = await Promise.all(
          fullCards.map(async currentCard =>
            currentCard.cardId === cardId
              ? {
                  ...currentCard,
                  metadata: {
                    ...currentCard.metadata,
                    interviewerAssessment: {
                      ...createReadyAssessment({
                        summary: '评分完成',
                        suggestedDecision: 'pass',
                        updatedAt: 2,
                      }),
                      inputHash: await resolveCandidateAssessmentInputHash(
                        currentCard,
                        session
                      ),
                    },
                  },
                }
              : currentCard
          )
        );
      });

    await service.generateInterviewerSessionReviewWithMissing('session-1');

    expect(generateAssessment).toHaveBeenCalledTimes(2);
    expect(generateAssessment).toHaveBeenNthCalledWith(
      2,
      'session-1',
      'card-2'
    );
    expect(service.getViewState().reviewProgress).toMatchObject({
      total: 2,
      completed: 2,
    });
  });

  it('stops the interviewer batch before session scoring after cancellation', async () => {
    const facade = createReplayFacadeMock({ rawCard: card });
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createAssessmentRawText()),
    });
    await service.selectSession('session-1');
    let resolveAssessment: (() => void) | undefined;
    vi.spyOn(service, 'generateInterviewerAssessment').mockImplementation(
      async () =>
        await new Promise<void>(resolve => {
          resolveAssessment = resolve;
        })
    );
    const generateSessionReview = vi
      .spyOn(service, 'generateInterviewerSessionReview')
      .mockResolvedValue(undefined);

    const pending = service.generateInterviewerSessionReviewWithMissing(
      'session-1'
    );
    service.cancelReviewGeneration(undefined, 'interviewer');
    resolveAssessment?.();
    await pending;

    expect(generateSessionReview).not.toHaveBeenCalled();
    expect(service.getViewState().reviewStatus).toBe('idle');
  });

  it('cancels the active interviewer session-review AI request by its scope key', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment({
            summary: '理解基本概念',
            updatedAt: 1,
          }),
        },
      },
    });
    let resolveRequest: (() => void) | undefined;
    const executeAiTask: ReplayAiRuntime['aiFacade']['executeAiTask'] =
      async () =>
        await new Promise(resolve => {
          resolveRequest = () =>
            resolve({
              rawText: createSessionReviewRawText(),
            });
        })
      ;
    const runtime = createRuntime(createSessionReviewRawText());
    runtime.aiFacade.executeAiTask = executeAiTask;
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    const pending = service.generateInterviewerSessionReview('session-1');
    while (!resolveRequest) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    service.cancelReviewGeneration(undefined, 'interviewer');

    expect(runtime.aiFacade.cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: 'interviewer-session-review:session:session-1' }
    );

    resolveRequest();
    await pending;

    expect(
      service.getViewState().selectedSession?.metadata.interviewerReview
    ).toBeUndefined();
  });

  it('cancelling interviewer session batch restores the previous review after a discarded result', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
    });
    let resolveRequest: (() => void) | undefined;
    const runtime = createRuntime(createSessionReviewRawText());
    runtime.aiFacade.executeAiTask = vi.fn(
      (): Promise<AiProviderTransportResult> =>
        new Promise(resolve => {
          resolveRequest = () =>
            resolve({
              rawText: createSessionReviewRawText(),
            });
        })
    );
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    const pending = service.generateInterviewerSessionReviewWithMissing(
      'session-1',
      'generating_session'
    );
    await vi.waitFor(() => expect(resolveRequest).toBeTypeOf('function'));
    service.cancelReviewGeneration(undefined, 'interviewer');
    resolveRequest?.();
    await pending;

    expect(
      service.getViewState().selectedSession?.metadata.interviewerReview
    ).toBeUndefined();
    expect(service.getViewState().reviewStatus).toBe('idle');
  });

  it('cancelling interviewer session batch restores locally when remote restore fails', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => {
        if (
          Object.hasOwn(patch.metadata ?? {}, 'interviewerReview') &&
          patch.metadata?.interviewerReview === undefined
        ) {
          throw new Error('restore failed');
        }
        return {
          ...session,
          ...patch,
          metadata: {
            ...(session.metadata ?? {}),
            ...(patch.metadata ?? {}),
          },
        };
      }
    );
    let resolveRequest: (() => void) | undefined;
    const runtime = createRuntime(createSessionReviewRawText());
    runtime.aiFacade.executeAiTask = vi.fn(
      (): Promise<AiProviderTransportResult> =>
        new Promise(resolve => {
          resolveRequest = () =>
            resolve({
              rawText: createSessionReviewRawText(),
            });
        })
    );
    const service = new InterviewReplayService({ facade, ai: runtime });
    await service.selectSession('session-1');

    const pending = service.generateInterviewerSessionReviewWithMissing(
      'session-1',
      'generating_session'
    );
    await vi.waitFor(() => expect(resolveRequest).toBeTypeOf('function'));
    service.cancelReviewGeneration(undefined, 'interviewer');
    resolveRequest?.();
    await pending;

    expect(
      service.getViewState().selectedSession?.metadata.interviewerReview
    ).toBeUndefined();
    expect(service.getViewState().reviewStatus).toBe('idle');
  });

  it('clears stale interviewer session generating state when cancel arrives after transport ended', async () => {
    const facade = createReplayFacadeMock({
      rawSession: {
        ...session,
        metadata: {
          interviewerReview: {
            version: 2,
            status: 'generating',
            assessedCardIds: ['card-1'],
            unassessedCardIds: [],
          },
        },
      },
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
    });
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createSessionReviewRawText()),
    });
    await service.selectSession('session-1');
    const selectedSession = service.getViewState().selectedSession;
    if (!selectedSession) throw new Error('selected_session_missing');
    selectedSession.metadata.interviewerReview = {
      version: 2,
      status: 'generating',
      assessedCardIds: ['card-1'],
      unassessedCardIds: [],
    };
    vi.mocked(facade.updateSession).mockClear();

    service.cancelReviewGeneration(undefined, 'interviewer');

    expect(
      service.getViewState().selectedSession?.metadata.interviewerReview
    ).toMatchObject({
      status: 'error',
      error: { code: 'generation_interrupted' },
    });
    expect(facade.updateSession).not.toHaveBeenCalled();
  });

  it('preserves latest session metadata when interviewer session review finishes', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: createReadyAssessment(),
        },
      },
      onAfterUpdateSession: ({ callIndex, currentSession }) => {
        if (callIndex !== 1) {
          return undefined;
        }
        return {
          ...currentSession,
          metadata: {
            ...(currentSession.metadata ?? {}),
            externalMetadata: 'kept',
          },
        };
      },
    });
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createSessionReviewRawText()),
    });
    await service.selectSession('session-1');

    await service.generateInterviewerSessionReview('session-1');

    expect(facade.updateSession).toHaveBeenLastCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          externalMetadata: 'kept',
          interviewerReview: expect.objectContaining({
            status: 'ready',
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'interviewer-session-review:session:session-1',
      }
    );
  });

  it.each(['ready', 'confirmed'] as const)(
    'confirms %s next question draft from source card metadata',
    async status => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          nextQuestionDraft: {
            draftId: 'next-card-1-100',
            status,
            sourceCardId: 'card-1',
            questionText: 'useMemo 和 React.memo 有什么区别？',
            referenceAnswer: {
              summary: '一个缓存值，一个缓存组件渲染',
              keyPoints: ['useMemo', 'React.memo'],
              explanation: '适用对象不同',
            },
            rationale: '继续考察性能优化边界',
            evaluationFocus: ['概念边界', '适用场景'],
            difficulty: 'intermediate',
            createdAt: 100,
            updatedAt: 100,
          },
        },
      },
    });
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createAssessmentRawText()),
    });
    await service.selectSession('session-1');

    const created = await service.confirmNextQuestionDraft(
      'session-1',
      'card-1'
    );

    expect(created?.questionText).toBe('useMemo 和 React.memo 有什么区别？');
    expect(facade.upsertCard).toHaveBeenCalledWith(
      expect.objectContaining({
        cardId: 'next-next-card-1-100',
        questionText: 'useMemo 和 React.memo 有什么区别？',
        summary: '一个缓存值，一个缓存组件渲染',
        keyPoints: ['useMemo', 'React.memo'],
        explanation: '适用对象不同',
        metadata: {
          sourceDraftId: 'next-card-1-100',
          sourceCardId: 'card-1',
          rationale: '继续考察性能优化边界',
          evaluationFocus: ['概念边界', '适用场景'],
          difficulty: 'intermediate',
        },
      })
    );
    expect(facade.updateCard).toHaveBeenLastCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          nextQuestionDraft: expect.objectContaining({
            status: 'confirmed',
            confirmedCardId: 'next-next-card-1-100',
            questionText: 'useMemo 和 React.memo 有什么区别？',
            referenceAnswer: {
              summary: '一个缓存值，一个缓存组件渲染',
              keyPoints: ['useMemo', 'React.memo'],
              explanation: '适用对象不同',
            },
          }),
        }),
      })
    );
    }
  );

  it('returns the confirmed target outside the current page without overwriting it', async () => {
    const targetCard: InterviewCard = {
      cardId: 'next-next-card-1-100',
      interviewId: 'session-1',
      questionText: '已经创建的下一题',
      answerText: '用户已经填写的回答',
      createdAt: 100,
    };
    const sourceCard: InterviewCard = {
      ...card,
      metadata: {
        ...card.metadata,
        nextQuestionDraft: {
          draftId: 'next-card-1-100',
          status: 'confirmed',
          sourceCardId: 'card-1',
          confirmedCardId: targetCard.cardId,
          questionText: '原草稿题目',
          referenceAnswer: {
            summary: '原草稿摘要',
            keyPoints: ['原草稿要点'],
            explanation: '原草稿解释',
          },
          createdAt: 100,
          updatedAt: 100,
        },
      },
    };
    const facade = createReplayFacadeMock({ rawCard: sourceCard });
    vi.mocked(facade.listCardsLite).mockResolvedValue([sourceCard]);
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([
      sourceCard,
      targetCard,
    ]);
    vi.mocked(facade.countCards).mockResolvedValue(2);
    const service = new InterviewReplayService({
      facade,
      ai: createRuntime(createAssessmentRawText()),
    });
    await service.selectSession('session-1');

    const confirmed = await service.confirmNextQuestionDraft(
      'session-1',
      'card-1'
    );

    expect(confirmed).toMatchObject({
      cardId: targetCard.cardId,
      questionText: targetCard.questionText,
    });
    expect(facade.upsertCard).not.toHaveBeenCalled();
  });

  it('creates only one card when the same next-question draft is confirmed concurrently', async () => {
    const facade = createReplayFacadeMock({
      rawCard: {
        ...card,
        metadata: {
          ...card.metadata,
          nextQuestionDraft: {
            draftId: 'next-card-1-100',
            status: 'ready',
            sourceCardId: 'card-1',
            questionText: 'useMemo 和 React.memo 有什么区别？',
            referenceAnswer: {
              summary: '一个缓存值，一个缓存组件渲染',
              keyPoints: ['useMemo', 'React.memo'],
              explanation: '适用对象不同',
            },
            rationale: '继续考察性能优化边界',
            createdAt: 100,
            updatedAt: 100,
          },
        },
      },
    });
    const service = new InterviewReplayService({ facade });
    await service.selectSession('session-1');
    let releaseCreate: (() => void) | undefined;
    vi.mocked(facade.upsertCard).mockImplementation(
      input =>
        new Promise(resolve => {
          releaseCreate = () => resolve(input);
        })
    );

    const first = service.confirmNextQuestionDraft('session-1', 'card-1');
    await vi.waitFor(() => expect(facade.upsertCard).toHaveBeenCalledTimes(1));
    const second = service.confirmNextQuestionDraft('session-1', 'card-1');

    expect(facade.upsertCard).toHaveBeenCalledTimes(1);
    releaseCreate?.();
    const [firstResult, secondResult] = await Promise.all([first, second]);
    expect(firstResult?.cardId).toBe('next-next-card-1-100');
    expect(secondResult).toBeNull();
  });
});
