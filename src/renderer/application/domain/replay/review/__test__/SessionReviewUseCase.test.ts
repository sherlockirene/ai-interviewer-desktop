import { describe, expect, it, vi } from 'vitest';

import { buildReviewScoreProfile } from '../../scoring';
import {
  SessionReviewUseCase,
  type SessionReviewUseCaseDeps,
} from '../SessionReviewUseCase';
import type { CardReviewMetadata } from '../types';
import type {
  ReviewAiSourceMetadata,
} from '../types';
import type { ReplaySessionReviewV2Result } from 'lib/ai/resultInterpreters/interpretReplayReviewResult';
import {
  createAiTaskBusinessDelivery,
  type AiTaskBusinessDelivery,
} from 'renderer/application/flows/ai/aiTaskBusinessDelivery';
import { createAiTaskDeliveryContext } from 'renderer/application/flows/ai/aiTaskOutcome';
import type { AiTaskBusinessResultHandler } from 'renderer/application/flows/ai/aiTaskDeliveryTypes';

/** 构造整场复盘的统一成功交付对象，模拟公共层已完成结果解释。 */
const createCompleteDelivery = (
  /** 中文：TaskSpec 已解释的整场复盘结果与来源元数据。 */
  result: unknown,
  /** 中文：测试用的提交上下文；默认使用无条件公共上下文。 */
  context = createAiTaskDeliveryContext()
): AiTaskBusinessDelivery<
  ReplaySessionReviewV2Result & ReviewAiSourceMetadata
> =>
  createAiTaskBusinessDelivery({
    outcome: {
      status: 'complete',
      result: result as ReplaySessionReviewV2Result & ReviewAiSourceMetadata,
      terminalReason: 'completed',
    },
    context,
    presentationScope: {
      sessionId: 'session-1',
      taskType: 'replay-session-review',
      target: 'session',
      requestId: 'test-session-review',
    },
  });

/** 将测试结果接入 UseCase 的新 Handler 边界，不再模拟上下文旁路。 */
const executeWithResult = (
  /** 中文：公共 TaskSpec 已解释的整场复盘结果。 */
  result: unknown
) => {
  const mock = vi.fn(
    async (
      /** 中文：测试输入；本单元只关注交付和持久化。 */
      _input: unknown,
      /** 中文：由 UseCase 负责领域映射和唯一提交的 Handler。 */
      handler: AiTaskBusinessResultHandler<
        ReplaySessionReviewV2Result & ReviewAiSourceMetadata,
        Awaited<ReturnType<SessionReviewUseCaseDeps['executeSessionReviewTask']>>
      >
    ) => handler.handle(createCompleteDelivery(result))
  );
  return mock as unknown as SessionReviewUseCaseDeps['executeSessionReviewTask'] &
    typeof mock;
};

const createReadyReview = (score: number): CardReviewMetadata => {
  const dimensions = {
    relevance: {
      score,
      evidence: '回答直接回应问题。```json```',
      detail: {
        strength: '结论切题。',
        gap: '背景略长。',
        improvementAction: '先说结论。',
        rewriteExample: '先说明核心结论。',
      },
    },
    reliability: {
      score,
      evidence: '方向合理但边界不足。',
      detail: {
        strength: '方案可行。',
        gap: '缺少失败条件。',
        improvementAction: '补充适用边界。',
        rewriteExample: '该方案适用于以下条件。',
      },
    },
    coverage: {
      score,
      evidence: '覆盖主要流程。',
      detail: {
        strength: '步骤完整。',
        gap: '缺少验证。',
        improvementAction: '补充验证指标。',
        rewriteExample: '最后通过指标验证结果。',
      },
    },
    substantiation: {
      score,
      evidence: '给出了基本依据。',
      detail: {
        strength: '存在事实依据。',
        gap: '缺少量化证据。',
        improvementAction: '补充可核对结果。',
        rewriteExample: '用已有结果支撑判断。',
      },
    },
    clarity: {
      score,
      evidence: '表达结构清楚。',
      detail: {
        strength: '层次清楚。',
        gap: '可以更精简。',
        improvementAction: '按结论和依据表达。',
        rewriteExample: '先结论，再依据。',
      },
    },
  };
  return {
    version: 2,
    status: 'ready',
    generatedAt: 100,
    inputCompleteness: 'with_candidate_answer',
    inputHash: `hash-${score}`,
    intent: '考察分析能力。',
    expectedCapabilities: ['识别约束'],
    dimensions,
    overall: { summary: '方向成立，但证据闭环不足。' },
    reviewFocus: '补齐结果指标和失败边界。',
    priority: score < 70 ? 'high' : 'medium',
    scoreProfile: buildReviewScoreProfile(dimensions),
    scoringCompleteness: { completed: 5, expected: 5, ratio: 1 },
    insightCompleteness: { completed: 26, expected: 26, ratio: 1 },
  };
};

