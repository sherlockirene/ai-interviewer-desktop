import { describe, expect, it, vi } from 'vitest';
import { createTestAiTaskPresentationScope } from 'renderer/application/flows/ai/__test__/createTestAiTaskPresentationScope';
import { buildReviewScoreProfile } from '../../scoring';
import { InterviewerSessionReviewUseCase } from '../InterviewerSessionReviewUseCase';
import type { InterviewerSessionReviewExecutor } from '../InterviewerSessionReviewUseCase';
import type { InterviewerAssessmentMetadata } from '../types';
import {
  completeDelivery,
  failedDelivery,
} from './interviewerReviewTestFixtures';
import { createAiTaskBusinessDelivery } from 'renderer/application/flows/ai/aiTaskBusinessDelivery';

const dimensions = {
  relevance: { score: 80, evidence: '回答围绕目标。' },
  reliability: { score: 75, evidence: '关键事实能够核对。' },
  coverage: { score: 70, evidence: '覆盖主要流程。' },
  substantiation: { score: 65, evidence: '提供部分结果依据。' },
  clarity: { score: 85, evidence: '表达层次清晰。' },
} as const;

/** 构造可进入整轮 v2 聚合的真实单卡 metadata。 */
const readyAssessment = (
  /** 需要注入安全清洗用例的文本。 */ text = '回答可用。'
): InterviewerAssessmentMetadata => ({
  version: 2,
  status: 'ready',
  result: {
    dimensions,
    correctness: 'good',
    score: 12,
    summary: text,
    strengths: [],
    weaknesses: [],
    gapAnalysis: '',
    followUpAdvice: [],
    capabilityScores: [],
    riskFlags: ['结果证据不足'],
    suggestedDecision: 'follow_up',
    competencySignals: [
      {
        competency: '方案分析',
        signal: 'mixed',
        evidence: '方向成立，但缺少量化结果。',
      },
    ],
    decisionRationale: '需要继续核验结果证据。',
  },
  scoreProfile: buildReviewScoreProfile(dimensions),
  insightCompleteness: { completed: 21, expected: 22, ratio: 21 / 22 },
  updatedAt: 100,
});

/** 构造整轮 v2 AI 语义输出，不包含任何数值聚合。 */
const narrativeResult = {
  overallSummary: '整体可进入下一轮核验。',
  competencyThemes: [
    {
      id: 'delivery',
      name: '方案落地',
      verdict: 'mixed' as const,
      summary: '方向成立，结果证据不足。',
      supportingCardIds: ['Q1'],
      concernCardIds: ['Q2'],
      nextProbe: '核验上线前后指标。',
    },
  ],
  riskThemes: [
    {
      id: 'metrics',
      title: '量化不足',
      severity: 'medium' as const,
      summary: '多题缺少结果数据。',
      evidenceCardIds: ['Q2'],
      verification: '要求说明数据来源。',
    },
  ],
  recommendation: {
    decision: 'mixed' as const,
    rationale: '可以继续推进，但需要补齐量化证据。',
    supportingCardIds: ['Q1'],
    reservations: ['结果证据不足'],
  },
  nextRoundPlan: [
    {
      id: 'verify-metrics',
      priority: 1,
      objective: '补齐量化证据。',
      suggestedQuestion: '请说明上线前后的核心指标。',
      positiveSignal: '给出可信基线和结果。',
      riskSignal: '继续使用模糊描述。',
    },
  ],
};

