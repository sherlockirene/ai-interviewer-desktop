// 阶段推进必须由真实 Attempt、自评和 AI 复盘确定性计算。
import { describe, expect, it } from 'vitest';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import type {
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { evaluateReviewPlanStages } from '../ReviewPlanStageEvaluator';

const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: 'plan-1',
    status: 'active',
    currentVersionId: 'version-1',
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 2,
  },
  version: {
    id: 'version-1',
    planId: 'plan-1',
    versionNumber: 1,
    title: '三卡计划',
    goal: '逐步补齐回答',
    rationale: '真实复盘证据',
    durationDays: 7,
    dailyMinutes: 30,
    intensity: 'standard',
    successCriteria: [{ type: 'card_coverage', rate: 1 }],
    createdBy: 'ai',
    createdAt: 2,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '第一阶段',
      objective: '形成稳定框架',
      focusAreas: ['完整度'],
      successCriteria: [{ type: 'minimum_attempts', count: 2 }],
      kind: 'main',
    },
    {
      id: 'stage-2',
      planVersionId: 'version-1',
      order: 2,
      title: '第二阶段',
      objective: '稳定输出',
      focusAreas: ['可靠性'],
      successCriteria: [
        { type: 'rating_streak', rating: 'good', count: 1 },
      ],
      kind: 'main',
    },
  ],
  cards: [
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-1',
      priority: 'high',
      reason: '核心基础',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-2',
      cardId: 'card-2',
      priority: 'medium',
      reason: '后续强化',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
};

const attempt: PracticeAttempt = {
  id: 'attempt-1',
  cardId: 'card-1',
  planId: 'plan-1',
  planVersionId: 'version-1',
  answerText: '第一次回答',
  audioBindings: [],
  selfRating: 'good',
  cardSnapshot: {
    cardId: 'card-1',
    contentVersion: 1,
    questionText: '问题一',
    capturedAt: 1,
  },
  status: 'completed',
  startedAt: 10,
  completedAt: 20,
};

