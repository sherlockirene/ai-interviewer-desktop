import { describe, expect, it, vi } from 'vitest';

import { InterviewReplayService } from '../core/facade/InterviewReplayService';
import type { InterviewReplayFacade } from 'renderer/facade/domain/InterviewReplayFacade';
import type { ReplayAiRuntime } from '../core/ai/replayAiRuntime';
import type { AiQuestionInput } from 'lib/ai/types';
import { resolveCardReviewInputHash } from '../review/reviewInput';
import { buildReviewScoreProfile } from '../scoring';

const COMPLETE_REVIEW_DIMENSIONS = {
  relevance: { score: 75, evidence: '回答围绕问题核心。' },
  reliability: { score: 70, evidence: '方向合理但边界不足。' },
  coverage: { score: 70, evidence: '覆盖了主要步骤。' },
  substantiation: { score: 65, evidence: '给出了基本依据。' },
  clarity: { score: 80, evidence: '表达结构清楚。' },
};

const createReadyV2TestReview = (
  /** 与当前题目和回答匹配的单卡输入哈希。 */ inputHash: string,
  /** 当前测试关注的复盘字段覆盖。 */ overrides: Record<string, unknown> = {}
) => ({
  version: 2 as const,
  status: 'ready' as const,
  inputHash,
  inputCompleteness: 'with_candidate_answer' as const,
  intent: '考察分析能力',
  expectedCapabilities: ['结构化表达'],
  dimensions: COMPLETE_REVIEW_DIMENSIONS,
  overall: { summary: '方向正确，但仍需补齐边界。' },
  reviewFocus: '补齐边界和证据',
  priority: 'medium' as const,
  scoreProfile: buildReviewScoreProfile(COMPLETE_REVIEW_DIMENSIONS),
  scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
  insightCompleteness: { completed: 5, expected: 26, ratio: 5 / 26 },
  ...overrides,
});

const adaptLegacyReviewTestOutput = async (
  /** 旧集成测试提供的 AI mock。 */
  generate: NonNullable<ReplayAiRuntime['aiFacade']['executeAiTask']>,
  /** 当前共享 AI 请求输入。 */
  input: Parameters<
    NonNullable<ReplayAiRuntime['aiFacade']['executeAiTask']>
  >[0]
) => {
  const result = await generate(input);
  if (!result.rawText) return result;
  if (typeof input === 'string') return result;
  const requestInput = input as AiQuestionInput;
  try {
    const parsed = JSON.parse(result.rawText) as Record<string, unknown>;
    if (requestInput.requestMeta?.taskType === 'replay-card-review') {
      const request = JSON.parse(requestInput.question) as {
        candidateAnswerText?: string;
      };
      if (
        request.candidateAnswerText &&
        request.candidateAnswerText !== '未提供' &&
        !parsed.dimensions
      ) {
        return {
          ...result,
          rawText: JSON.stringify({
            ...parsed,
            dimensions: COMPLETE_REVIEW_DIMENSIONS,
            overall: { summary: '回答方向正确，但仍需补齐边界。' },
          }),
        };
      }
    }
    if (
      requestInput.requestMeta?.taskType === 'replay-session-review' &&
      ('capabilityThemes' in parsed || 'strengths' in parsed || 'weaknesses' in parsed)
    ) {
      return {
        ...result,
        rawText: JSON.stringify({
          overallSummary: parsed.overallSummary ?? '整轮复盘摘要',
          trendExplanation: '只描述本轮题目之间的变化。',
          stableStrengths: parsed.strengths ?? [],
          recurringGaps: parsed.weaknesses ?? [],
          dimensionInsights: {},
          priorityCardExplanations: [],
          studyPhases: [],
        }),
      };
    }
  } catch {
    return result;
  }
  return result;
};