describe('InterviewerSessionReviewUseCase', () => {
  it('整轮评价持久化失败时保留有效结果并返回唯一未保存终态', async () => {
    const updateSession = vi
      .fn()
      .mockRejectedValue(new Error('interviewer_review_save_failed'));
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor: {
        reviewSession: vi.fn().mockResolvedValue(completeDelivery(narrativeResult)),
      },
      now: () => 200,
      updateSession,
    });

    const outcome = await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `Q${index + 1}`,
        assessmentInputMatches: true,
        metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
      })),
    });

    expect(outcome).toMatchObject({
      result: {
        status: 'ready',
        result: expect.objectContaining({ contractVersion: 2 }),
      },
      terminalEvent: {
        status: 'persistence_failed',
        hasUsableResult: true,
        persistence: 'failed',
      },
    });
    expect(updateSession).toHaveBeenCalledOnce();
  });

  it('按卡片创建时间正序生成稳定题号，不继承列表层的倒序排列', async () => {
    const reviewSession = vi
      .fn()
      .mockResolvedValue(completeDelivery(narrativeResult));
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor: { reviewSession },
      now: () => 200,
      updateSession: vi.fn().mockResolvedValue(undefined),
    });

    await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      cards: [
        {
          cardId: 'card-3',
          createdAt: 300,
          questionText: '第三题',
          metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
        },
        {
          cardId: 'card-1',
          createdAt: 100,
          questionText: '第一题',
          metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
        },
        {
          cardId: 'card-2',
          createdAt: 200,
          questionText: '第二题',
          metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
        },
      ],
    });

    expect(reviewSession).toHaveBeenCalledWith(
      expect.objectContaining({
        assessedCards: [
          expect.objectContaining({ evidenceId: 'Q1', order: 1 }),
          expect.objectContaining({ evidenceId: 'Q2', order: 2 }),
          expect.objectContaining({ evidenceId: 'Q3', order: 3 }),
        ],
      }),
    );
  });

  it('从有效 v2 单卡确定性聚合后调用 AI，并持久化规范化 v2 结果', async () => {
    const aiExecutor: InterviewerSessionReviewExecutor = {
      reviewSession: vi.fn().mockResolvedValue(completeDelivery(narrativeResult)),
    };
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor,
      now: () => 200,
      updateSession,
    });
    const cards = ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
      cardId,
      order: index + 1,
      questionText: `Q${index + 1}`,
      assessmentInputMatches: true,
      metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
    }));
    cards.push({
      cardId: 'card-4',
      order: 4,
      questionText: 'Q4',
      assessmentInputMatches: false,
      metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
    });

    await useCase.generate({
      session: {
        id: 'session-1',
        metadata: {
          interviewContext: {
            promptContext: '候选人简历与岗位 JD 完整上下文',
          },
        },
      },
      cards,
    });

    expect(aiExecutor.reviewSession).toHaveBeenCalledWith(
      expect.objectContaining({
        interviewContext: '候选人简历与岗位 JD 完整上下文',
        aggregate: expect.objectContaining({
          validCardCount: 3,
          totalCardCount: 4,
          coverageRatio: 0.75,
          overallScore: 74,
        }),
        assessedCards: [
          expect.objectContaining({
            evidenceId: 'Q1',
            order: 1,
            totalScore: 74,
            suggestedDecision: 'follow_up',
            competencySignals: expect.any(Array),
          }),
          expect.objectContaining({ evidenceId: 'Q2' }),
          expect.objectContaining({ evidenceId: 'Q3' }),
        ],
        excludedCards: [{ evidenceId: 'Q4', reason: 'stale' }],
      }),
    );
    const aiPayload = vi.mocked(aiExecutor.reviewSession).mock.calls[0]?.[0];
    expect(aiPayload?.aggregate).not.toHaveProperty('includedCardIds');
    expect(aiPayload?.aggregate).not.toHaveProperty('excludedCardIds');
    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            status: 'ready',
            result: expect.objectContaining({
              contractVersion: 2,
              report: expect.objectContaining({
                aggregate: expect.objectContaining({ overallScore: 74 }),
                narrative: expect.objectContaining({
                  recommendation: expect.objectContaining({
                    basis: 'job_context',
                    supportingCardIds: ['card-1'],
                  }),
                }),
              }),
            }),
            assessedCardIds: ['card-1', 'card-2', 'card-3'],
            unassessedCardIds: ['card-4'],
          }),
        }),
      })
    );
  });

  it('清洗发送给整轮 AI 的题目、总结、维度证据和能力证据', async () => {
    const aiExecutor: InterviewerSessionReviewExecutor = {
      reviewSession: vi.fn().mockResolvedValue(completeDelivery(narrativeResult)),
    };
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor,
      now: () => 200,
      updateSession: vi.fn().mockResolvedValue(undefined),
    });
    const unsafeAssessment = readyAssessment(
      '回答可用。JSON对象仅包含所要求的字段。```json```'
    );
    if (unsafeAssessment.result?.competencySignals?.[0]) {
      unsafeAssessment.result.competencySignals[0].evidence =
        '方向成立。输出将是：```json```';
    }

    await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `Q${index + 1} \`\`\`json\`\`\``,
        assessmentInputMatches: true,
        metadata: { candidateAnswerText: '实际回答', interviewerAssessment: unsafeAssessment },
      })),
    });

    const payload = vi.mocked(aiExecutor.reviewSession).mock.calls[0]?.[0];
    expect(JSON.stringify(payload?.assessedCards)).not.toContain('```json');
    expect(JSON.stringify(payload?.assessedCards)).not.toContain('JSON对象');
    expect(JSON.stringify(payload?.assessedCards)).not.toContain('输出将是');
  });

  it('没有任何当前有效 v2 单卡时拒绝发起整轮 AI 请求', async () => {
    const reviewSession = vi.fn();
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor: { reviewSession },
      now: () => 200,
      updateSession: vi.fn(),
    });

    await expect(
      useCase.generate({
        session: { id: 'session-1', metadata: {} },
        cards: [
          {
            cardId: 'card-mismatch',
            order: 1,
            questionText: 'Q',
            assessmentInputMatches: false,
            metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
          },
        ],
      })
    ).rejects.toThrow('interviewer_assessment_required');
    expect(reviewSession).not.toHaveBeenCalled();
  });

  it('整轮 AI 解释失败时仍持久化客户端确定性报告', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor: {
        reviewSession: vi
          .fn()
          .mockResolvedValue(failedDelivery(new Error('provider failed'))),
      },
      now: () => 200,
      updateSession,
    });

    const outcome = await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `Q${index + 1}`,
        assessmentInputMatches: true,
        metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
      })),
    });

    expect(outcome).toMatchObject({
      result: {
        status: 'ready',
      },
      terminalEvent: {
        status: 'partial',
        hasUsableResult: true,
        persistence: 'succeeded',
      },
    });
    expect(updateSession).toHaveBeenCalledWith(
      'session-1',
      expect.objectContaining({
        metadata: expect.objectContaining({
          interviewerReview: expect.objectContaining({
            status: 'ready',
            result: expect.objectContaining({
              report: expect.objectContaining({
                aggregate: expect.objectContaining({ overallScore: 74 }),
                quality: expect.objectContaining({
                  narrativeStatus: 'error',
                  narrativeError: expect.objectContaining({
                    code: expect.any(String),
                    retryable: expect.any(Boolean),
                  }),
                }),
              }),
            }),
          }),
        }),
      })
    );
  });

  it('缺少统一业务交付对象时不走直接写入兜底', async () => {
    /** 中文：模拟执行器违反交付契约，未返回本次请求的业务交付对象。 */
    const reviewSession = vi.fn().mockResolvedValue(
      undefined as unknown as Awaited<
        ReturnType<InterviewerSessionReviewExecutor['reviewSession']>
      >
    );
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor: { reviewSession },
      now: () => 200,
      updateSession,
    });

    await expect(
      useCase.generate({
        session: { id: 'session-1', metadata: {} },
        cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
          cardId,
          order: index + 1,
          questionText: `Q${index + 1}`,
          assessmentInputMatches: true,
          metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
        })),
      })
    ).rejects.toThrow('interviewer_session_review_delivery_missing');
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('公共交付上下文失效时不写入迟到的整轮结果', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const reviewSession = vi.fn(async () =>
      createAiTaskBusinessDelivery({
        outcome: {
          status: 'complete',
          result: narrativeResult,
          terminalReason: 'completed',
        },
        // 中文：迟到结果测试绑定整轮面试官复盘的独立请求作用域。
        presentationScope: createTestAiTaskPresentationScope({
          sessionId: 'session-1',
          taskType: 'interviewer-session-review',
          target: 'session',
          requestIdPrefix: 'interviewer-session-review-invalid',
        }),
        context: {
          canCommit: () => false,
          acceptCommit: () => false,
          runGuardedCommit: vi.fn().mockResolvedValue(false),
          registerAfterCommit: vi.fn(),
          completeCommit: vi.fn().mockResolvedValue(false),
        },
      })
    );
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor: { reviewSession },
      now: () => 200,
      updateSession,
    });

    const outcome = await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `Q${index + 1}`,
        assessmentInputMatches: true,
        metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
      })),
    });

    expect(outcome).toBe('discarded');
    expect(updateSession).not.toHaveBeenCalled();
  });

  it('整轮面试官评价通过公共受保护提交边界写入', async () => {
    const updateSession = vi.fn().mockResolvedValue(undefined);
    const acceptCommit = vi.fn().mockReturnValue(true);
    const runGuardedCommit = vi.fn(async operation => {
      await operation();
      return true;
    });
    const reviewSession = vi.fn(async () =>
      createAiTaskBusinessDelivery({
        outcome: {
          status: 'complete',
          result: narrativeResult,
          terminalReason: 'completed',
        },
        // 中文：正常整轮提交测试使用另一条独立的请求作用域。
        presentationScope: createTestAiTaskPresentationScope({
          sessionId: 'session-1',
          taskType: 'interviewer-session-review',
          target: 'session',
          requestIdPrefix: 'interviewer-session-review-commit',
        }),
        context: {
          canCommit: vi.fn().mockReturnValue(true),
          acceptCommit,
          runGuardedCommit,
          registerAfterCommit: vi.fn(),
          completeCommit: vi.fn().mockResolvedValue(true),
        },
      })
    );
    const useCase = new InterviewerSessionReviewUseCase({
      aiExecutor: { reviewSession },
      now: () => 200,
      updateSession,
    });

    const outcome = await useCase.generate({
      session: { id: 'session-1', metadata: {} },
      cards: ['card-1', 'card-2', 'card-3'].map((cardId, index) => ({
        cardId,
        order: index + 1,
        questionText: `Q${index + 1}`,
        assessmentInputMatches: true,
        metadata: { candidateAnswerText: '实际回答', interviewerAssessment: readyAssessment() },
      })),
    });

    expect(outcome).toMatchObject({
      result: {
        status: 'ready',
      },
      terminalEvent: {
        status: 'completed',
        hasUsableResult: true,
        persistence: 'succeeded',
      },
    });
    expect(runGuardedCommit).toHaveBeenCalledOnce();
    expect(acceptCommit).not.toHaveBeenCalled();
    expect(updateSession).toHaveBeenCalledOnce();
  });
});

it('没有实际回答时不使用历史评分生成面试官整轮复盘', async () => {
  const reviewSession = vi.fn();
  const useCase = new InterviewerSessionReviewUseCase({ aiExecutor: { reviewSession }, updateSession: vi.fn(), now: () => 1 });
  await expect(useCase.generate({ session: { id: 's1', metadata: {} }, cards: [{ cardId: 'q1', questionText: '问题', metadata: { candidateAnswerText: ' ', interviewerAssessment: readyAssessment() } }] })).rejects.toThrow('interviewer_assessment_required');
  expect(reviewSession).not.toHaveBeenCalled();
});