describe('evaluateReviewPlanStages', () => {
  it('程序阶段在没有有效练习时保持 0 项条件达成', () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0]!,
          successCriteria: [],
          policy: {
            policyVersion: 'stage-policy-v1',
            template: 'baseline',
            scope: 'all_cards',
            minCoverage: 1,
            minMastery: 55,
            maxWeakCardRate: 1,
            minSpacedRecallCoverage: 0,
            requireRecentPassForRiskCards: false,
            provenance: 'system_policy',
          },
        },
      ],
      cards: bundle.cards.map(card => ({
        ...card,
        stageId: 'stage-1',
      })),
    };

    const result = evaluateReviewPlanStages({
      bundle: policyBundle,
      attempts: [],
      reviewsByAttemptId: {},
      evaluatedAt: 30,
    });

    expect(result.stages[0]).toMatchObject({
      stageId: 'stage-1',
      status: 'active',
      satisfiedRuleCount: 0,
      totalRuleCount: 5,
      progressPercent: 0,
    });
    expect(result.policyEvaluations).toHaveLength(5);
    expect(result.policyEvaluations.every(item => !item.satisfied)).toBe(true);
  });

  it('练过一次不等于满足至少两次的阶段条件', () => {
    const result = evaluateReviewPlanStages({
      bundle,
      attempts: [attempt],
      reviewsByAttemptId: {},
      evaluatedAt: 30,
    });

    expect(result.currentStageId).toBe('stage-1');
    expect(result.progressPercent).toBe(0);
    expect(result.stages).toEqual([
      expect.objectContaining({
        stageId: 'stage-1',
        status: 'active',
        progressPercent: 0,
      }),
      expect.objectContaining({
        stageId: 'stage-2',
        status: 'pending',
        progressPercent: 0,
      }),
    ]);
    expect(result.ruleEvaluations[0]).toMatchObject({
      stageId: 'stage-1',
      satisfied: false,
      currentValue: 1,
      targetValue: 2,
    });
  });

  it('无文字和音频的未掌握记录不伪造阶段有效练习证据', () => {
    const result = evaluateReviewPlanStages({
      bundle,
      attempts: [
        attempt,
        {
          ...attempt,
          id: 'attempt-empty-again',
          answerText: '  ',
          audioBindings: [],
          selfRating: 'again',
          startedAt: 30,
          completedAt: 40,
        },
      ],
      reviewsByAttemptId: {},
      evaluatedAt: 50,
    });

    expect(result.ruleEvaluations[0]).toMatchObject({
      satisfied: false,
      currentValue: 1,
      evidenceAttemptIds: ['attempt-1'],
    });
  });

  it('只消费计划版本创建后的共享卡练习事实', () => {
    const versionCreatedAt = 100;
    const result = evaluateReviewPlanStages({
      bundle: {
        ...bundle,
        version: { ...bundle.version, createdAt: versionCreatedAt },
      },
      attempts: [
        {
          ...attempt,
          id: 'attempt-before-version',
          planId: 'plan-source',
          startedAt: 80,
          completedAt: 90,
        },
        {
          ...attempt,
          id: 'attempt-after-version',
          planId: 'plan-source',
          startedAt: 110,
          completedAt: 120,
        },
      ],
      reviewsByAttemptId: {},
      evaluatedAt: 130,
    });

    expect(result.ruleEvaluations[0]).toMatchObject({
      satisfied: false,
      currentValue: 1,
      evidenceAttemptIds: ['attempt-after-version'],
    });
  });

  it('优先使用程序阶段策略评估全卡掌握度和间隔回忆门槛', () => {
    const policyBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [
        {
          ...bundle.stages[0],
          successCriteria: [],
          policy: {
            policyVersion: 'stage-policy-v1',
            template: 'baseline',
            scope: 'all_cards',
            minCoverage: 1,
            minMastery: 60,
            maxWeakCardRate: 1,
            minSpacedRecallCoverage: 0,
            requireRecentPassForRiskCards: false,
            provenance: 'system_policy',
          },
        },
        {
          ...bundle.stages[1],
          successCriteria: [],
          policy: {
            policyVersion: 'stage-policy-v1',
            template: 'stabilize',
            scope: 'all_cards',
            minCoverage: 1,
            minMastery: 75,
            maxWeakCardRate: 0.25,
            minSpacedRecallCoverage: 0.6,
            requireRecentPassForRiskCards: true,
            provenance: 'system_policy',
          },
        },
      ],
      cards: [
        ...bundle.cards,
        {
          ...bundle.cards[1],
          cardId: 'card-3',
          stageId: 'stage-2',
        },
      ],
    };
    const attempts = [
      attempt,
      {
        ...attempt,
        id: 'attempt-2',
        cardId: 'card-2',
        completedAt: 30,
        startedAt: 20,
      },
      {
        ...attempt,
        id: 'attempt-3',
        cardId: 'card-3',
        completedAt: 40,
        startedAt: 30,
      },
    ];
    const review = (score: number): CardReviewMetadata => ({
      version: 2,
      status: 'ready',
      intent: '验证能力',
      expectedCapabilities: ['能力'],
      reviewFocus: '稳定回答',
      inputCompleteness: 'with_candidate_answer',
      inputHash: `hash-${score}`,
      scoreProfile: {
        rubricVersion: 1,
        dimensions: {
          relevance: { score },
          reliability: { score },
          coverage: { score },
          substantiation: { score },
          clarity: { score },
        },
        contributions: {
          relevance: score * 0.15,
          reliability: score * 0.3,
          coverage: score * 0.2,
          substantiation: score * 0.2,
          clarity: score * 0.15,
        },
        totalScore: score,
        scoreBand: 'good',
      },
    });

    const result = evaluateReviewPlanStages({
      bundle: policyBundle,
      attempts,
      reviewsByAttemptId: {
        'attempt-1': review(80),
        'attempt-2': review(70),
        'attempt-3': review(90),
      },
      reviewLogs: [
        {
          id: 'log-1',
          cardId: 'card-1',
          attemptId: 'attempt-1',
          rating: 'good',
          reviewedAt: 20,
          stateBefore: {
            cardId: 'card-1',
            state: 'review',
            dueAt: 10,
            stability: 2,
            difficulty: 5,
            elapsedDays: 1,
            scheduledDays: 1,
            learningSteps: 0,
            repetitions: 1,
            lapses: 0,
            lastReviewedAt: 5,
            schedulerVersion: 'fsrs-v1',
            version: 1,
          },
          stateAfter: {
            cardId: 'card-1',
            state: 'review',
            dueAt: 30,
            stability: 4,
            difficulty: 5,
            elapsedDays: 1,
            scheduledDays: 1,
            learningSteps: 0,
            repetitions: 2,
            lapses: 0,
            lastReviewedAt: 20,
            schedulerVersion: 'fsrs-v1',
            version: 2,
          },
          schedulerVersion: 'fsrs-v1',
        },
      ],
      evaluatedAt: 50,
    });

    expect(result.policyEvaluations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stageId: 'stage-1',
          gate: 'coverage',
          satisfied: true,
          currentValue: 1,
          targetValue: 1,
        }),
        expect.objectContaining({
          stageId: 'stage-2',
          gate: 'spaced_recall_coverage',
          satisfied: false,
          currentValue: 1 / 3,
          targetValue: 0.6,
        }),
      ])
    );
    expect(result.stages).toEqual([
      expect.objectContaining({
        stageId: 'stage-1',
        status: 'completed',
        progressPercent: 100,
      }),
      expect.objectContaining({
        stageId: 'stage-2',
        status: 'active',
        progressPercent: 80,
      }),
    ]);
  });

  it('迁移阶段存在到期卡时，必须完成到期卡门控才能结束阶段', () => {
    const transferBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [{
        ...bundle.stages[0]!,
        successCriteria: [],
        policy: {
          policyVersion: 'stage-policy-v1',
          template: 'transfer',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: 85,
          maxWeakCardRate: 0.1,
          minSpacedRecallCoverage: 0.8,
          requireRecentPassForRiskCards: true,
          provenance: 'system_policy',
        },
      }],
      cards: [bundle.cards[0]!],
    };
    const result = evaluateReviewPlanStages({
      bundle: transferBundle,
      attempts: [attempt],
      reviewsByAttemptId: {
        'attempt-1': {
          version: 2,
          status: 'ready',
          intent: '验证能力',
          expectedCapabilities: ['能力'],
          reviewFocus: '稳定回答',
          inputCompleteness: 'with_candidate_answer',
          inputHash: 'transfer-review',
          scoreProfile: {
            rubricVersion: 1,
            dimensions: {
              relevance: { score: 100 },
              reliability: { score: 100 },
              coverage: { score: 100 },
              substantiation: { score: 100 },
              clarity: { score: 100 },
            },
            contributions: {
              relevance: 20,
              reliability: 20,
              coverage: 20,
              substantiation: 20,
              clarity: 20,
            },
            totalScore: 100,
            scoreBand: 'strong',
          },
        },
      },
      dueCardIds: ['card-1'],
      completedDueCardIds: [],
      reviewLogs: [{
        id: 'transfer-log',
        cardId: 'card-1',
        attemptId: 'attempt-1',
        rating: 'good',
        reviewedAt: 20,
        stateBefore: {
          cardId: 'card-1',
          state: 'review',
          dueAt: 10,
          stability: 2,
          difficulty: 5,
          elapsedDays: 1,
          scheduledDays: 1,
          learningSteps: 0,
          repetitions: 1,
          lapses: 0,
          lastReviewedAt: 5,
          schedulerVersion: 'fsrs-v1',
          version: 1,
        },
        stateAfter: {
          cardId: 'card-1',
          state: 'review',
          dueAt: 30,
          stability: 4,
          difficulty: 5,
          elapsedDays: 1,
          scheduledDays: 1,
          learningSteps: 0,
          repetitions: 2,
          lapses: 0,
          lastReviewedAt: 20,
          schedulerVersion: 'fsrs-v1',
          version: 2,
        },
        schedulerVersion: 'fsrs-v1',
      }],
      evaluatedAt: 30,
    });

    expect(result.policyEvaluations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          stageId: 'stage-1',
          gate: 'due_completion',
          satisfied: false,
          currentValue: 0,
          targetValue: 1,
        }),
      ])
    );
    expect(result.stages[0]).toMatchObject({
      status: 'active',
      progressPercent: 83,
    });
  });

  it('迁移阶段没有到期卡时，到期卡门控视为满足', () => {
    const transferBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [{
        ...bundle.stages[0]!,
        successCriteria: [],
        policy: {
          policyVersion: 'stage-policy-v1',
          template: 'transfer',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: 85,
          maxWeakCardRate: 0.1,
          minSpacedRecallCoverage: 0.8,
          requireRecentPassForRiskCards: true,
          provenance: 'system_policy',
        },
      }],
      cards: [bundle.cards[0]!],
    };
    const result = evaluateReviewPlanStages({
      bundle: transferBundle,
      attempts: [attempt],
      reviewsByAttemptId: {},
      evaluatedAt: 30,
    });

    expect(result.policyEvaluations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          gate: 'due_completion',
          satisfied: true,
          currentValue: 1,
          targetValue: 1,
        }),
      ])
    );
  });

  it('迁移阶段的到期卡全部完成时，到期卡门控视为满足', () => {
    const transferBundle: ReviewPlanVersionBundle = {
      ...bundle,
      stages: [{
        ...bundle.stages[0]!,
        successCriteria: [],
        policy: {
          policyVersion: 'stage-policy-v1',
          template: 'transfer',
          scope: 'all_cards',
          minCoverage: 1,
          minMastery: 55,
          maxWeakCardRate: 1,
          minSpacedRecallCoverage: 0,
          requireRecentPassForRiskCards: false,
          provenance: 'system_policy',
        },
      }],
      cards: [bundle.cards[0]!],
    };
    const result = evaluateReviewPlanStages({
      bundle: transferBundle,
      attempts: [attempt],
      reviewsByAttemptId: {},
      dueCardIds: ['card-1'],
      completedDueCardIds: ['card-1'],
      evaluatedAt: 30,
    });

    expect(result.policyEvaluations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          gate: 'due_completion',
          satisfied: true,
          currentValue: 1,
          targetValue: 1,
          evidenceAttemptIds: ['attempt-1'],
        }),
      ])
    );
  });
});
