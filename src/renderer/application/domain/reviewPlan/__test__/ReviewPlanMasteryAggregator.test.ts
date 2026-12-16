// 复习计划卡片掌握度与间隔回忆确定性聚合测试。
import { describe, expect, it } from 'vitest';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { buildReviewScoreProfile } from 'renderer/application/domain/replay/scoring';
import type {
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { aggregateReviewPlanMastery } from '../ReviewPlanMasteryAggregator';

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
    goal: '稳定回答',
    rationale: '测试计划',
    durationDays: 7,
    dailyMinutes: 30,
    intensity: 'standard',
    successCriteria: [],
    createdBy: 'system',
    createdAt: 2,
  },
  stages: [],
  cards: [
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-1',
      priority: 'high',
      reason: '核心问题',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-2',
      priority: 'medium',
      reason: '补充问题',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'card-3',
      priority: 'low',
      reason: '待复习问题',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
};

const createAttempt = (
  /** 练习标识。 */ id: string,
  /** 卡片标识。 */ cardId: string,
  /** 完成时间。 */ completedAt: number,
  /** 用户自评。 */ selfRating?: PracticeAttempt['selfRating']
): PracticeAttempt => ({
  id,
  cardId,
  planId: 'plan-1',
  planVersionId: 'version-1',
  answerText: `${cardId} 的回答`,
  audioBindings: [],
  selfRating,
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `${cardId} 的问题`,
    capturedAt: completedAt - 10,
  },
  status: 'completed',
  startedAt: completedAt - 10,
  completedAt,
});

const createReview = (
  /** AI 总分；所有五维使用同一分数以便测试聚合。 */ score: number
): CardReviewMetadata => ({
  version: 2,
  status: 'ready',
  intent: '验证能力',
  expectedCapabilities: ['能力判断'],
  reviewFocus: '保留证据',
  inputCompleteness: 'with_candidate_answer',
  inputHash: `hash-${score}`,
  scoreProfile: buildReviewScoreProfile({
    relevance: { score },
    reliability: { score },
    coverage: { score },
    substantiation: { score },
    clarity: { score },
  }),
});

const createReviewLog = (
  /** 练习标识。 */ attemptId: string,
  /** 卡片标识。 */ cardId: string,
  /** 状态迁移时间。 */ reviewedAt: number
): CardReviewLog => ({
  id: `log-${attemptId}`,
  cardId,
  attemptId,
  rating: 'good',
  reviewedAt,
  stateBefore: {
    cardId,
    state: 'review',
    dueAt: reviewedAt - 86_400_000,
    stability: 2,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 1,
    learningSteps: 0,
    repetitions: 1,
    lapses: 0,
    lastReviewedAt: reviewedAt - 172_800_000,
    schedulerVersion: 'fsrs-v1',
    version: 1,
  },
  stateAfter: {
    cardId,
    state: 'review',
    dueAt: reviewedAt + 172_800_000,
    stability: 4,
    difficulty: 5,
    elapsedDays: 2,
    scheduledDays: 2,
    learningSteps: 0,
    repetitions: 2,
    lapses: 0,
    lastReviewedAt: reviewedAt,
    schedulerVersion: 'fsrs-v1',
    version: 2,
  },
  schedulerVersion: 'fsrs-v1',
});