describe('SessionReviewUseCase', () => {
  it('持久化失败时保留领域结果并向上层返回唯一未保存终态', async () => {
    const updateSession = vi
      .fn()
      .mockRejectedValue(new Error('session_review_save_failed'));
    const executeSessionReviewTask = executeWithResult({
      overallSummary: '本轮回答已经形成有效复盘。',
      trendExplanation: '',
      stableStrengths: [],
      recurringGaps: [],
      dimensionInsights: {},
      priorityCardExplanations: [],
      studyPhases: [],
    });
    const useCase = new SessionReviewUseCase({
      executeSessionReviewTask,
      updateSession,
      now: () => 200,
    });

    const outcome = await useCase.generate({
      session: {
        id: 'session-1',
        title: '面试',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: 1,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '第一题',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答', review: createReadyReview(80) },
        },
      ],
    });

    expect(outcome).toMatchObject({
      result: {
        review: {
          status: 'ready',
          result: expect.objectContaining({
            report: expect.objectContaining({
              narrative: expect.objectContaining({
                overallSummary: '本轮回答已经形成有效复盘。',
              }),
            }),
          }),
        },
      },
      terminalEvent: {
        status: 'persistence_failed',
        hasUsableResult: true,
        persistence: 'failed',
      },
    });
    expect(updateSession).toHaveBeenCalledOnce();
  });

  it('以短证据编号请求 AI，并将解释映射回确定性 v2 报告', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const executeSessionReviewTask = executeWithResult({
      overallSummary: '本轮后段表现更稳定。',
      trendExplanation: '后两题分数更高，但只代表本轮变化。',
      stableStrengths: ['表达结构清楚'],
      recurringGaps: ['边界与量化依据不足'],
      dimensionInsights: {
        reliability: {
          summary: '方向基本可靠。',
          representativeEvidence: [
            { evidenceId: 'Q1', evidence: '第一题遗漏失败条件。' },
            { evidenceId: 'Q99', evidence: '非法引用应被丢弃。' },
          ],
          recurringGap: '多题缺少边界。',
          nextAction: '回答时补充适用条件。',
        },
      },
      priorityCardExplanations: [
        { evidenceId: 'Q1', reason: '基础分最低且边界不足。' },
        { evidenceId: 'Q99', reason: '非法引用。' },
      ],
      studyPhases: [
        {
          order: 1,
          title: '补齐边界',
          objective: '形成可靠回答。',
          actions: ['回看第一题'],
          relatedEvidenceIds: ['Q1', 'Q99'],
          successCriteria: '能说明适用条件。',
        },
      ],
      provider: { id: 'ollama', displayName: 'Ollama' },
      model: 'gemma3:4b',
      completionReason: 'length',
    });
    const useCase = new SessionReviewUseCase({
      executeSessionReviewTask,
      updateSession,
      now: () => 200,
    });

    await useCase.generate({
      session: {
        id: 'session-1',
        title: '面试',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'real-card-a',
          interviewId: 'session-1',
          questionText: '第一题',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答', review: createReadyReview(60) },
        },
        {
          cardId: 'real-card-b',
          interviewId: 'session-1',
          questionText: '第二题',
          createdAt: 2,
          metadata: { candidateAnswerText: '实际回答', review: createReadyReview(80) },
        },
        {
          cardId: 'real-card-c',
          interviewId: 'session-1',
          questionText: '未完成题',
          createdAt: 3,
          metadata: {},
        },
      ],
    });

    const aiInput = executeSessionReviewTask.mock.calls[0]?.[0] as any;
    expect(aiInput.reviewedCards.map((card: { evidenceId: string }) => card.evidenceId)).toEqual([
      'Q1',
      'Q2',
    ]);
    expect(aiInput.excludedCards).toEqual([
      { evidenceId: 'Q3', reason: 'no_candidate_answer' },
    ]);
    expect(aiInput.aggregate).toMatchObject({
      validCardCount: 2,
      overallScore: 70,
      scoreChange: 20,
    });
    expect(aiInput.aggregate).not.toHaveProperty('contributions');
    expect(aiInput.aggregate).not.toHaveProperty('dimensionDistributions');
    expect(aiInput.aggregate.scoreTrend[0]).not.toHaveProperty('dimensions');
    expect(
      aiInput.reviewedCards[0].dimensions.reliability.detail
    ).not.toHaveProperty('rewriteExample');
    expect(JSON.stringify(aiInput)).not.toContain('real-card-');
    expect(JSON.stringify(aiInput)).not.toContain('```json');

    const persistedReview = updateSession.mock.calls[0]?.[1].metadata.review;
    expect(persistedReview).toMatchObject({
      version: 2,
      status: 'ready',
      sourceCardCount: 2,
      sourceCardIds: ['real-card-a', 'real-card-b'],
      unreviewedCardIds: ['real-card-c'],
      provider: { id: 'ollama', displayName: 'Ollama' },
      model: 'gemma3:4b',
      result: {
        contractVersion: 2,
        report: {
          aggregate: { overallScore: 70 },
          narrative: {
            dimensionInsights: {
              reliability: {
                representativeEvidence: [
                  {
                    cardId: 'real-card-a',
                    evidence: '方向合理但边界不足。',
                  },
                ],
              },
            },
          },
        },
        studyPlan: {
          priorityCards: [
            expect.objectContaining({
              cardId: 'real-card-a',
              reason: '基础分最低且边界不足。',
            }),
            expect.objectContaining({ cardId: 'real-card-b' }),
          ],
          phases: [
            expect.objectContaining({ relatedCardIds: ['real-card-a'] }),
          ],
        },
      },
    });
    expect(persistedReview.result.report.quality.warnings).toEqual(
      expect.arrayContaining([
        { code: 'invalid_evidence_reference', evidenceId: 'Q99' },
        { code: 'invalid_study_reference', evidenceId: 'Q99' },
        { code: 'provider_output_truncated' },
      ])
    );
  });

  it('聚合输入已变化时丢弃迟到结果且不覆盖会话', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const useCase = new SessionReviewUseCase({
      executeSessionReviewTask: executeWithResult({
        overallSummary: '迟到结果',
        trendExplanation: '',
        stableStrengths: [],
        recurringGaps: [],
        dimensionInsights: {},
        priorityCardExplanations: [],
        studyPhases: [],
      }),
      updateSession,
      now: () => 200,
    });

    const outcome = await useCase.generate({
      session: {
        id: 'session-1',
        title: '面试',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '第一题',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答', review: createReadyReview(70) },
        },
      ],
      isResultCurrent: () => false,
    });

    expect(outcome).toBe('discarded');
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('公共交付上下文失效时不写入迟到的整场复盘结果', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const executeSessionReviewTask = vi.fn(
      async (
        _input: unknown,
        handler: AiTaskBusinessResultHandler<
          ReplaySessionReviewV2Result & ReviewAiSourceMetadata,
          Awaited<
            ReturnType<SessionReviewUseCaseDeps['executeSessionReviewTask']>
          >
        >
      ) => {
        const delivery = createCompleteDelivery({
          overallSummary: '迟到结果',
          trendExplanation: '',
          stableStrengths: [],
          recurringGaps: [],
          dimensionInsights: {},
          priorityCardExplanations: [],
          studyPhases: [],
        }, {
          ...createAiTaskDeliveryContext(),
          runGuardedCommit: vi.fn(async () => false),
        });
        return handler.handle(delivery);
      }
    ) as SessionReviewUseCaseDeps['executeSessionReviewTask'];
    const useCase = new SessionReviewUseCase({
      executeSessionReviewTask,
      updateSession,
      now: () => 200,
    });

    const outcome = await useCase.generate({
      session: {
        id: 'session-1',
        title: '面试',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '第一题',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答', review: createReadyReview(70) },
        },
      ],
    });

    expect(outcome).toBe('discarded');
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('整场复盘结果通过公共受保护提交边界写入', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const commit = vi.fn(async (operation: () => boolean | Promise<boolean>) => {
      await operation();
      return true;
    });
    const executeSessionReviewTask = vi.fn(
      async (
        _input: unknown,
        handler: AiTaskBusinessResultHandler<
          ReplaySessionReviewV2Result & ReviewAiSourceMetadata,
          Awaited<
            ReturnType<SessionReviewUseCaseDeps['executeSessionReviewTask']>
          >
        >
      ) => {
        const delivery = createCompleteDelivery({
          overallSummary: '本轮表现稳定。',
          trendExplanation: '',
          stableStrengths: [],
          recurringGaps: [],
          dimensionInsights: {},
          priorityCardExplanations: [],
          studyPhases: [],
        }, {
          ...createAiTaskDeliveryContext(),
          runGuardedCommit: commit,
        });
        return handler.handle(delivery);
      }
    ) as SessionReviewUseCaseDeps['executeSessionReviewTask'];
    const useCase = new SessionReviewUseCase({
      executeSessionReviewTask,
      updateSession,
      now: () => 200,
    });

    await useCase.generate({
      session: {
        id: 'session-1',
        title: '面试',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '第一题',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答', review: createReadyReview(70) },
        },
      ],
    });

    expect(commit).toHaveBeenCalledOnce();
    expect(updateSession).toHaveBeenCalledOnce();
  });

  it('AI 解读返回无效结构时仍持久化确定性报告并单独标记解读失败', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const executeSessionReviewTask = vi.fn(
      async (
        _input: unknown,
        handler: AiTaskBusinessResultHandler<
          ReplaySessionReviewV2Result & ReviewAiSourceMetadata,
          Awaited<
            ReturnType<SessionReviewUseCaseDeps['executeSessionReviewTask']>
          >
        >
      ) =>
        handler.handle(
          createAiTaskBusinessDelivery({
            outcome: {
              status: 'failed',
              error: new Error('invalid_replay_session_review'),
            },
            context: createAiTaskDeliveryContext(),
            presentationScope: {
              sessionId: 'session-1',
              taskType: 'replay-session-review',
              target: 'session',
              requestId: 'test-session-review-failed',
            },
          })
        )
    ) as SessionReviewUseCaseDeps['executeSessionReviewTask'];
    const useCase = new SessionReviewUseCase({
      executeSessionReviewTask,
      updateSession,
      now: () => 300,
    });

    const outcome = await useCase.generate({
      session: {
        id: 'session-1',
        title: '面试',
        description: '',
        interviewer: '',
        startedAt: 1,
        endedAt: null,
        tags: [],
        metadata: {},
      },
      cards: [
        {
          cardId: 'card-1',
          interviewId: 'session-1',
          questionText: '第一题',
          createdAt: 1,
          metadata: { candidateAnswerText: '实际回答', review: createReadyReview(80) },
        },
      ],
    });

    expect(outcome).not.toBe('discarded');
    const persistedReview = updateSession.mock.calls[0]?.[1].metadata.review;
    expect(persistedReview).toMatchObject({
      version: 2,
      status: 'ready',
      sourceCardCount: 1,
      result: {
        contractVersion: 2,
        report: {
          aggregate: { overallScore: 80, validCardCount: 1 },
          quality: {
            narrativeStatus: 'error',
            narrativeError: {
              code: 'invalid_replay_session_review',
              retryable: true,
            },
          },
        },
      },
    });
    expect(
      persistedReview.result.report.quality.narrativeCompleteness.ratio
    ).toBe(0);
  });
});

it('整轮复盘不使用没有实际回答的历史评分', async () => {
  const executeSessionReviewTask = vi.fn();
  const useCase = new SessionReviewUseCase({ executeSessionReviewTask, updateSession: vi.fn(), now: () => 1 });
  await expect(useCase.generate({
    session: { id: 's1', title: '', description: '', interviewer: '', startedAt: 1, endedAt: 2, tags: [], metadata: {} },
    cards: [{ cardId: 'q1', interviewId: 's1', questionText: '问题', createdAt: 1, metadata: { candidateAnswerText: ' ', review: createReadyReview(80) } }],
  })).rejects.toThrow('candidate_session_requires_included_cards');
  expect(executeSessionReviewTask).not.toHaveBeenCalled();
});
