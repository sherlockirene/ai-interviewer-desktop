// 复习计划生命周期矩阵：用真实领域队列和展示映射锁定不同规模计划的逐卡语义。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import type { CardReviewMetadata } from 'renderer/application/domain/replay/review/types';
import { buildReviewScoreProfile } from 'renderer/application/domain/replay/scoring';
import { compileReviewPlanStagePolicies } from 'renderer/application/domain/reviewPlan/ReviewPlanStagePolicyCompiler';
import { calculateReviewPlanRecommendationSchedule } from 'renderer/application/domain/reviewPlan/ReviewPlanRecommendationSchedule';
import type {
  CardMemoryState,
  PracticeAttempt,
  ReviewPlanExamResult,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { evaluateReviewPlanTrainingPath } from 'renderer/application/domain/reviewPlan/ReviewPlanTrainingPath';
import { generateDailyReviewQueue } from 'renderer/application/domain/reviewPlan/ReviewQueueService';
import { aggregateReviewPlanProgress } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import { mapNextAction } from '../reviewPlanActionMapper';
import { mapReviewPlanQueue } from '../reviewPlanQueueMapper';

const DAY_MS = 86_400_000;
const NOW = Date.parse('2026-08-20T09:00:00+08:00');
const DAY_START = Date.parse('2026-08-20T00:00:00+08:00');
const DAY_END = Date.parse('2026-08-20T23:59:59+08:00');
const CARD_COUNTS = [1, 5, 15, 30] as const;
const DURATIONS = [3, 7, 10, 14, 21] as const;
const BASELINE_DAYS_BY_DURATION = Object.fromEntries(
  DURATIONS.map(durationDays => [
    durationDays,
    calculateReviewPlanRecommendationSchedule({
      startAt: DAY_START,
      durationDays,
      cardIds: ['card-1'],
    }).stageWindows[0]?.dayCount ?? 1,
  ])
) as Record<(typeof DURATIONS)[number], number>;
const MATRIX = CARD_COUNTS.flatMap(cardCount =>
  DURATIONS.map(durationDays => ({
    cardCount,
    durationDays,
    baselineDays: BASELINE_DAYS_BY_DURATION[durationDays],
  }))
);

const expectSameCardSet = (
  actualCardIds: readonly string[],
  expectedCardIds: readonly string[]
) => {
  expect(actualCardIds).toHaveLength(expectedCardIds.length);
  expect(new Set(actualCardIds)).toEqual(new Set(expectedCardIds));
};

const expectedBaselineRecommendations = (
  cardCount: number,
  baselineDays: number
) => {
  const recommendations: Array<{ kind: 'today' | 'ahead'; dayIndex: number }> = [];
  let nextCardIndex = 0;
  for (let dayIndex = 1; dayIndex <= baselineDays; dayIndex += 1) {
    const remainingCards = cardCount - nextCardIndex;
    const remainingDays = baselineDays - dayIndex + 1;
    const dailyCount = Math.ceil(remainingCards / remainingDays);
    for (let offset = 0; offset < dailyCount; offset += 1) {
      recommendations.push({
        kind: dayIndex === 1 ? 'today' : 'ahead',
        dayIndex,
      });
      nextCardIndex += 1;
    }
  }
  return recommendations;
};

const createBundle = (
  cardCount: number,
  durationDays: number,
  createdAt: number
): ReviewPlanVersionBundle => {
  const planId = `lifecycle-${cardCount}-${durationDays}`;
  const versionId = `${planId}-version`;
  const cardIds = Array.from({ length: cardCount }, (_, index) => `card-${index + 1}`);
  const schedule = calculateReviewPlanRecommendationSchedule({
    startAt: createdAt,
    durationDays,
    cardIds,
  });
  const compiled = compileReviewPlanStagePolicies({
    cardCount,
    durationDays,
    dailyMinutes: schedule.dailyMinutes,
    intensity: 'standard',
  });
  return {
    plan: {
      id: planId,
      status: 'active',
      currentVersionId: versionId,
      graphSchemaVersion: 1,
      createdAt,
      updatedAt: createdAt,
    },
    version: {
      id: versionId,
      planId,
      versionNumber: 1,
      title: `${cardCount} 卡生命周期矩阵`,
      goal: '验证计划生命周期',
      rationale: '确定性矩阵夹具',
      durationDays,
      dailyMinutes: schedule.dailyMinutes,
      intensity: 'standard',
      successCriteria: [{ type: 'card_coverage', rate: 1 }],
      createdBy: 'system',
      createdAt,
    },
    stages: [
      {
        id: `${versionId}-baseline`,
        planVersionId: versionId,
        order: 1,
        title: '基线摸底',
        objective: '完成首次作答',
        focusAreas: [],
        successCriteria: [],
        kind: 'main',
        policy: compiled.stages[0]?.policy,
      },
      {
        id: `${versionId}-focus`,
        planVersionId: versionId,
        order: 2,
        title: '重点强化',
        objective: '清除薄弱卡缺口',
        focusAreas: [],
        successCriteria: [],
        kind: 'main',
        policy: compiled.stages[1]?.policy,
      },
      {
        id: `${versionId}-exam`,
        planVersionId: versionId,
        order: 3,
        title: '模拟考试',
        objective: '完成全卡考试',
        focusAreas: [],
        successCriteria: [],
        kind: 'main',
        policy: compiled.stages[2]?.policy,
      },
    ],
    cards: cardIds.map((cardId, index) => ({
      planVersionId: versionId,
      stageId: `${versionId}-baseline`,
      cardId,
      priority: index < 2 ? 'high' : 'medium',
      reason: '生命周期矩阵卡',
      source: 'existing_card' as const,
    })),
    newCardIntents: [],
  };
};

const createAttempt = (
  bundle: ReviewPlanVersionBundle,
  cardId: string,
  completedAt: number,
  selfRating: PracticeAttempt['selfRating'],
  practiceMode: PracticeAttempt['practiceMode'] = 'scheduled'
): PracticeAttempt => ({
  id: `${practiceMode}:${bundle.plan.id}:${cardId}:${completedAt}`,
  cardId,
  planId: bundle.plan.id,
  planVersionId: bundle.version.id,
  practiceMode,
  answerText: `回答 ${cardId}`,
  audioBindings: [],
  selfRating,
  cardSnapshot: {
    cardId,
    contentVersion: 1,
    questionText: `问题 ${cardId}`,
    capturedAt: completedAt - 1,
  },
  status: 'completed',
  startedAt: completedAt - 1,
  completedAt,
});

const createReview = (score = 80): CardReviewMetadata => ({
  version: 2,
  status: 'ready',
  intent: '验证阶段掌握度',
  expectedCapabilities: ['回答核心问题'],
  reviewFocus: '保留有效证据',
  inputCompleteness: 'with_candidate_answer',
  inputHash: `lifecycle-matrix-${score}`,
  scoreProfile: buildReviewScoreProfile({
    relevance: { score },
    reliability: { score },
    coverage: { score },
    substantiation: { score },
    clarity: { score },
  }),
});

const createMemory = (
  cardId: string,
  dueAt: number
): CardMemoryState => ({
  cardId,
  state: 'review',
  dueAt,
  stability: 2,
  difficulty: 5,
  elapsedDays: 1,
  scheduledDays: 2,
  learningSteps: 0,
  repetitions: 1,
  lapses: 0,
  lastReviewedAt: NOW - DAY_MS,
  schedulerVersion: 'fsrs-v1',
  version: 1,
});

const buildBaseline = (bundle: ReviewPlanVersionBundle) => {
  const attempts = bundle.cards.map((card, index) =>
    createAttempt(
      bundle,
      card.cardId,
      NOW - DAY_MS - 10_000 + index,
      'good'
    )
  );
  return {
    attempts,
    reviewsByAttemptId: Object.fromEntries(
      attempts.map(attempt => [attempt.id, createReview()])
    ),
    memoryStates: bundle.cards.map(card =>
      createMemory(card.cardId, NOW + 2 * DAY_MS)
    ),
  };
};

const createExamResult = (
  bundle: ReviewPlanVersionBundle,
  failedCardIds: readonly string[]
): ReviewPlanExamResult => {
  const cardIds = bundle.cards.map(card => card.cardId);
  return {
    id: `exam-${bundle.plan.id}`,
    planVersionId: bundle.version.id,
    completedAt: NOW - 1_000,
    attemptedCardIds: cardIds,
    passedCardIds: cardIds.filter(cardId => !failedCardIds.includes(cardId)),
    failedCardIds: [...failedCardIds],
    passRate: (cardIds.length - failedCardIds.length) / cardIds.length,
    minimumPassRate: 0.8,
    passed: failedCardIds.length === 0,
  };
};

const mapQueue = (input: {
  bundle: ReviewPlanVersionBundle;
  attempts?: PracticeAttempt[];
  memoryStates?: CardMemoryState[];
  reviewsByAttemptId?: Readonly<Record<string, CardReviewMetadata>>;
  examResults?: ReviewPlanExamResult[];
  clock?: Partial<{
    dayStartsAt: number;
    dayEndsAt: number;
    generatedAt: number;
    now: number;
  }>;
}) => {
  const attempts = input.attempts ?? [];
  const memoryStates = input.memoryStates ?? [];
  const reviewsByAttemptId = input.reviewsByAttemptId ?? {};
  const dayStartsAt = input.clock?.dayStartsAt ?? DAY_START;
  const dayEndsAt = input.clock?.dayEndsAt ?? DAY_END;
  const generatedAt = input.clock?.generatedAt ?? NOW;
  const now = input.clock?.now ?? generatedAt;
  const queue = generateDailyReviewQueue({
    queueDate: '2026-08-20',
    dayStartsAt,
    dayEndsAt,
    generatedAt,
    bundles: [input.bundle],
    attempts,
    memoryStates,
    reviewsByAttemptId,
    examResultsByPlanId: {
      [input.bundle.plan.id]: input.examResults ?? [],
    },
  });
  const trainingPath = evaluateReviewPlanTrainingPath({
    bundle: input.bundle,
    attempts,
    reviewsByAttemptId,
    examResults: input.examResults,
    evaluatedAt: generatedAt,
  });
  const progress = aggregateReviewPlanProgress({
    bundle: input.bundle,
    queue,
    attempts,
    memoryStates,
    now: generatedAt,
  });
  const mapped = mapReviewPlanQueue({
    bundle: input.bundle,
    availableBundles: [input.bundle],
    queue,
    memoryStates,
    progress,
    trainingPath,
    cardTitles: Object.fromEntries(
      input.bundle.cards.map(card => [card.cardId, card.cardId])
    ),
    now,
  });
  return {
    trainingPath,
    mapped,
    nextAction: mapNextAction({
      planStatus: input.bundle.plan.status,
      readyQueue: mapped.readyQueue,
      laterQueue: mapped.laterQueue,
      now,
      trainingAction: trainingPath.action,
      examCardCount: trainingPath.examCardIds.length,
    }),
  };
};

describe('reviewPlan lifecycle matrix', () => {
  it.each(MATRIX)('$cardCount 张卡 / $durationDays 天：矩阵夹具使用真实创建策略和建议时长', ({
    cardCount,
    durationDays,
  }) => {
    const bundle = createBundle(cardCount, durationDays, DAY_START);
    const cardIds = bundle.cards.map(card => card.cardId);
    const schedule = calculateReviewPlanRecommendationSchedule({
      startAt: DAY_START,
      durationDays,
      cardIds,
    });
    const compiled = compileReviewPlanStagePolicies({
      cardCount,
      durationDays,
      dailyMinutes: schedule.dailyMinutes,
      intensity: 'standard',
    });

    expect(bundle.version.dailyMinutes).toBe(schedule.dailyMinutes);
    expect(bundle.stages.map(stage => stage.policy)).toEqual(
      compiled.stages.map(stage => stage.policy)
    );
  });

  it('矩阵夹具包含多张高优先级卡，能验证高优先级分母', () => {
    const bundle = createBundle(5, 3, DAY_START);

    expect(
      bundle.cards.filter(card => card.priority === 'high')
    ).toHaveLength(2);
  });

  it.each([0, 1, 2, 5] as const)(
    '5 张卡 / %s 张高优先级卡：单张高优先级失败时只阻塞对应门槛',
    highPriorityCount => {
      const baseBundle = createBundle(5, 3, DAY_START - DAY_MS);
      const bundle: ReviewPlanVersionBundle = {
        ...baseBundle,
        cards: baseBundle.cards.map((card, index) => ({
          ...card,
          priority: index < highPriorityCount ? 'high' : 'medium',
        })),
      };
      const baseline = buildBaseline(bundle);
      const failedCardId = 'card-1';
      const failedAttempt = baseline.attempts.find(
        attempt => attempt.cardId === failedCardId
      );
      expect(failedAttempt).toBeDefined();
      const attempts = baseline.attempts.map(attempt =>
        attempt.cardId === failedCardId
          ? { ...attempt, selfRating: 'hard' as const }
          : attempt
      );
      const reviewsByAttemptId = {
        ...baseline.reviewsByAttemptId,
        ...(failedAttempt
          ? { [failedAttempt.id]: createReview(40) }
          : {}),
      };
      const result = evaluateReviewPlanTrainingPath({
        bundle,
        attempts,
        reviewsByAttemptId,
        evaluatedAt: NOW,
      });

      expect(result.focusGates).toMatchObject({
        highPriorityCardCount: highPriorityCount,
        highPriorityPassedCount:
          highPriorityCount > 0 ? highPriorityCount - 1 : 0,
        highPriorityPassed: highPriorityCount === 0,
        overallPassRate: 0.8,
      });
      expect(result.stage).toBe(
        highPriorityCount === 0 ? 'exam' : 'focus'
      );
    }
  );

  it('考试失败的普通卡不降低高优先级门槛，但仍只回退失败卡', () => {
    const bundle = createBundle(5, 3, DAY_START - DAY_MS);
    const baseline = buildBaseline(bundle);
    const result = evaluateReviewPlanTrainingPath({
      bundle,
      attempts: baseline.attempts,
      reviewsByAttemptId: baseline.reviewsByAttemptId,
      examResults: [createExamResult(bundle, ['card-3'])],
      evaluatedAt: NOW,
    });

    expect(result).toMatchObject({
      stage: 'focus',
      focusCardIds: ['card-3'],
      focusGates: {
        highPriorityCardCount: 2,
        highPriorityPassedCount: 2,
        highPriorityPassed: true,
        overallPassRate: 0.8,
      },
    });
  });

  it.each(MATRIX)('$cardCount 张卡 / $durationDays 天：基线逐卡释放并标注建议日', ({
    cardCount,
    durationDays,
    baselineDays,
  }) => {
    const bundle = createBundle(cardCount, durationDays, DAY_START);
    const result = mapQueue({ bundle });
    const cardIds = bundle.cards.map(card => card.cardId);

    expect(result.trainingPath).toMatchObject({
      stage: 'baseline',
      action: 'practice',
      baselineCompletedCardCount: 0,
    });
    expectSameCardSet(
      result.mapped.readyQueue.map(item => item.cardId),
      cardIds
    );
    const expectedRecommendations = expectedBaselineRecommendations(
      cardCount,
      baselineDays
    );
    const recommendationByCardId = new Map(
      cardIds.map((cardId, index) => [cardId, expectedRecommendations[index]])
    );
    for (const item of result.mapped.readyQueue) {
      expect(item.reasonLabels).toEqual(['首次复习']);
      expect(item.recommendation).toEqual(recommendationByCardId.get(item.cardId));
      expect(item.mode).toBe('scheduled');
      expect(item.stageLabel).toContain('基线摸底');
    }
    expect(result.nextAction).toMatchObject({
      state: 'ready',
      title: '继续今日复习',
      action: 'practice',
      remainingCount: expectedRecommendations.filter(
        recommendation => recommendation.kind === 'today'
      ).length,
    });
  });

  it.each(MATRIX)('$cardCount 张卡 / $durationDays 天：强化只入队薄弱卡并保留正式排期', ({
    cardCount,
    durationDays,
  }) => {
    const bundle = createBundle(cardCount, durationDays, DAY_START - DAY_MS);
    const baseline = buildBaseline(bundle);
    const focusAttempt = createAttempt(
      bundle,
      'card-1',
      NOW - DAY_MS - 2_000,
      'again',
      'reinforcement'
    );
    const result = mapQueue({
      bundle,
      ...baseline,
      attempts: [...baseline.attempts, focusAttempt],
    });

    expect(result.trainingPath).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: ['card-1'],
    });
    expect(result.mapped.readyQueue.map(item => item.cardId)).toEqual(['card-1']);
    expect(result.mapped.readyQueue[0]).toMatchObject({
      reasonLabels: ['阶段补强', '后续排期'],
      recommendation: { kind: 'today', dayIndex: 1 },
      mode: 'reinforcement',
      availability: 'ready',
      stageLabel: '第 1 阶段 · 基线摸底',
    });
    expectSameCardSet(
      result.mapped.laterQueue.map(item => item.cardId),
      bundle.cards.slice(1).map(card => card.cardId)
    );
    expect(result.nextAction).toMatchObject({
      state: 'ready',
      title: '继续今日复习',
      action: 'practice',
      remainingCount: 1,
    });
    for (const item of result.mapped.laterQueue) {
      expect(item.reasonLabels).toEqual(['后续排期']);
      expect(item.availability).toBe('later');
      expect(item.mode).toBe('scheduled');
    }
  });

  it.each(MATRIX.filter(({ cardCount }) => cardCount >= 5))(
    '$cardCount 张卡 / $durationDays 天：多张薄弱卡全部进入强化队列且各自保留来源标签',
    ({ cardCount, durationDays }) => {
      const bundle = createBundle(cardCount, durationDays, DAY_START - DAY_MS);
      const baseline = buildBaseline(bundle);
      const focusCardIds = ['card-1', 'card-2', 'card-3'];
      const focusAttempts = focusCardIds.map((cardId, index) =>
        createAttempt(
          bundle,
          cardId,
          NOW - DAY_MS - 2_000 + index,
          'again',
          'reinforcement'
        )
      );
      const result = mapQueue({
        bundle,
        ...baseline,
        attempts: [...baseline.attempts, ...focusAttempts],
      });

      expect(result.trainingPath).toMatchObject({
        stage: 'focus',
        action: 'practice',
        focusCardIds,
      });
      expect(result.mapped.readyQueue.map(item => item.cardId)).toEqual(
        focusCardIds
      );
      expect(
        result.mapped.readyQueue.every(item =>
          item.reasonLabels.includes('阶段补强') &&
          item.reasonLabels.includes('后续排期') &&
          item.mode === 'reinforcement'
        )
      ).toBe(true);
      expect(
        result.mapped.readyQueue.filter(
          item => item.recommendation?.kind === 'today'
        )
      ).toHaveLength(Math.min(3, Math.ceil(3 / Math.max(1, durationDays - 1))));
      expect(
        result.mapped.readyQueue.filter(
          item => item.recommendation?.kind === 'ahead'
        )
      ).toHaveLength(
        3 - Math.min(3, Math.ceil(3 / Math.max(1, durationDays - 1)))
      );
    }
  );

  it('提前或延后进入重点强化时，建议批次按剩余计划日重新分配', () => {
    const bundle = createBundle(5, 7, DAY_START - DAY_MS);
    const baseline = buildBaseline(bundle);
    const focusAttempts = ['card-1', 'card-2', 'card-3'].map((cardId, index) =>
      createAttempt(
        bundle,
        cardId,
        NOW - DAY_MS - 2_000 + index,
        'again',
        'reinforcement'
      )
    );
    const attempts = [...baseline.attempts, ...focusAttempts];
    const earlyDay = DAY_START;
    const lateDay = DAY_START + 7 * DAY_MS;
    const early = mapQueue({
      bundle,
      ...baseline,
      attempts,
      clock: {
        dayStartsAt: earlyDay,
        dayEndsAt: earlyDay + DAY_MS - 1,
        generatedAt: earlyDay + 9 * 60 * 60 * 1_000,
      },
    });
    const late = mapQueue({
      bundle,
      ...baseline,
      attempts,
      clock: {
        dayStartsAt: lateDay,
        dayEndsAt: lateDay + DAY_MS - 1,
        generatedAt: lateDay + 9 * 60 * 60 * 1_000,
      },
    });

    expect(early.trainingPath.stage).toBe('focus');
    expect(
      early.mapped.readyQueue.filter(
        item => item.recommendation?.kind === 'today'
      )
    ).toHaveLength(1);
    expect(
      early.mapped.readyQueue.filter(
        item => item.recommendation?.kind === 'ahead'
      )
    ).toHaveLength(2);
    expect(early.nextAction).toMatchObject({
      title: '继续今日复习',
      action: 'practice',
      remainingCount: 1,
    });
    expect(
      late.mapped.readyQueue.filter(
        item => item.recommendation?.kind === 'today'
      )
    ).toHaveLength(3);
    expect(
      late.mapped.readyQueue.some(
        item => item.recommendation?.kind === 'ahead'
      )
    ).toBe(false);
    expect(late.nextAction).toMatchObject({
      title: '继续今日复习',
      action: 'practice',
      remainingCount: 5,
    });
  });

  it.each(MATRIX)('$cardCount 张卡 / $durationDays 天：强化达标后考试覆盖全部计划卡', ({
    cardCount,
    durationDays,
  }) => {
    const bundle = createBundle(cardCount, durationDays, DAY_START - DAY_MS);
    const baseline = buildBaseline(bundle);
    const examReady = mapQueue({ bundle, ...baseline });

    expect(examReady.trainingPath).toMatchObject({
      stage: 'exam',
      action: 'exam',
      examCardIds: bundle.cards.map(card => card.cardId),
    });
    expect(examReady.nextAction).toMatchObject({
      state: 'ready',
      title: '开始模拟考试',
      action: 'exam',
      remainingCount: cardCount,
    });

    const passed = mapQueue({
      bundle,
      ...baseline,
      examResults: [createExamResult(bundle, [])],
    });
    expect(passed.trainingPath).toMatchObject({
      stage: 'completed',
      action: 'completed',
      examCardIds: [],
    });
    expect(passed.nextAction).toMatchObject({
      state: 'completed',
      title: '模拟考试已通过',
      action: 'completed',
      remainingCount: 0,
    });
    expect(passed.mapped.readyQueue).toEqual([]);
    expectSameCardSet(
      passed.mapped.laterQueue.map(item => item.cardId),
      bundle.cards.map(card => card.cardId)
    );
    for (const item of passed.mapped.laterQueue) {
      expect(item.reasonLabels).toEqual(['后续排期']);
      expect(item.availability).toBe('later');
      expect(item.mode).toBe('scheduled');
    }
  });

  it.each(MATRIX)('$cardCount 张卡 / $durationDays 天：考试失败只回退未通过卡', ({
    cardCount,
    durationDays,
  }) => {
    const bundle = createBundle(cardCount, durationDays, DAY_START - DAY_MS);
    const baseline = buildBaseline(bundle);
    const failed = mapQueue({
      bundle,
      ...baseline,
      examResults: [createExamResult(bundle, ['card-1'])],
    });

    expect(failed.trainingPath).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: ['card-1'],
    });
    expect(failed.mapped.readyQueue.map(item => item.cardId)).toEqual(['card-1']);
    expect(failed.mapped.readyQueue[0]).toMatchObject({
      reasonLabels: ['考试未通过', '阶段补强', '后续排期'],
      mode: 'reinforcement',
      availability: 'ready',
      stageLabel: '第 1 阶段 · 基线摸底',
    });
    expect(failed.nextAction).toMatchObject({
      state: 'ready',
      title: '继续今日复习',
      action: 'practice',
      remainingCount: 1,
    });
    expectSameCardSet(
      failed.mapped.laterQueue.map(item => item.cardId),
      bundle.cards.slice(1).map(card => card.cardId)
    );
  });

  it.each([
    [5, 3],
    [15, 7],
    [30, 14],
  ] as const)('%s 张卡考试失败两张时，当前与后续队列仍完整互斥', (cardCount, durationDays) => {
    const bundle = createBundle(cardCount, durationDays, DAY_START - DAY_MS);
    const baseline = buildBaseline(bundle);
    const failedCardIds = ['card-1', 'card-3'];
    const result = mapQueue({
      bundle,
      ...baseline,
      examResults: [createExamResult(bundle, failedCardIds)],
    });

    expect(result.trainingPath).toMatchObject({
      stage: 'focus',
      action: 'practice',
      focusCardIds: failedCardIds,
    });
    expect(result.mapped.readyQueue.map(item => item.cardId)).toEqual(
      failedCardIds
    );
    expect(
      result.mapped.readyQueue.every(
        item =>
          item.reasonLabels.includes('考试未通过') &&
          item.reasonLabels.includes('阶段补强') &&
          item.reasonLabels.includes('后续排期')
      )
    ).toBe(true);
    const nowIds = result.mapped.readyQueue.map(item => item.cardId);
    const laterIds = result.mapped.laterQueue.map(item => item.cardId);
    expect(result.nextAction).toMatchObject({
      state: 'ready',
      action: 'practice',
      remainingCount: result.mapped.readyQueue.filter(
        item => item.recommendation?.kind !== 'ahead'
      ).length,
    });
    expect(new Set([...nowIds, ...laterIds]).size).toBe(cardCount);
    expect([...nowIds, ...laterIds].sort()).toEqual(
      bundle.cards.map(card => card.cardId).sort()
    );
  });
});