describe('aggregateReviewPlanMastery', () => {
  it('按每张卡最新回答聚合覆盖、掌握度、低掌握比例和来源', () => {
    const result = aggregateReviewPlanMastery({
      bundle,
      attempts: [
        createAttempt('attempt-1-old', 'card-1', 10, 'hard'),
        createAttempt('attempt-1-new', 'card-1', 30, 'easy'),
        createAttempt('attempt-2', 'card-2', 20, 'hard'),
      ],
      reviewsByAttemptId: {
        'attempt-1-old': createReview(70),
        'attempt-1-new': createReview(90),
        'attempt-2': {
          ...createReview(50),
          scoreProfile: undefined,
        },
      },
      reviewLogs: [createReviewLog('attempt-1-new', 'card-1', 30)],
      evaluatedAt: 40,
    });

    expect(result).toMatchObject({
      cardCount: 3,
      practicedCardCount: 2,
      coverage: 2 / 3,
      mastery: 70,
      weakCardCount: 1,
      weakCardRate: 1 / 3,
      spacedRecallCardCount: 1,
      spacedRecallCoverage: 1 / 3,
      riskCardIds: ['card-2', 'card-3'],
    });
    expect(result.cards).toEqual([
      expect.objectContaining({
        cardId: 'card-1',
        score: 90,
        source: 'ai_and_self',
        lowConfidence: false,
        latestAttemptId: 'attempt-1-new',
        spacedRecall: true,
        risk: false,
      }),
      expect.objectContaining({
        cardId: 'card-2',
        score: 50,
        source: 'self',
        lowConfidence: true,
        spacedRecall: false,
        risk: true,
      }),
      expect.objectContaining({
        cardId: 'card-3',
        source: 'none',
        practiced: false,
        risk: true,
      }),
    ]);
  });

  it('最近两次练习中出现重来时仍标记风险，不能被一次补强好评掩盖', () => {
    const result = aggregateReviewPlanMastery({
      bundle,
      attempts: [
        createAttempt('attempt-1-baseline', 'card-1', 10, 'good'),
        createAttempt('attempt-1-again', 'card-1', 20, 'again'),
        {
          ...createAttempt('attempt-1-reinforcement', 'card-1', 30, 'good'),
          practiceMode: 'reinforcement',
        },
      ],
      reviewsByAttemptId: {},
      evaluatedAt: 40,
    });

    expect(result.cards).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          cardId: 'card-1',
          latestRating: 'good',
          risk: true,
        }),
      ])
    );
  });

  it('忽略计划版本前和未完成的练习，不把缺失评分当成零分', () => {
    const result = aggregateReviewPlanMastery({
      bundle,
      attempts: [
        {
          ...createAttempt('attempt-before', 'card-1', 1, 'good'),
          completedAt: 1,
        },
        {
          ...createAttempt('attempt-draft', 'card-2', 20, 'good'),
          status: 'draft',
        },
      ],
      reviewsByAttemptId: {},
      evaluatedAt: 30,
    });

    expect(result).toMatchObject({
      practicedCardCount: 0,
      coverage: 0,
      mastery: 0,
      weakCardCount: 0,
      weakCardRate: 0,
    });
    expect(result.cards).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ cardId: 'card-1', source: 'none' }),
        expect.objectContaining({ cardId: 'card-2', source: 'none' }),
      ])
    );
  });

  it('历史上曾完成间隔回忆后再次即时强化，仍保留间隔回忆覆盖证据', () => {
    const firstAttempt = createAttempt('attempt-spaced', 'card-1', 100, 'good');
    const laterAttempt = createAttempt('attempt-reinforce', 'card-1', 110, 'good');
    const spacedLog = createReviewLog('attempt-spaced', 'card-1', 100);
    const immediateLog: CardReviewLog = {
      ...createReviewLog('attempt-reinforce', 'card-1', 110),
      stateBefore: {
        ...spacedLog.stateAfter,
        dueAt: 1_000,
        lastReviewedAt: 100,
      },
    };

    const result = aggregateReviewPlanMastery({
      bundle,
      attempts: [firstAttempt, laterAttempt],
      reviewsByAttemptId: {
        'attempt-spaced': createReview(80),
        'attempt-reinforce': createReview(85),
      },
      reviewLogs: [spacedLog, immediateLog],
      evaluatedAt: 120,
    });

    expect(result.cards[0]).toMatchObject({
      cardId: 'card-1',
      latestAttemptId: 'attempt-reinforce',
      spacedRecall: true,
    });
    expect(result.spacedRecallCardCount).toBe(1);
  });
});
