import { describe, expect, it, vi } from 'vitest';

import {
  type CandidateAssessmentCard,
  resolveCandidateAssessmentInputHash,
} from '../CandidateAssessmentUseCase';
import { buildReviewScoreProfile } from '../../scoring';
import { InterviewerSessionReviewService } from '../InterviewerSessionReviewService';
import {
  completeDelivery,
} from './interviewerReviewTestFixtures';
import type { AiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import type { InterviewerSessionReviewExecutorResult } from '../InterviewerSessionReviewUseCase';

const dimensions = {
  relevance: { score: 80, evidence: '回答围绕问题目标。' },
  reliability: { score: 75, evidence: '关键事实能够核对。' },
  coverage: { score: 70, evidence: '覆盖主要流程。' },
  substantiation: { score: 65, evidence: '给出部分结果依据。' },
  clarity: { score: 85, evidence: '表达层次清晰。' },
} as const;

const result = {
  dimensions,
  correctness: 'good' as const,
  score: 80,
  summary: '表现稳定',
  strengths: ['基础扎实'],
  weaknesses: [],
  gapAnalysis: '',
  followUpAdvice: [],
  capabilityScores: [],
  riskFlags: [],
  suggestedDecision: 'pass' as const,
};

const readyAssessment = {
  version: 2 as const,
  result,
  scoreProfile: buildReviewScoreProfile(dimensions),
  scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
  insightCompleteness: { completed: 21, expected: 22, ratio: 21 / 22 },
};

describe('InterviewerSessionReviewService', () => {
  it('aggregates only ready assessments with matching hashes', async () => {
    const session = { id: 'session-1', metadata: {} };
    const readyCard = {
      cardId: 'card-ready',
      questionText: '有效问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '回答' },
    };
    const readyHash = await resolveCandidateAssessmentInputHash(
      readyCard,
      session
    );
    const cards = [
      {
        ...readyCard,
        metadata: {
          ...readyCard.metadata,
          interviewerAssessment: {
            ...readyAssessment,
            status: 'ready',
            inputHash: readyHash,
            updatedAt: 1,
          },
        },
      },
      {
        ...readyCard,
        cardId: 'card-stale',
        metadata: {
          ...readyCard.metadata,
          interviewerAssessment: {
            ...readyAssessment,
            status: 'stale',
            inputHash: readyHash,
            updatedAt: 1,
          },
        },
      },
      {
        ...readyCard,
        cardId: 'card-mismatch',
        metadata: {
          ...readyCard.metadata,
          interviewerAssessment: {
            ...readyAssessment,
            status: 'ready',
            inputHash: 'outdated-hash',
            updatedAt: 1,
          },
        },
      },
      {
        ...readyCard,
        cardId: 'card-without-hash',
        metadata: {
          ...readyCard.metadata,
          interviewerAssessment: {
            ...readyAssessment,
            status: 'ready',
            updatedAt: 1,
          },
        },
      },
      {
        ...readyCard,
        cardId: 'card-legacy',
        metadata: {
          ...readyCard.metadata,
          interviewerAssessment: {
            status: 'ready',
            inputHash: readyHash,
            result,
            updatedAt: 1,
          },
        },
      },
    ];
    const reviewSession = vi.fn().mockResolvedValue(
      completeDelivery({
        overallSummary: '整轮结果',
        dimensionSummary: [],
        strengths: [],
        weaknesses: [],
        hiringRecommendation: 'yes' as const,
        nextRoundAdvice: [],
      })
    );
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const service = new InterviewerSessionReviewService({
      aiExecutor: { reviewSession },
      getSession: () => session,
      getFullCards: async () => cards,
      updateSession,
      executeWithRequestScope: async (_sessionId, _scopeKey, operation) =>
        operation(),
      isCancellationRequested: () => false,
      getKnownCardCount: () => cards.length,
      generateAssessment: vi.fn().mockResolvedValue(undefined),
      onBatchStateChange: vi.fn(),
      now: () => 100,
    });

    await service.generate({ sessionId: 'session-1' });

    expect(reviewSession).toHaveBeenCalledWith(
      expect.objectContaining({
        assessedCards: [expect.objectContaining({ evidenceId: 'Q1' })],
        excludedCards: [
          { evidenceId: 'Q2', reason: 'stale' },
          { evidenceId: 'Q3', reason: 'stale' },
          { evidenceId: 'Q4', reason: 'stale' },
          { evidenceId: 'Q5', reason: 'legacy' },
        ],
      })
    );
    expect(updateSession).toHaveBeenNthCalledWith(
      1,
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            assessedCardIds: ['card-ready'],
            unassessedCardIds: expect.arrayContaining(['card-legacy']),
          }),
        }),
      })
    );
  });

  it('向协调器返回 discarded，避免旧请求被误标记为 ready', async () => {
    const session = { id: 'session-1', metadata: {} };
    const card = {
      cardId: 'card-ready',
      questionText: '有效问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '回答' },
    };
    const inputHash = await resolveCandidateAssessmentInputHash(card, session);
    const reviewSession = vi.fn().mockRejectedValue({
      name: 'AiTaskDiscardedError',
      reason: 'superseded',
    });
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const service = new InterviewerSessionReviewService({
      aiExecutor: { reviewSession },
      getSession: () => session,
      getFullCards: async () => [
        {
          ...card,
          metadata: {
            ...card.metadata,
            interviewerAssessment: {
              ...readyAssessment,
              status: 'ready' as const,
              inputHash,
              updatedAt: 1,
            },
          },
        },
      ],
      updateSession,
      executeWithRequestScope: async (_sessionId, _scopeKey, operation) =>
        operation(),
      isCancellationRequested: () => false,
      getKnownCardCount: () => 1,
      generateAssessment: vi.fn(),
      onBatchStateChange: vi.fn(),
      now: () => 100,
    });

    await expect(service.generate({ sessionId: 'session-1' })).resolves.toBe(
      'discarded'
    );
    expect(updateSession).toHaveBeenCalledOnce();
  });

  it('同一会话旧流程失效后不提交迟到的整轮评分', async () => {
    const session = { id: 'session-1', metadata: {} };
    const card = {
      cardId: 'card-ready',
      questionText: '有效问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '回答' },
    };
    const inputHash = await resolveCandidateAssessmentInputHash(card, session);
    const cards = [
      {
        ...card,
        metadata: {
          ...card.metadata,
          interviewerAssessment: {
            ...readyAssessment,
            status: 'ready' as const,
            inputHash,
            updatedAt: 1,
          },
        },
      },
    ];
    let resolveFirst:
      | ((delivery: AiTaskBusinessDelivery<InterviewerSessionReviewExecutorResult>) => void)
      | undefined;
    let resolveSecond:
      | ((delivery: AiTaskBusinessDelivery<InterviewerSessionReviewExecutorResult>) => void)
      | undefined;
    const reviewSession = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<
            AiTaskBusinessDelivery<InterviewerSessionReviewExecutorResult>
          >(resolve => {
            // 中文：第一轮 AI 结果延迟到第二轮之后才返回。
            resolveFirst = resolve;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise<
            AiTaskBusinessDelivery<InterviewerSessionReviewExecutorResult>
          >(resolve => {
            // 中文：第二轮结果代表当前流程，必须保留。
            resolveSecond = resolve;
          })
      );
    const updateSession = vi.fn(async (_sessionId, patch) => {
      session.metadata = patch.metadata as typeof session.metadata;
    });
    let firstGenerationCurrent = true;
    const service = new InterviewerSessionReviewService({
      aiExecutor: { reviewSession },
      getSession: () => session,
      getFullCards: async () => cards,
      updateSession,
      executeWithRequestScope: async (_sessionId, _scopeKey, operation) =>
        operation(),
      isCancellationRequested: () => false,
      getKnownCardCount: () => cards.length,
      generateAssessment: vi.fn().mockResolvedValue(undefined),
      onBatchStateChange: vi.fn(),
      now: () => 100,
    });

    const firstRun = service.generate({
      sessionId: session.id,
      isResultCurrent: () => firstGenerationCurrent,
    });
    await vi.waitFor(() => expect(reviewSession).toHaveBeenCalledTimes(1));
    firstGenerationCurrent = false;
    const secondRun = service.generate({
      sessionId: session.id,
      isResultCurrent: () => true,
    });
    await vi.waitFor(() => expect(reviewSession).toHaveBeenCalledTimes(2));

    resolveSecond?.(
      completeDelivery({
        overallSummary: '当前结果',
        dimensionSummary: [],
        strengths: [],
        weaknesses: [],
        hiringRecommendation: 'yes' as const,
        nextRoundAdvice: [],
      })
    );
    await expect(secondRun).resolves.toBe('completed');
    resolveFirst?.(
      completeDelivery({
        overallSummary: '迟到结果',
        dimensionSummary: [],
        strengths: [],
        weaknesses: [],
        hiringRecommendation: 'no' as const,
        nextRoundAdvice: [],
      })
    );
    await expect(firstRun).resolves.toBe('discarded');

    const readyWrites = updateSession.mock.calls.filter(
      ([, patch]) =>
        (patch.metadata as { interviewerReview?: { status?: string } })
          .interviewerReview?.status === 'ready'
    );
    expect(readyWrites).toHaveLength(1);
    expect(
      (session.metadata as { interviewerReview?: unknown }).interviewerReview
    ).toMatchObject({
      status: 'ready',
    });
  });

  it('coordinates missing assessments, progress and session review', async () => {
    const session = { id: 'session-1', metadata: {} };
    const baseCard = {
      cardId: 'card-1',
      questionText: '有效问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '回答' },
    };
    const inputHash = await resolveCandidateAssessmentInputHash(
      baseCard,
      session
    );
    let cards: CandidateAssessmentCard[] = [baseCard];
    const generateAssessment = vi.fn(async () => {
      cards = [
        {
          ...baseCard,
          metadata: {
            ...baseCard.metadata,
            interviewerAssessment: {
              ...readyAssessment,
              status: 'ready' as const,
              inputHash,
              updatedAt: 2,
            },
          },
        },
      ];
      return undefined;
    });
    const onBatchStateChange = vi.fn();
    const reviewSession = vi.fn().mockResolvedValue(
      completeDelivery({
        overallSummary: '整轮结果',
        dimensionSummary: [],
        strengths: [],
        weaknesses: [],
        hiringRecommendation: 'yes' as const,
        nextRoundAdvice: [],
      })
    );
    const completeMissingText = vi.fn().mockResolvedValue(undefined);
    const service = new InterviewerSessionReviewService({
      aiExecutor: { reviewSession },
      getSession: () => session,
      getFullCards: async () => cards,
      updateSession: vi.fn().mockResolvedValue(undefined),
      executeWithRequestScope: async (_sessionId, _scopeKey, operation) =>
        operation(),
      isCancellationRequested: () => false,
      getKnownCardCount: () => cards.length,
      generateAssessment,
      completeMissingText,
      onBatchStateChange,
      now: () => 100,
    });

    await service.generateWithMissing({ sessionId: 'session-1' });

    expect(generateAssessment).toHaveBeenCalledWith('session-1', 'card-1');
    expect(completeMissingText).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({ cardId: 'card-1' })
    );
    expect(onBatchStateChange).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: 'session-1',
        progress: expect.objectContaining({ phase: 'transcribing_audio' }),
      })
    );
    expect(reviewSession).toHaveBeenCalledTimes(1);
    expect(onBatchStateChange).toHaveBeenLastCalledWith({
      sessionId: 'session-1',
      status: 'ready',
      progress: {
        phase: 'generating_session',
        completed: 1,
        total: 1,
      },
    });
  });

  it('resumes session aggregation without repeating audio or card assessment', async () => {
    const session = { id: 'session-1', metadata: {} };
    const baseCard: CandidateAssessmentCard = {
      cardId: 'card-1',
      questionText: '有效问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '回答' },
    };
    const inputHash = await resolveCandidateAssessmentInputHash(
      baseCard,
      session
    );
    const cards: CandidateAssessmentCard[] = [
      {
        ...baseCard,
        metadata: {
          ...baseCard.metadata,
          interviewerAssessment: {
            ...readyAssessment,
            status: 'ready',
            inputHash,
            updatedAt: 2,
          },
        },
      },
    ];
    const completeMissingText = vi.fn().mockResolvedValue(undefined);
    const generateAssessment = vi.fn().mockResolvedValue(undefined);
    const reviewSession = vi.fn().mockResolvedValue(
      completeDelivery({
        overallSummary: '整轮结果',
        dimensionSummary: [],
        strengths: [],
        weaknesses: [],
        hiringRecommendation: 'mixed' as const,
        nextRoundAdvice: [],
      })
    );
    const service = new InterviewerSessionReviewService({
      aiExecutor: { reviewSession },
      getSession: () => session,
      getFullCards: async () => cards,
      updateSession: vi.fn().mockResolvedValue(undefined),
      executeWithRequestScope: async (_sessionId, _scopeKey, operation) =>
        operation(),
      isCancellationRequested: () => false,
      getKnownCardCount: () => cards.length,
      generateAssessment,
      completeMissingText,
      onBatchStateChange: vi.fn(),
      now: () => 100,
    });

    await service.generateWithMissing({
      sessionId: 'session-1',
      startPhase: 'generating_session',
    } as unknown as Parameters<typeof service.generateWithMissing>[0]);

    expect(completeMissingText).not.toHaveBeenCalled();
    expect(generateAssessment).not.toHaveBeenCalled();
    expect(reviewSession).toHaveBeenCalledOnce();
  });

  it('keeps the failed card phase in the error state for retry', async () => {
    const session = { id: 'session-1', metadata: {} };
    const card: CandidateAssessmentCard = {
      cardId: 'card-1',
      questionText: '有效问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '回答' },
    };
    const onBatchStateChange = vi.fn();
    const service = new InterviewerSessionReviewService({
      aiExecutor: { reviewSession: vi.fn() },
      getSession: () => session,
      getFullCards: async () => [card],
      updateSession: vi.fn().mockResolvedValue(undefined),
      executeWithRequestScope: async (_sessionId, _scopeKey, operation) =>
        operation(),
      isCancellationRequested: () => false,
      getKnownCardCount: () => 1,
      generateAssessment: vi
        .fn()
        .mockRejectedValue(new Error('assessment_failed')),
      completeMissingText: vi.fn().mockResolvedValue(undefined),
      onBatchStateChange,
      now: () => 100,
    });

    await expect(
      service.generateWithMissing({ sessionId: 'session-1' })
    ).rejects.toThrow('assessment_failed');

    expect(onBatchStateChange).toHaveBeenLastCalledWith({
      sessionId: 'session-1',
      status: 'error',
      errorMessage: 'assessment_failed',
      progress: {
        phase: 'reviewing_cards',
        completed: 0,
        total: 1,
        currentCardIndex: 1,
      },
    });
  });

  it('does not overwrite a stale session review when card inputs change during generation', async () => {
    const previousResult = {
      overallSummary: '旧整轮结果',
      dimensionSummary: [],
      strengths: [],
      weaknesses: [],
      hiringRecommendation: 'mixed' as const,
      nextRoundAdvice: [],
    };
    const session: { id: string; metadata: Record<string, unknown> } = {
      id: 'session-1',
      metadata: {
        interviewerReview: {
          status: 'ready' as const,
          result: previousResult,
          assessedCardIds: ['card-1'],
          unassessedCardIds: [],
          updatedAt: 1,
        },
      },
    };
    const baseCard: CandidateAssessmentCard = {
      cardId: 'card-1',
      questionText: '原问题',
      summary: '摘要',
      keyPoints: ['要点'],
      explanation: '解释',
      metadata: { candidateAnswerText: '回答' },
    };
    const inputHash = await resolveCandidateAssessmentInputHash(
      baseCard,
      session
    );
    let cards: CandidateAssessmentCard[] = [
      {
        ...baseCard,
        metadata: {
          ...baseCard.metadata,
          interviewerAssessment: {
            ...readyAssessment,
            status: 'ready',
            inputHash,
            updatedAt: 1,
          },
        },
      },
    ];
    let resolveReview: (() => void) | undefined;
    const reviewSession = vi.fn(
      async () =>
        await new Promise<AiTaskBusinessDelivery<typeof previousResult>>(
          resolve => {
            resolveReview = () =>
              resolve(
                completeDelivery({
                  ...previousResult,
                  overallSummary: '迟到结果',
                })
              );
          }
        )
    );
    const updateSession = vi.fn(async (_sessionId, patch) => {
      session.metadata = patch.metadata as typeof session.metadata;
    });
    const service = new InterviewerSessionReviewService({
      aiExecutor: { reviewSession },
      getSession: () => session,
      getFullCards: async () => cards,
      updateSession,
      executeWithRequestScope: async (_sessionId, _scopeKey, operation) =>
        operation(),
      isCancellationRequested: () => false,
      getKnownCardCount: () => cards.length,
      generateAssessment: vi.fn().mockResolvedValue(undefined),
      onBatchStateChange: vi.fn(),
      now: () => 100,
    });

    const pending = service.generate({ sessionId: 'session-1' });
    while (!resolveReview) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    cards = [{ ...cards[0]!, questionText: '请求期间修改后的问题' }];
    session.metadata = {
      interviewerReview: {
        status: 'stale',
        result: previousResult,
        assessedCardIds: ['card-1'],
        unassessedCardIds: [],
        updatedAt: 2,
      },
    };
    resolveReview?.();
    await pending;

    expect(session.metadata.interviewerReview).toMatchObject({
      status: 'stale',
      result: previousResult,
    });
  });
});