const createReplayFacadeMock = (): InterviewReplayFacade => ({
  listSessions: vi.fn().mockResolvedValue([]),
  countSessions: vi.fn().mockResolvedValue(0),
  getSession: vi.fn().mockResolvedValue(null),
  upsertSession: vi.fn(),
  updateSession: vi.fn(),
  deleteSession: vi.fn(),
  listCardsLite: vi.fn().mockResolvedValue([]),
  listFullCardsForExport: vi.fn().mockResolvedValue([]),
  getCardDetail: vi.fn(),
  upsertCard: vi.fn(),
  updateCard: vi.fn(async (interviewId, cardId, patch) => ({
    cardId,
    interviewId,
    questionText: '解释 useMemo',
    createdAt: 1,
    ...patch,
  })),
  deleteCard: vi.fn(),
  countCards: vi.fn().mockResolvedValue(0),
});

  const createAiRuntime = (
  executeAiTask: NonNullable<
    ReplayAiRuntime['aiFacade']['executeAiTask']
  > =
    vi.fn(async input => ({
      rawText: JSON.stringify({
        intent: '考察缓存边界',
        expectedCapabilities: ['React'],
        reviewFocus: '复习缓存失效',
        priority: 'high',
      }),
      answer: {
        summary: '',
        keyPoints: [],
        explanation: '',
      },
      requestMeta: input.requestMeta,
    }))
): ReplayAiRuntime => ({
  aiFacade: {
    executeAiTask: input =>
      adaptLegacyReviewTestOutput(executeAiTask, input),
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

const setupSelectedSession = async (
  service: InterviewReplayService,
  facade: InterviewReplayFacade,
  cards: Array<{
    cardId: string;
    questionText: string;
    createdAt: number;
    metadata?: Record<string, unknown>;
  }> = [
    {
      cardId: 'card-1',
      questionText: '解释 useMemo',
      createdAt: 1,
      metadata: { candidateAnswerText: '实际回答' },
    },
  ]
) => {
  vi.mocked(facade.getSession).mockResolvedValue({
    id: 'session-1',
    title: 'Session',
    description: '',
    interviewer: '',
    startedAt: 1,
    endedAt: null,
    tags: [],
    metadata: {},
  });
  vi.mocked(facade.listCardsLite).mockResolvedValue(
    cards.map(card => ({
      ...card,
      interviewId: 'session-1',
    }))
  );
  vi.mocked(facade.listFullCardsForExport).mockResolvedValue(
    cards.map(card => ({
      ...card,
      interviewId: 'session-1',
    }))
  );
  vi.mocked(facade.countCards).mockResolvedValue(cards.length);
  await service.selectSession('session-1');
};

describe('InterviewReplayService review', () => {
  it('updates candidate answer text in card metadata', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q',
      createdAt: 1,
      metadata: { candidateAnswerText: '实际回答' },
    });
    const service = new InterviewReplayService({ facade });

    await service.updateCandidateAnswer('session-1', 'card-1', '实际回答');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerText: '实际回答',
          candidateAnswerSource: 'manual',
        }),
      })
    );
  });

  it('persists candidate answer text so it can be loaded after selecting the session again', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockImplementation(
      async (interviewId, cardId, patch) => ({
        cardId,
        interviewId,
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: patch.metadata ?? {},
      })
    );
    const service = new InterviewReplayService({ facade });
    await setupSelectedSession(service, facade);

    await service.updateCandidateAnswer('session-1', 'card-1', '实际回答');
    vi.mocked(facade.listCardsLite).mockResolvedValue([
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '实际回答',
          candidateAnswerSource: 'manual',
        },
      },
    ]);
    await service.selectSession('session-1');

    expect(service.getViewState().cards[0]?.metadata).toMatchObject({
      candidateAnswerText: '实际回答',
      candidateAnswerSource: 'manual',
    });
  });

  it('delegates session review generation to review batch runner', async () => {
    const facade = createReplayFacadeMock();
    const reviewBatchRunner = {
      runSessionReview: vi.fn().mockResolvedValue(undefined),
      cancel: vi.fn(),
    };
    const service = new InterviewReplayService({
      facade,
      reviewBatchRunner,
    });

    await service.generateSessionReview('session-1');

    expect(reviewBatchRunner.runSessionReview).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-1',
        audioCards: [],
      })
    );
  });

  it('resumes session review from full cards without loading audio work again', async () => {
    const facade = createReplayFacadeMock();
    const reviewBatchRunner = {
      runSessionReview: vi.fn().mockResolvedValue(undefined),
      cancel: vi.fn(),
    };
    const service = new InterviewReplayService({ facade, reviewBatchRunner });

    await (
      service.generateSessionReview as (
        /** 当前面试会话 ID。 */ sessionId: string,
        /** 失败后需要恢复的阶段。 */ startPhase: 'reviewing_cards'
      ) => Promise<void>
    )('session-1', 'reviewing_cards');

    expect(facade.listFullCardsForExport).toHaveBeenCalledWith('session-1');
    expect(reviewBatchRunner.runSessionReview).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-1',
        startPhase: 'reviewing_cards',
        audioCards: [],
      })
    );
  });

  it('passes all persisted cards to conditional audio completion', async () => {
    const facade = createReplayFacadeMock();
    const reviewBatchRunner = {
      runSessionReview: vi.fn().mockResolvedValue(undefined),
      cancel: vi.fn(),
    };
    const service = new InterviewReplayService({ facade, reviewBatchRunner });
    await setupSelectedSession(service, facade, [
      { cardId: 'card-visible', questionText: '当前页问题', createdAt: 2 },
    ]);
    vi.mocked(facade.countCards).mockResolvedValue(2);
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([
      {
        cardId: 'card-hidden',
        interviewId: 'session-1',
        questionText: '',
        createdAt: 1,
        metadata: {},
      },
      {
        cardId: 'card-visible',
        interviewId: 'session-1',
        questionText: '当前页问题',
        createdAt: 2,
        metadata: {},
      },
    ]);
    vi.mocked(facade.updateSession).mockResolvedValue({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: 3,
      tags: [],
      metadata: {},
    });

    await service.generateSessionReview('session-1');

    expect(reviewBatchRunner.runSessionReview).toHaveBeenCalledWith(
      expect.objectContaining({
        audioCards: [
          expect.objectContaining({ cardId: 'card-hidden' }),
          expect.objectContaining({ cardId: 'card-visible' }),
        ],
      })
    );
  });

  it('builds review coverage from every persisted card including offscreen text gaps', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([
      {
        cardId: 'visible-ready',
        interviewId: 'session-1',
        questionText: '已有问题',
        createdAt: 2,
        metadata: {
          candidateAnswerText: '已有回答',
          review: { version: 1, status: 'ready' },
        },
      },
      {
        cardId: 'offscreen-missing-answer',
        interviewId: 'session-1',
        questionText: '分页外问题',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '',
          review: { version: 1, status: 'ready' },
        },
      },
    ]);
    const service = new InterviewReplayService({ facade });

    const decision = await (
      service as typeof service & {
        resolveSessionReviewCoverage: (
          /** 当前会话 ID。 */ sessionId: string,
          /** 当前复盘模式。 */ mode: 'interviewee'
        ) => Promise<{
          /** 缺少回答文本的卡片数量。 */
          missingCandidateAnswerTextCount: number;
          /** 是否需要展示确认框。 */
          shouldConfirm: boolean;
          /** 参与统计的卡片总数。 */
          totalCount: number;
        }>;
      }
    ).resolveSessionReviewCoverage('session-1', 'interviewee');

    expect(facade.listFullCardsForExport).toHaveBeenCalledWith('session-1');
    expect(decision).toMatchObject({
      totalCount: 2,
      missingCandidateAnswerTextCount: 1,
      shouldConfirm: true,
    });
  });

  it('does not offer direct session generation for a ready card whose review input is stale', async () => {
    const facade = createReplayFacadeMock();
    const staleInputHash = await resolveCardReviewInputHash({
      questionText: 'Q1',
      referenceAnswerText: '',
      candidateAnswerText: '旧回答',
    });
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([
      {
        cardId: 'card-stale',
        interviewId: 'session-1',
        questionText: 'Q1',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '新回答',
          review: createReadyV2TestReview(staleInputHash),
        },
      },
    ]);
    const service = new InterviewReplayService({ facade });

    const decision = await service.resolveSessionReviewCoverage(
      'session-1',
      'interviewee'
    );

    expect(decision).toMatchObject({
      readyCount: 0,
      missingCount: 1,
      canGenerateDirectly: false,
      recommendedAction: 'complete_missing_required',
    });
  });

  it('generates one card review through configured replay AI runtime', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockImplementation(
      async (interviewId, cardId, patch) => ({
        cardId,
        interviewId,
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: patch.metadata,
      })
    );
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(),
    });

    await setupSelectedSession(service, facade);
    await service.generateCardReview('session-1', 'card-1');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'ready',
            intent: '考察缓存边界',
            priority: 'high',
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'replay-card-review:session:session-1:card:card-1',
      }
    );
  });

  it('uses loaded card detail as reference answer when generating a card review', async () => {
    const facade = createReplayFacadeMock();
    let reviewPrompt = '';
    const executeAiTask = vi.fn(async input => {
      reviewPrompt = input.question;
      return {
        rawText: JSON.stringify({
          intent: '考察技术用途',
          expectedCapabilities: ['架构理解'],
          reviewFocus: '复习应用场景',
          priority: 'medium',
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    vi.mocked(facade.getCardDetail!).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      summary: '降低内存消耗',
      keyPoints: ['高负载数据处理', '提升性能'],
      explanation: '通过精细控制和优化实现内存节约。',
      metadata: {
        candidateAnswerText: '用于大量数据和内存敏感场景。',
      },
    });
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [{ cardId: 'card-1', questionText: '解释 useMemo', createdAt: 1 }]);

    await service.generateCardReview('session-1', 'card-1');

    const payload = JSON.parse(reviewPrompt);
    expect(payload.referenceAnswer).toMatchObject({
      summary: '降低内存消耗',
      keyPoints: ['高负载数据处理', '提升性能'],
      explanation: '通过精细控制和优化实现内存节约。',
    });
    expect(payload.candidateAnswerText).toBe('用于大量数据和内存敏感场景。');
  });

  it('exposes card review generating and ready metadata in local state without waiting for a full persisted card echo', async () => {
    const facade = createReplayFacadeMock();
    let resolveAi: (() => void) | undefined;
    const executeAiTask = vi.fn(
      async (input: Parameters<NonNullable<ReplayAiRuntime['aiFacade']['executeAiTask']>>[0]) => {
        await new Promise<void>(resolve => {
          resolveAi = resolve;
        });
        return {
          rawText: JSON.stringify({
            intent: '考察缓存边界',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存失效',
            priority: 'high',
          }),
          answer: { summary: '', keyPoints: [], explanation: '' },
          requestMeta:
            typeof input === 'string' ? undefined : input.requestMeta,
        };
      }
    );
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade);

    const pending = service.generateCardReview('session-1', 'card-1');

    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'generating',
    });

    while (!resolveAi) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    resolveAi?.();
    await pending;

    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'ready',
      intent: '考察缓存边界',
      priority: 'high',
    });
  });

  it('cancels a directly generated card review by its card scope', async () => {
    const facade = createReplayFacadeMock();
    let resolveRequest: (() => void) | undefined;
    const executeAiTask: NonNullable<
      ReplayAiRuntime['aiFacade']['executeAiTask']
    > = async () =>
      await new Promise(resolve => {
            resolveRequest = () =>
              resolve({
                rawText: JSON.stringify({
                  intent: '不会落库的迟到复盘',
                  expectedCapabilities: ['React'],
                  reviewFocus: '取消后不得覆盖',
                  priority: 'high',
                }),
              });
          });
    const runtime = createAiRuntime(executeAiTask);
    const service = new InterviewReplayService({ facade, ai: runtime });
    await setupSelectedSession(service, facade);

    const pending = service.generateCardReview('session-1', 'card-1');
    while (!resolveRequest) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    const cancelCardReviewGeneration = (
      service as InterviewReplayService & {
        cancelCardReviewGeneration?: (cardId: string) => void;
      }
    ).cancelCardReviewGeneration;
    expect(cancelCardReviewGeneration).toBeTypeOf('function');
    cancelCardReviewGeneration?.call(service, 'card-1');
    expect(runtime.aiFacade.cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: 'replay-card-review:session:session-1:card:card-1' }
    );

    resolveRequest?.();
    await pending;
    expect(service.getViewState().cards[0]?.metadata?.review).toBeUndefined();
  });

  it('AI 失败且错误状态写回失败时，单卡复盘也会离开 generating', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateCard).mockImplementation(
      async (interviewId, cardId, patch) => {
        const review = patch.metadata?.review;
        if (
          typeof review === 'object' &&
          review !== null &&
          (review as { status?: unknown }).status === 'error'
        ) {
          throw new Error('persist failed');
        }
        return {
          cardId,
          interviewId,
          questionText: '解释 useMemo',
          createdAt: 1,
          metadata: patch.metadata,
        };
      }
    );
    const executeAiTask: NonNullable<
      ReplayAiRuntime['aiFacade']['executeAiTask']
    > = vi.fn(async () => {
      throw new Error('provider timeout');
    });
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade);

    await expect(
      service.generateCardReview('session-1', 'card-1')
    ).rejects.toThrow('persist failed');

    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'error',
      error: {
        retryable: true,
      },
    });
  });

  it('超时中止但已有有效复盘字段时，单卡仍展示可用的 partial 结果', async () => {
    const facade = createReplayFacadeMock();
    const partialRawText =
      '{"intent":"考察系统性思考","expectedCapabilities":["指标设计"],"dimensions":{"relevance":{"score":95,"evidence":"回答切题","detail":{"strength":"结论相关"}}},"overall":{"summary":"方向正确但缺少指标"},"reviewFocus":"补充关键指标';
    const executeAiTask: NonNullable<
      ReplayAiRuntime['aiFacade']['executeAiTask']
    > = vi.fn(async () => {
      throw {
        code: 'timeout',
        reason: 'timeout',
        __aiTimeout: true,
        timeoutPhase: 'total',
        cancelReason: 'timeout',
        streamDebug: {
          accumulatedContent: partialRawText,
        },
      };
    });
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: { candidateAnswerText: '可以缓存计算结果。' },
      },
    ]);

    await service.generateCardReview('session-1', 'card-1');

    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'ready',
      intent: '考察系统性思考',
      expectedCapabilities: ['指标设计'],
      dimensions: {
        relevance: {
          score: 95,
          evidence: '回答切题',
        },
      },
      overall: { summary: '方向正确但缺少指标' },
    });
    expect(facade.updateCard).toHaveBeenCalledTimes(1);
  });

  it('force regenerates an unchanged ready card review and exposes generating state', async () => {
    const facade = createReplayFacadeMock();
    const inputHash = await resolveCardReviewInputHash({
      questionText: '解释 useMemo',
      referenceAnswerText: '',
      candidateAnswerText: '实际回答',
    });
    let resolveAi: (() => void) | undefined;
    const executeAiTask = vi.fn(async input => {
      await new Promise<void>(resolve => {
        resolveAi = resolve;
      });
      return {
        rawText: JSON.stringify({
          intent: '重新考察缓存边界',
          expectedCapabilities: ['React'],
          reviewFocus: '重新复习缓存失效',
          priority: 'medium',
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '实际回答',
          review: {
            version: 1,
            status: 'ready',
            inputHash,
            inputCompleteness: 'question_only',
            intent: '已有复盘',
            expectedCapabilities: ['React'],
            reviewFocus: '已有重点',
            priority: 'high',
          },
        },
      },
    ]);

    const pending = service.generateCardReview('session-1', 'card-1', {
      force: true,
    });

    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'generating',
      inputHash: 'pending:card-1',
    });

    while (!resolveAi) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    expect(executeAiTask).toHaveBeenCalledTimes(1);
    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'generating',
      inputHash,
    });
    resolveAi?.();
    await pending;

    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'ready',
      intent: '重新考察缓存边界',
      priority: 'medium',
    });
  });

  it('aggregates card reviews generated in the same session-review run', async () => {
    const facade = createReplayFacadeMock();
    let sessionReviewPrompt = '';
    const executeAiTask = vi.fn(async input => {
      if (input.requestMeta?.taskType === 'replay-session-review') {
        sessionReviewPrompt = input.question;
        return {
          rawText: JSON.stringify({
            overallSummary: '整场复盘摘要',
            capabilityThemes: ['React'],
            strengths: [],
            weaknesses: ['边界不足'],
            priorityCards: [],
            nextStudyPlan: ['复习缓存边界'],
          }),
          answer: { summary: '', keyPoints: [], explanation: '' },
          requestMeta: input.requestMeta,
        };
      }
      return {
        rawText: JSON.stringify({
          intent: `考察${input.requestMeta?.scopeKey ?? ''}`,
          expectedCapabilities: ['React'],
          reviewFocus: '复习缓存边界',
          priority: 'high',
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    vi.mocked(facade.updateSession).mockImplementation(async (_sessionId, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: 'Q1',
        createdAt: 1,
        metadata: { candidateAnswerText: '回答一' },
      },
      {
        cardId: 'card-2',
        questionText: 'Q2',
        createdAt: 2,
        metadata: { candidateAnswerText: '回答二' },
      },
    ]);
    /** 模拟数据库中的完整卡片集合，确保整轮聚合只能读取已持久化结果。 */
    const persistedCards = [
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Q1',
        createdAt: 1,
        metadata: { candidateAnswerText: '回答一' } as Record<string, unknown>,
      },
      {
        cardId: 'card-2',
        interviewId: 'session-1',
        questionText: 'Q2',
        createdAt: 2,
        metadata: { candidateAnswerText: '回答二' } as Record<string, unknown>,
      },
    ];
    vi.mocked(facade.listFullCardsForExport).mockImplementation(async () =>
      persistedCards.map(card => ({ ...card, metadata: { ...card.metadata } }))
    );
    vi.mocked(facade.updateCard).mockImplementation(
      async (_sessionId, cardId, patch) => {
        /** 当前写入目标，用于模拟持久层按卡片 ID 合并补丁。 */
        const target = persistedCards.find(card => card.cardId === cardId);
        if (!target) throw new Error(`missing persisted card: ${cardId}`);
        Object.assign(target, patch, {
          metadata: patch.metadata
            ? { ...target.metadata, ...patch.metadata }
            : target.metadata,
        });
        return { ...target, metadata: { ...target.metadata } };
      }
    );

    await service.generateSessionReview('session-1');

    expect(sessionReviewPrompt).toContain('"evidenceId":"Q1"');
    expect(sessionReviewPrompt).toContain('"evidenceId":"Q2"');
    expect(sessionReviewPrompt).not.toContain('card-1');
    expect(sessionReviewPrompt).not.toContain('card-2');
    expect(sessionReviewPrompt).not.toContain('已复盘卡片：[]');
    expect(service.getViewState().selectedSession?.metadata.review).toMatchObject({
      status: 'ready',
      result: expect.objectContaining({
        contractVersion: 2,
        report: expect.objectContaining({
          narrative: expect.objectContaining({
            overallSummary: '整场复盘摘要',
          }),
        }),
      }),
    });
    expect(service.getViewState().reviewStatus).toBe('ready');
    expect(service.getViewState().reviewProgress).toEqual({
      phase: 'generating_session',
      completed: 2,
      total: 2,
    });
  });

  it('aggregates persisted offscreen card reviews instead of only the current page', async () => {
    const facade = createReplayFacadeMock();
    const visibleInputHash = await resolveCardReviewInputHash({
      questionText: '当前页问题',
      referenceAnswerText: '',
      candidateAnswerText: '当前页回答',
    });
    const hiddenInputHash = await resolveCardReviewInputHash({
      questionText: '分页外问题',
      referenceAnswerText: '',
      candidateAnswerText: '分页外回答',
    });
    let sessionReviewPrompt = '';
    const executeAiTask = vi.fn(async input => {
      if (input.requestMeta?.taskType === 'replay-card-review') {
        throw new Error('ready card reviews must not be regenerated');
      }
      sessionReviewPrompt = input.question;
      return {
        rawText: JSON.stringify({
          overallSummary: '覆盖完整持久化会话',
          capabilityThemes: ['React'],
          strengths: [],
          weaknesses: [],
          priorityCards: [],
          nextStudyPlan: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: patch.endedAt ?? null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const visibleCard = {
      cardId: 'card-visible',
      interviewId: 'session-1',
      questionText: '当前页问题',
      createdAt: 2,
      metadata: {
        candidateAnswerText: '当前页回答',
        review: createReadyV2TestReview(visibleInputHash, {
          intent: '考察当前页能力',
          expectedCapabilities: ['React'],
          reviewFocus: '当前页复习重点',
          priority: 'medium',
        }),
      },
    } as const;
    const hiddenCard = {
      cardId: 'card-hidden',
      interviewId: 'session-1',
      questionText: '分页外问题',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '分页外回答',
        review: createReadyV2TestReview(hiddenInputHash, {
          intent: '考察分页外能力',
          expectedCapabilities: ['TypeScript'],
          reviewFocus: '分页外复习重点',
          priority: 'high',
        }),
      },
    } as const;
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [visibleCard]);
    vi.mocked(facade.countCards).mockResolvedValue(2);
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([
      hiddenCard,
      visibleCard,
    ]);

    await service.generateSessionReview('session-1');

    expect(sessionReviewPrompt).toContain('"evidenceId":"Q1"');
    expect(sessionReviewPrompt).toContain('"evidenceId":"Q2"');
    expect(sessionReviewPrompt).not.toContain('card-visible');
    expect(sessionReviewPrompt).not.toContain('card-hidden');
    expect(service.getViewState().reviewProgress).toEqual({
      phase: 'generating_session',
      completed: 2,
      total: 2,
    });
    expect(service.getViewState().cards.map(card => card.cardId)).toEqual([
      'card-visible',
    ]);
  });

  it('generates a missing offscreen card review without adding it to the current page', async () => {
    const facade = createReplayFacadeMock();
    let sessionReviewPrompt = '';
    const reviewedCardIds: string[] = [];
    const executeAiTask = vi.fn(async input => {
      if (input.requestMeta?.taskType === 'replay-card-review') {
        reviewedCardIds.push(
          input.requestMeta.scopeKey?.replace('replay-card-review:', '') ?? ''
        );
        return {
          rawText: JSON.stringify({
            intent: '考察分页外能力',
            expectedCapabilities: ['TypeScript'],
            reviewFocus: '分页外复习重点',
            priority: 'high',
          }),
          answer: { summary: '', keyPoints: [], explanation: '' },
          requestMeta: input.requestMeta,
        };
      }
      sessionReviewPrompt = input.question;
      return {
        rawText: JSON.stringify({
          overallSummary: '覆盖分页外缺失复盘',
          capabilityThemes: ['TypeScript'],
          strengths: [],
          weaknesses: [],
          priorityCards: [],
          nextStudyPlan: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: patch.endedAt ?? null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const visibleCard = {
      cardId: 'card-visible',
      interviewId: 'session-1',
      questionText: '当前页问题',
      createdAt: 2,
      metadata: {
        candidateAnswerText: '当前页回答',
        review: createReadyV2TestReview(
          await resolveCardReviewInputHash({
            questionText: '当前页问题',
            referenceAnswerText: '',
            candidateAnswerText: '当前页回答',
          }),
          {
          intent: '考察当前页能力',
          expectedCapabilities: ['React'],
          reviewFocus: '当前页复习重点',
          priority: 'medium',
          }
        ),
      },
    } as const;
    /** 模拟持久层中的完整集合，其中分页外卡片尚未生成单卡复盘。 */
    const persistedCards: Array<{
      /** 卡片唯一标识。 */
      cardId: string;
      /** 所属面试会话标识。 */
      interviewId: string;
      /** 面试问题文本。 */
      questionText: string;
      /** 卡片创建时间。 */
      createdAt: number;
      /** 卡片扩展元数据，包含可选复盘结果。 */
      metadata: Record<string, unknown>;
    }> = [
      {
        cardId: 'card-hidden',
        interviewId: 'session-1',
        questionText: '分页外问题',
        createdAt: 1,
        metadata: { candidateAnswerText: '分页外回答' },
      },
      visibleCard,
    ];
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [visibleCard]);
    vi.mocked(facade.countCards).mockResolvedValue(2);
    vi.mocked(facade.listFullCardsForExport).mockImplementation(async () =>
      persistedCards.map(card => ({ ...card, metadata: { ...card.metadata } }))
    );
    vi.mocked(facade.updateCard).mockImplementation(
      async (_sessionId, cardId, patch) => {
        /** 当前写入目标，用于验证分页外卡片直接持久化。 */
        const target = persistedCards.find(card => card.cardId === cardId);
        if (!target) throw new Error(`missing persisted card: ${cardId}`);
        Object.assign(target, patch, {
          metadata: patch.metadata
            ? { ...target.metadata, ...patch.metadata }
            : target.metadata,
        });
        return { ...target, metadata: { ...target.metadata } };
      }
    );

    await service.generateSessionReview('session-1');

    expect(reviewedCardIds).toEqual(['session:session-1:card:card-hidden']);
    expect(sessionReviewPrompt).toContain('"evidenceId":"Q1"');
    expect(sessionReviewPrompt).not.toContain('card-hidden');
    expect(service.getViewState().cards.map(card => card.cardId)).toEqual([
      'card-visible',
    ]);
  });

  it('rereads persisted cards after text completion before selecting card reviews', async () => {
    const facade = createReplayFacadeMock();
    const requestedTaskTypes: string[] = [];
    let cardReviewPrompt = '';
    const executeAiTask = vi.fn(async input => {
      requestedTaskTypes.push(input.requestMeta?.taskType ?? 'unknown');
      if (input.requestMeta?.taskType === 'replay-card-review') {
        cardReviewPrompt = input.question;
      }
      return {
        rawText:
          input.requestMeta?.taskType === 'replay-card-review'
            ? JSON.stringify({
                intent: '考察补齐后的回答',
                expectedCapabilities: ['React'],
                reviewFocus: '复习补齐后的薄弱点',
                priority: 'high',
              })
            : JSON.stringify({
                overallSummary: '使用补齐后的最新单卡复盘',
                capabilityThemes: ['React'],
                strengths: [],
                weaknesses: [],
                priorityCards: [],
                nextStudyPlan: [],
              }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    const initialCard = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: '解释 useMemo',
      createdAt: 1,
      metadata: {
        review: {
          version: 1,
          status: 'ready',
          inputCompleteness: 'question_only',
          inputHash: 'before-text-completion',
          intent: '旧复盘',
          expectedCapabilities: ['React'],
          reviewFocus: '旧重点',
          priority: 'medium',
        },
      },
    } as const;
    /** 文本补齐后持久层将旧复盘标记为 stale。 */
    const persistedCard = {
      ...initialCard,
      metadata: {
        candidateAnswerText: '补齐后的候选人回答',
        review: { ...initialCard.metadata.review, status: 'stale' },
      } as Record<string, unknown>,
    };
    let fullReadCount = 0;
    vi.mocked(facade.listFullCardsForExport).mockImplementation(async () => {
      fullReadCount += 1;
      const card = fullReadCount === 1 ? initialCard : persistedCard;
      return [{ ...card, metadata: { ...card.metadata } }];
    });
    vi.mocked(facade.updateCard).mockImplementation(
      async (_sessionId, _cardId, patch) => {
        Object.assign(persistedCard, patch, {
          metadata: patch.metadata
            ? { ...persistedCard.metadata, ...patch.metadata }
            : persistedCard.metadata,
        });
        return { ...persistedCard, metadata: { ...persistedCard.metadata } };
      }
    );
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: patch.endedAt ?? null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [initialCard]);
    fullReadCount = 0;
    vi.mocked(facade.listFullCardsForExport).mockImplementation(async () => {
      fullReadCount += 1;
      const card = fullReadCount === 1 ? initialCard : persistedCard;
      return [{ ...card, metadata: { ...card.metadata } }];
    });

    await service.generateSessionReview('session-1');

    expect(requestedTaskTypes).toEqual([
      'replay-card-review',
      'replay-session-review',
    ]);
    expect(JSON.parse(cardReviewPrompt).candidateAnswerText).toBe(
      '补齐后的候选人回答'
    );
    expect(facade.listFullCardsForExport).toHaveBeenCalledTimes(5);
  });

  it('rejects the session result when the persisted card id set changes', async () => {
    const facade = createReplayFacadeMock();
    const readyInputHash = await resolveCardReviewInputHash({
      questionText: 'Q1',
      referenceAnswerText: '',
      candidateAnswerText: '已完成回答',
    });
    const executeAiTask = vi.fn(async input => ({
      rawText: JSON.stringify({
        overallSummary: '不应保存的整轮结果',
        capabilityThemes: [],
        strengths: [],
        weaknesses: [],
        priorityCards: [],
        nextStudyPlan: [],
      }),
      answer: { summary: '', keyPoints: [], explanation: '' },
      requestMeta: input.requestMeta,
    }));
    const readyCard = {
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Q1',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '已完成回答',
        review: createReadyV2TestReview(readyInputHash, {
          intent: '已有复盘',
          expectedCapabilities: [],
          reviewFocus: '已有重点',
          priority: 'medium',
        }),
      },
    } as const;
    let fullReadCount = 0;
    vi.mocked(facade.listFullCardsForExport).mockImplementation(async () => {
      fullReadCount += 1;
      return fullReadCount === 1
        ? [readyCard]
        : [
            readyCard,
            {
              cardId: 'card-added-during-review',
              interviewId: 'session-1',
              questionText: '任务期间新增的问题',
              createdAt: 2,
              metadata: {},
            },
          ];
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: patch.endedAt ?? null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [readyCard]);
    fullReadCount = 0;
    vi.mocked(facade.listFullCardsForExport).mockImplementation(async () => {
      fullReadCount += 1;
      return fullReadCount === 1
        ? [readyCard]
        : [
            readyCard,
            {
              cardId: 'card-added-during-review',
              interviewId: 'session-1',
              questionText: '任务期间新增的问题',
              createdAt: 2,
              metadata: {},
            },
          ];
    });

    await service.generateSessionReview('session-1');

    expect(executeAiTask).not.toHaveBeenCalled();
    expect(service.getViewState()).toMatchObject({
      reviewStatus: 'error',
      errorMessage: 'session_cards_changed',
    });
  });

  it('exposes card-processing progress while the first card review is pending', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: patch.endedAt ?? null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    let resolveCardReview: (() => void) | undefined;
    const executeAiTask = vi.fn(async input => {
      if (input.requestMeta?.taskType === 'replay-card-review') {
        await new Promise<void>(resolve => {
          resolveCardReview = resolve;
        });
        return {
          rawText: JSON.stringify({
            intent: '考察边界',
            expectedCapabilities: ['React'],
            reviewFocus: '补齐边界分析',
            priority: 'high',
          }),
          answer: { summary: '', keyPoints: [], explanation: '' },
          requestMeta: input.requestMeta,
        };
      }
      return {
        rawText: JSON.stringify({
          overallSummary: '整场复盘摘要',
          capabilityThemes: ['React'],
          strengths: [],
          weaknesses: [],
          priorityCards: [],
          nextStudyPlan: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade);

    const pending = service.generateSessionReview('session-1');
    while (!resolveCardReview) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }

    expect(service.getViewState().reviewProgress?.phase).toBe(
      'reviewing_cards'
    );
    resolveCardReview();
    await pending;
  });

  it('generates a session review directly without starting missing card reviews', async () => {
    const facade = createReplayFacadeMock();
    const readyInputHash = await resolveCardReviewInputHash({
      questionText: 'Q1',
      referenceAnswerText: '',
      candidateAnswerText: '已完成回答',
    });
    const executeAiTask = vi.fn(async input => ({
      rawText: JSON.stringify({
        overallSummary: '仅基于已完成卡片的整场复盘',
        capabilityThemes: ['React'],
        strengths: [],
        weaknesses: [],
        priorityCards: [],
        nextStudyPlan: [],
      }),
      answer: { summary: '', keyPoints: [], explanation: '' },
      requestMeta: input.requestMeta,
    }));
    vi.mocked(facade.updateSession).mockImplementation(async (_sessionId, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-ready',
        questionText: 'Q1',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '已完成回答',
          review: createReadyV2TestReview(readyInputHash, {
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存',
            priority: 'high',
          }),
        },
      },
      { cardId: 'card-missing', questionText: 'Q2', createdAt: 2 },
    ]);

    await service.generateSessionReviewDirectly('session-1');

    expect(executeAiTask).toHaveBeenCalledTimes(1);
    expect(executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'replay-session-review',
        }),
      })
    );
    expect(service.getViewState()).toMatchObject({
      reviewStatus: 'ready',
      selectedSession: {
        metadata: {
          review: expect.objectContaining({
            version: 2,
            status: 'ready',
            sourceCardCount: 1,
            sourceCardIds: ['card-ready'],
          }),
        },
      },
    });
  });

  it('persists a terminal error instead of leaving direct generation in generating when the only ready card becomes stale', async () => {
    const facade = createReplayFacadeMock();
    const oldInputHash = await resolveCardReviewInputHash({
      questionText: 'Q1',
      referenceAnswerText: '',
      candidateAnswerText: '旧回答',
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-ready-but-stale',
        questionText: 'Q1',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '新回答',
          review: createReadyV2TestReview(oldInputHash),
        },
      },
    ]);

    await expect(
      service.generateSessionReviewDirectly('session-1')
    ).rejects.toThrow('candidate_session_requires_included_cards');

    expect(service.getViewState()).toMatchObject({
      reviewStatus: 'error',
      selectedSession: {
        metadata: {
          review: expect.objectContaining({
            version: 2,
            status: 'error',
          }),
        },
      },
    });
    expect(vi.mocked(facade.updateSession).mock.lastCall?.[1]).toEqual(
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({ status: 'error' }),
        }),
      })
    );
  });

  it('treats a ready review with a stale input hash as unreviewed in direct generation', async () => {
    const facade = createReplayFacadeMock();
    let sessionReviewPrompt = '';
    const executeAiTask = vi.fn(async input => {
      sessionReviewPrompt = input.question;
      return {
        rawText: JSON.stringify({
          overallSummary: '不使用过期单卡结果',
          capabilityThemes: [],
          strengths: [],
          weaknesses: [],
          priorityCards: [],
          nextStudyPlan: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-stale-hash',
        questionText: '修改后的问题',
        createdAt: 1,
        metadata: {
          review: {
            version: 1,
            status: 'ready',
            inputCompleteness: 'question_only',
            inputHash: 'hash-before-edit',
            intent: '旧意图',
            expectedCapabilities: [],
            reviewFocus: '旧重点',
            priority: 'medium',
          },
        },
      },
    ]);

    await expect(
      service.generateSessionReviewDirectly('session-1')
    ).rejects.toThrow('candidate_session_requires_included_cards');
    expect(sessionReviewPrompt).toBe('');
  });

  it('directly aggregates ready reviews from persisted offscreen cards', async () => {
    const facade = createReplayFacadeMock();
    const visibleInputHash = await resolveCardReviewInputHash({
      questionText: '当前页问题',
      referenceAnswerText: '',
      candidateAnswerText: '当前页回答',
    });
    const hiddenInputHash = await resolveCardReviewInputHash({
      questionText: '分页外问题',
      referenceAnswerText: '',
      candidateAnswerText: '分页外回答',
    });
    let sessionReviewPrompt = '';
    const executeAiTask = vi.fn(async input => {
      sessionReviewPrompt = input.question;
      return {
        rawText: JSON.stringify({
          overallSummary: '直接聚合完整会话',
          capabilityThemes: [],
          strengths: [],
          weaknesses: [],
          priorityCards: [],
          nextStudyPlan: [],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const visibleCard = {
      cardId: 'card-visible',
      interviewId: 'session-1',
      questionText: '当前页问题',
      createdAt: 2,
      metadata: {
        candidateAnswerText: '当前页回答',
        review: createReadyV2TestReview(visibleInputHash, {
          intent: '当前页意图',
          expectedCapabilities: [],
          reviewFocus: '当前页重点',
          priority: 'medium',
        }),
      },
    } as const;
    const hiddenCard = {
      cardId: 'card-hidden',
      interviewId: 'session-1',
      questionText: '分页外问题',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '分页外回答',
        review: createReadyV2TestReview(hiddenInputHash, {
          intent: '分页外意图',
          expectedCapabilities: [],
          reviewFocus: '分页外重点',
          priority: 'high',
        }),
      },
    } as const;
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [visibleCard]);
    vi.mocked(facade.listFullCardsForExport).mockResolvedValue([
      hiddenCard,
      visibleCard,
    ]);

    await service.generateSessionReviewDirectly('session-1');

    expect(executeAiTask).toHaveBeenCalledTimes(1);
    expect(sessionReviewPrompt).toContain('"evidenceId":"Q1"');
    expect(sessionReviewPrompt).toContain('"evidenceId":"Q2"');
    expect(sessionReviewPrompt).not.toContain('card-visible');
    expect(sessionReviewPrompt).not.toContain('card-hidden');
    expect(service.getViewState().reviewProgress).toEqual({
      phase: 'generating_session',
      completed: 2,
      total: 2,
    });
  });

  it('cancels the active direct session-review AI request by its scope key', async () => {
    const facade = createReplayFacadeMock();
    const readyInputHash = await resolveCardReviewInputHash({
      questionText: 'Q1',
      referenceAnswerText: '',
      candidateAnswerText: '已完成回答',
    });
    let resolveRequest: (() => void) | undefined;
    const executeAiTask: ReplayAiRuntime['aiFacade']['executeAiTask'] =
      async () =>
        await new Promise(resolve => {
          resolveRequest = () =>
            resolve({
              rawText: JSON.stringify({
                overallSummary: '已取消前的结果',
                capabilityThemes: [],
                strengths: [],
                weaknesses: [],
                priorityCards: [],
                nextStudyPlan: [],
              }),
            });
        })
      ;
    const runtime = createAiRuntime(executeAiTask);
    vi.mocked(facade.updateSession).mockImplementation(async (_sessionId, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: patch.endedAt ?? null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({ facade, ai: runtime });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-ready',
        questionText: 'Q1',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '已完成回答',
          review: createReadyV2TestReview(readyInputHash, {
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存',
            priority: 'high',
          }),
        },
      },
    ]);

    const pending = service.generateSessionReviewDirectly('session-1');
    while (!resolveRequest) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    expect(service.getViewState().selectedSession?.metadata.review).toMatchObject({
      version: 2,
      status: 'generating',
      sourceCardCount: 1,
    });
    service.cancelReviewGeneration(undefined, 'interviewee');

    expect(runtime.aiFacade.cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: 'replay-session-review:session:session-1' }
    );

    resolveRequest();
    await pending;

    expect(
      service.getViewState().selectedSession?.metadata.review
    ).toBeUndefined();
  });

  it('cancels the active card-review AI request while completing missing cards', async () => {
    const facade = createReplayFacadeMock();
    let resolveRequest: (() => void) | undefined;
    const executeAiTask: ReplayAiRuntime['aiFacade']['executeAiTask'] =
      async () =>
        await new Promise(resolve => {
          resolveRequest = () =>
            resolve({
              rawText: JSON.stringify({
                intent: '考察缓存边界',
                expectedCapabilities: ['React'],
                reviewFocus: '复习缓存',
                priority: 'high',
              }),
            });
        })
      ;
    const runtime = createAiRuntime(executeAiTask);
    vi.mocked(facade.updateSession).mockImplementation(async (_sessionId, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: patch.endedAt ?? null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({ facade, ai: runtime });
    await setupSelectedSession(service, facade, [
      { cardId: 'card-missing', questionText: 'Q1', createdAt: 1, metadata: { candidateAnswerText: '实际回答' } },
    ]);

    const pending = service.generateSessionReview('session-1');
    while (!resolveRequest) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    service.cancelReviewGeneration(undefined, 'interviewee');

    expect(runtime.aiFacade.cancelAiTask).toHaveBeenCalledWith(
      'user_interrupt',
      { scopeKey: 'replay-card-review:session:session-1:card:card-missing' }
    );

    resolveRequest();
    await pending;
  });

  it('does not regenerate ready card reviews when running session review', async () => {
    const facade = createReplayFacadeMock();
    const firstInputHash = await resolveCardReviewInputHash({
      questionText: 'Q1',
      referenceAnswerText: '',
      candidateAnswerText: '回答一',
    });
    const secondInputHash = await resolveCardReviewInputHash({
      questionText: 'Q2',
      referenceAnswerText: '',
      candidateAnswerText: '回答二',
    });
    const executeAiTask = vi.fn(async input => {
      if (input.requestMeta?.taskType === 'replay-card-review') {
        throw new Error('card review should not be regenerated');
      }
      return {
        rawText: JSON.stringify({
          overallSummary: '整场复盘摘要',
          capabilityThemes: ['React'],
          strengths: [],
          weaknesses: [],
          priorityCards: [],
          nextStudyPlan: ['复习已完成卡片'],
        }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    vi.mocked(facade.updateSession).mockImplementation(async (_sessionId, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: 'Q1',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '回答一',
          review: createReadyV2TestReview(firstInputHash, {
            intent: '考察状态管理',
            expectedCapabilities: ['React'],
            reviewFocus: '复习状态边界',
            priority: 'medium',
          }),
        },
      },
      {
        cardId: 'card-2',
        questionText: 'Q2',
        createdAt: 2,
        metadata: {
          candidateAnswerText: '回答二',
          review: createReadyV2TestReview(secondInputHash, {
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存边界',
            priority: 'high',
          }),
        },
      },
    ]);

    await service.generateSessionReview('session-1');

    expect(executeAiTask).toHaveBeenCalledTimes(1);
    expect(executeAiTask).toHaveBeenCalledWith(
      expect.objectContaining({
        requestMeta: expect.objectContaining({
          taskType: 'replay-session-review',
        }),
      })
    );
  });

  it('regenerates a ready card review when its persisted input hash is stale', async () => {
    const facade = createReplayFacadeMock();
    const requestedTaskTypes: string[] = [];
    const executeAiTask = vi.fn(async input => {
      requestedTaskTypes.push(input.requestMeta?.taskType ?? 'unknown');
      return {
        rawText:
          input.requestMeta?.taskType === 'replay-card-review'
            ? JSON.stringify({
                intent: '重新考察最新输入',
                expectedCapabilities: ['React'],
                reviewFocus: '复习最新回答暴露的问题',
                priority: 'high',
              })
            : JSON.stringify({
                overallSummary: '使用最新复盘',
                capabilityThemes: ['React'],
                strengths: [],
                weaknesses: [],
                priorityCards: [],
                nextStudyPlan: [],
              }),
        answer: { summary: '', keyPoints: [], explanation: '' },
        requestMeta: input.requestMeta,
      };
    });
    /** 模拟状态为 ready、但输入哈希仍对应旧文本的持久化卡片。 */
    const persistedCard = {
      cardId: 'card-stale-hash',
      interviewId: 'session-1',
      questionText: '已经修改的问题',
      createdAt: 1,
      metadata: {
        candidateAnswerText: '最新回答',
        review: {
          version: 1,
          status: 'ready',
          inputCompleteness: 'question_only',
          inputHash: 'hash-before-question-edit',
          intent: '旧复盘',
          expectedCapabilities: ['React'],
          reviewFocus: '旧重点',
          priority: 'medium',
        },
      } as Record<string, unknown>,
    };
    vi.mocked(facade.updateSession).mockImplementation(
      async (_sessionId, patch) => ({
        id: 'session-1',
        title: 'Session',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: patch.endedAt ?? null,
        tags: [],
        metadata: patch.metadata ?? {},
      })
    );
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [persistedCard]);
    vi.mocked(facade.listFullCardsForExport).mockImplementation(async () => [
      { ...persistedCard, metadata: { ...persistedCard.metadata } },
    ]);
    vi.mocked(facade.updateCard).mockImplementation(
      async (_sessionId, _cardId, patch) => {
        Object.assign(persistedCard, patch, {
          metadata: patch.metadata
            ? { ...persistedCard.metadata, ...patch.metadata }
            : persistedCard.metadata,
        });
        return { ...persistedCard, metadata: { ...persistedCard.metadata } };
      }
    );

    await service.generateSessionReview('session-1');

    expect(requestedTaskTypes).toEqual([
      'replay-card-review',
      'replay-session-review',
    ]);
  });

  it('freezes an open session before generating session review', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateSession).mockImplementation(async (_sessionId, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: patch.endedAt ?? null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(
        vi.fn(async input => ({
          rawText: JSON.stringify({
            overallSummary: '整场复盘摘要',
            capabilityThemes: [],
            strengths: [],
            weaknesses: [],
            priorityCards: [],
            nextStudyPlan: [],
          }),
          answer: { summary: '', keyPoints: [], explanation: '' },
          requestMeta: input.requestMeta,
        }))
      ),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: 'Q1',
        createdAt: 1,
        metadata: {
          review: {
            version: 1,
            status: 'ready',
            inputCompleteness: 'with_reference',
            inputHash: 'hash-1',
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存边界',
            priority: 'medium',
          },
        },
      },
    ]);

    await service.generateSessionReview('session-1');

    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        endedAt: expect.any(Number),
      })
    );
  });

  it('does not enter generating or call AI when card review input hash is unchanged', async () => {
    const facade = createReplayFacadeMock();
    const executeAiTask = vi.fn(async input => ({
      rawText: JSON.stringify({
        intent: '不应调用',
        expectedCapabilities: [],
        reviewFocus: '不应调用',
        priority: 'low',
      }),
      answer: { summary: '', keyPoints: [], explanation: '' },
      requestMeta: input.requestMeta,
    }));
    const inputHash = await resolveCardReviewInputHash({
      questionText: '解释 useMemo',
      referenceAnswerText: '缓存计算结果',
      candidateAnswerText: '缓存昂贵计算',
    });
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(executeAiTask),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '缓存昂贵计算',
          review: {
            version: 1,
            status: 'ready',
            inputCompleteness: 'with_candidate_answer',
            inputHash,
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存边界',
            priority: 'medium',
          },
        },
      },
    ]);
    vi.mocked(facade.getCardDetail!).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      summary: '缓存计算结果',
      keyPoints: [],
      explanation: '',
      metadata: {
        candidateAnswerText: '缓存昂贵计算',
      },
    });

    await service.generateCardReview('session-1', 'card-1');

    expect(executeAiTask).not.toHaveBeenCalled();
    expect(facade.updateCard).not.toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({ status: 'generating' }),
        }),
      })
    );
    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'ready',
      inputHash,
    });
  });

  it('marks existing card review stale when candidate answer changes', async () => {
    const facade = createReplayFacadeMock();
    const service = new InterviewReplayService({ facade });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          review: {
            version: 1,
            status: 'ready',
            inputCompleteness: 'with_reference',
            inputHash: 'old-hash',
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存边界',
            priority: 'medium',
          },
        },
      },
    ]);

    await service.updateCandidateAnswer('session-1', 'card-1', '新的实际回答');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerText: '新的实际回答',
          review: expect.objectContaining({
            status: 'stale',
            inputHash: 'old-hash',
          }),
        }),
      })
    );
    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'stale',
    });
  });

  it('marks existing card review stale when reference answer changes', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.getCardDetail!).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      summary: '旧摘要',
      keyPoints: ['旧要点'],
      explanation: '旧说明',
    });
    const inputHash = await resolveCardReviewInputHash({
      questionText: '解释 useMemo',
      referenceAnswerText: '旧摘要\n旧要点\n旧说明',
      candidateAnswerText: '缓存昂贵计算',
    });
    const service = new InterviewReplayService({ facade });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '缓存昂贵计算',
          review: {
            version: 2,
            status: 'ready',
            inputCompleteness: 'with_candidate_answer',
            inputHash,
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存边界',
            priority: 'medium',
          },
        },
      },
    ]);

    await service.updateCard('session-1', 'card-1', {
      summary: '重新生成的新摘要',
      keyPoints: ['新要点'],
      explanation: '新说明',
    });

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'stale',
            inputHash,
          }),
        }),
      })
    );
    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'stale',
      inputHash,
    });
  });

  it('marks interviewer assessment stale and clears its next question when candidate answer changes', async () => {
    const facade = createReplayFacadeMock();
    const service = new InterviewReplayService({ facade });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '旧的回答',
          interviewerAssessment: {
            status: 'ready',
            result: {
              correctness: 'partial',
              score: 60,
              summary: '旧评分',
              strengths: [],
              weaknesses: ['遗漏边界'],
              gapAnalysis: '旧差距',
              followUpAdvice: [],
              capabilityScores: [],
              riskFlags: [],
              suggestedDecision: 'follow_up',
            },
            updatedAt: 10,
          },
          nextQuestionDraft: {
            status: 'ready',
            sourceCardId: 'card-1',
            questionText: '旧的下一题',
            referenceAnswer: {
              summary: '旧答案',
              keyPoints: [],
              explanation: '',
            },
            rationale: '旧建议',
            createdAt: 10,
            updatedAt: 10,
          },
        },
      },
    ]);

    await service.updateCandidateAnswer('session-1', 'card-1', '新的回答');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          candidateAnswerText: '新的回答',
          interviewerAssessment: expect.objectContaining({
            status: 'stale',
          }),
          nextQuestionDraft: undefined,
        }),
      })
    );
  });

  it('marks both candidate and interviewer session reports stale when candidate answer changes', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateSession).mockImplementation(async (_id, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({ facade });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: { candidateAnswerText: '旧回答' },
      },
    ]);
    await service.updateSession('session-1', {
      metadata: {
        review: {
          version: 2,
          status: 'ready',
          sourceCardCount: 1,
          sourceCardIds: ['card-1'],
          unreviewedCardIds: [],
          result: { contractVersion: 2, report: {}, studyPlan: {} },
        },
        interviewerReview: {
          status: 'ready',
          result: { overallSummary: '旧整轮评价' },
        },
      },
    });
    vi.mocked(facade.updateSession).mockClear();

    await service.updateCandidateAnswer('session-1', 'card-1', '新回答');

    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'stale',
            result: expect.objectContaining({ contractVersion: 2 }),
          }),
          interviewerReview: expect.objectContaining({
            status: 'stale',
            result: { overallSummary: '旧整轮评价' },
          }),
        }),
      })
    );
  });

  it('keeps existing card review ready when saved candidate answer does not change review input', async () => {
    const facade = createReplayFacadeMock();
    const inputHash = await resolveCardReviewInputHash({
      questionText: '解释 useMemo',
      referenceAnswerText: '缓存计算结果',
      candidateAnswerText: '缓存昂贵计算',
    });
    const service = new InterviewReplayService({ facade });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: '解释 useMemo',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '缓存昂贵计算',
          review: {
            version: 1,
            status: 'ready',
            inputCompleteness: 'with_candidate_answer',
            inputHash,
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存边界',
            priority: 'medium',
          },
        },
      },
    ]);
    vi.mocked(facade.getCardDetail!).mockResolvedValue({
      cardId: 'card-1',
      interviewId: 'session-1',
      summary: '缓存计算结果',
      keyPoints: [],
      explanation: '',
      metadata: {
        candidateAnswerText: '缓存昂贵计算',
      },
    });

    await service.updateCandidateAnswer('session-1', 'card-1', '缓存昂贵计算');

    expect(facade.updateCard).toHaveBeenCalledWith(
      'session-1',
      'card-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'ready',
            inputHash,
          }),
        }),
      })
    );
  });

  it('keeps the deterministic session report ready when its AI narrative fails', async () => {
    const facade = createReplayFacadeMock();
    const inputHash = await resolveCardReviewInputHash({
      questionText: 'Q1',
      referenceAnswerText: '',
      candidateAnswerText: '候选人回答',
    });
    vi.mocked(facade.updateSession).mockImplementation(async (_sessionId, patch) => ({
      id: 'session-1',
      title: 'Session',
      description: '',
      interviewer: '',
      startedAt: 1,
      endedAt: null,
      tags: [],
      metadata: patch.metadata ?? {},
    }));
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(
        vi.fn(async input => {
          if (input.requestMeta?.taskType === 'replay-session-review') {
            return {
              rawText: '不是 JSON',
              answer: { summary: '', keyPoints: [], explanation: '' },
              requestMeta: input.requestMeta,
            };
          }
          return {
            rawText: JSON.stringify({
              intent: '考察缓存',
              expectedCapabilities: ['React'],
              reviewFocus: '复习缓存边界',
              priority: 'medium',
            }),
            answer: { summary: '', keyPoints: [], explanation: '' },
            requestMeta: input.requestMeta,
          };
        })
      ),
    });
    await setupSelectedSession(service, facade, [
      {
        cardId: 'card-1',
        questionText: 'Q1',
        createdAt: 1,
        metadata: {
          candidateAnswerText: '候选人回答',
          review: createReadyV2TestReview(inputHash, {
            intent: '考察缓存',
            expectedCapabilities: ['React'],
            reviewFocus: '复习缓存边界',
            priority: 'medium',
          }),
        },
      },
    ]);

    await service.generateSessionReview('session-1');

    expect(service.getViewState().reviewStatus).toBe('ready');
    expect(facade.updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          review: expect.objectContaining({
            status: 'ready',
            result: expect.objectContaining({
              report: expect.objectContaining({
                aggregate: expect.objectContaining({
                  includedCardIds: ['card-1'],
                }),
                quality: expect.objectContaining({
                  narrativeStatus: 'error',
                  narrativeError: expect.objectContaining({
                    code: 'invalid_replay_session_review',
                    message: '模型未生成有效的本轮复盘，请重试或更换模型。',
                    retryable: true,
                  }),
                }),
              }),
            }),
          }),
        }),
      }), {
        requestVersion: expect.any(Number),
        scopeKey: 'replay-session-review:session:session-1',
      }
    );
    expect(service.getViewState().selectedSession?.metadata.review).toMatchObject({
      status: 'ready',
      result: {
        report: {
          aggregate: {
            includedCardIds: ['card-1'],
          },
          quality: {
            narrativeStatus: 'error',
          },
        },
      },
    });
  });

  it('does not mark session review ready when cancellation stops the batch', async () => {
    const facade = createReplayFacadeMock();
    let service: InterviewReplayService;
    const reviewBatchRunner = {
      runSessionReview: vi.fn(async () => {
        service.cancelReviewGeneration(undefined, 'interviewee');
      }),
      cancel: vi.fn(),
    };
    service = new InterviewReplayService({
      facade,
      reviewBatchRunner,
    });

    await service.generateSessionReview('session-1');

    expect(service.getViewState().reviewStatus).not.toBe('ready');
  });

  it('stores a safe parse error message when card review output is invalid', async () => {
    const facade = createReplayFacadeMock();
    const service = new InterviewReplayService({
      facade,
      ai: createAiRuntime(
        vi.fn(async input => ({
          rawText: '不是 JSON',
          answer: { summary: '', keyPoints: [], explanation: '' },
          requestMeta: input.requestMeta,
        }))
      ),
    });
    await setupSelectedSession(service, facade);

    await service.generateCardReview('session-1', 'card-1');

    expect(service.getViewState().cards[0]?.metadata?.review).toMatchObject({
      status: 'error',
      error: {
          code: 'invalid_replay_card_review',
          message: '模型未生成有效的单卡复盘，请重试或更换模型。',
        retryable: true,
      },
    });
  });
  it('整轮复盘跳过没有实际回答的题卡', async () => {
    const facade = createReplayFacadeMock();
    vi.mocked(facade.updateSession).mockImplementation(async (_id, patch) => ({ id: 'session-1', title: 'Session', description: '', interviewer: '', startedAt: 1, endedAt: 2, tags: [], metadata: patch.metadata ?? {} }));
    const runSessionReview = vi.fn(async ({ cards, loadCardsForReview }) => {
      expect(cards.map((card: { cardId: string }) => card.cardId)).toEqual(['answered']);
      expect((await loadCardsForReview()).map((card: { cardId: string }) => card.cardId)).toEqual(['answered']);
    });
    const service = new InterviewReplayService({ facade, reviewBatchRunner: { runSessionReview, cancel: vi.fn() } as never });
    await setupSelectedSession(service, facade, [
      { cardId: 'empty', questionText: '问题一', createdAt: 1, metadata: { candidateAnswerText: '  ' } },
      { cardId: 'answered', questionText: '问题二', createdAt: 2, metadata: { candidateAnswerText: '实际回答' } },
    ]);
    await service.generateSessionReview('session-1');
    expect(runSessionReview).toHaveBeenCalledOnce();
  });

});