it('面试官整轮补齐只评分有实际回答的题卡', async () => {
  const cards: CandidateAssessmentCard[] = [
    { cardId: 'empty', questionText: '问题一', metadata: { candidateAnswerText: ' ' } },
    { cardId: 'answered', questionText: '问题二', metadata: { candidateAnswerText: '真实回答' } },
  ];
  const generateAssessment = vi.fn().mockResolvedValue(undefined);
  const service = new InterviewerSessionReviewService({
    aiExecutor: { reviewSession: vi.fn() }, getSession: () => ({ id: 's1', metadata: {} }),
    getFullCards: async () => cards, updateSession: vi.fn(), executeWithRequestScope: async (_s, _k, operation) => operation(),
    isCancellationRequested: () => false, getKnownCardCount: () => cards.length,
    generateAssessment, onBatchStateChange: vi.fn(), now: () => 1,
  });
  vi.spyOn(service, 'generate').mockResolvedValue('completed');
  await service.generateWithMissing({ sessionId: 's1', startPhase: 'reviewing_cards' });
  expect(generateAssessment).toHaveBeenCalledOnce();
  expect(generateAssessment).toHaveBeenCalledWith('s1', 'answered');
});

it('即使旧评分指纹匹配，空回答也不是有效评分', async () => {
  const { isInterviewerAssessmentCurrent } = await import('../interviewerAssessmentValidity');
  const session = { id: 's1', metadata: {} };
  const card: CandidateAssessmentCard = { cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: ' ' } };
  const inputHash = await resolveCandidateAssessmentInputHash(card, session);
  expect(await isInterviewerAssessmentCurrent({ ...card, metadata: { ...card.metadata, interviewerAssessment: { ...readyAssessment, status: 'ready', inputHash, updatedAt: 1 } } }, session)).toBe(false);
});
