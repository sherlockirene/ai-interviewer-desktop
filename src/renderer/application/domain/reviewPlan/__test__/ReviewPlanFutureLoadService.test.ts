// 未来负载预测必须区分 FSRS 确定到期与当前阶段预算推演。
import { describe, expect, it } from 'vitest';
import type {
  CardMemoryState,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { calculateReviewPlanFutureLoad } from '../ReviewPlanFutureLoadService';

const now = Date.parse('2026-07-23T12:00:00+08:00');
const memory = (
  /** 卡片标识。 */ cardId: string,
  /** FSRS 已确定的下次到期时间。 */ dueAt: number,
  /** 当前 FSRS 记忆状态。 */ state: CardMemoryState['state'] = 'review'
): CardMemoryState => ({
  cardId,
  state,
  dueAt,
  stability: 2,
  difficulty: 5,
  elapsedDays: 1,
  scheduledDays: 2,
  learningSteps: 0,
  repetitions: 1,
  lapses: 0,
  schedulerVersion: 'fsrs-v1',
  version: 1,
});

const bundle: ReviewPlanVersionBundle = {
  plan: {
    id: 'plan-1',
    status: 'active',
    currentVersionId: 'version-1',
    graphSchemaVersion: 1,
    createdAt: 1,
    updatedAt: 1,
  },
  version: {
    id: 'version-1',
    planId: 'plan-1',
    versionNumber: 1,
    title: '计划',
    goal: '目标',
    rationale: '依据',
    durationDays: 7,
    dailyMinutes: 8,
    intensity: 'standard',
    successCriteria: [],
    createdBy: 'ai',
    createdAt: now,
  },
  stages: [
    {
      id: 'stage-1',
      planVersionId: 'version-1',
      order: 1,
      title: '当前阶段',
      objective: '先练',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
    },
    {
      id: 'stage-2',
      planVersionId: 'version-1',
      order: 2,
      title: '后续阶段',
      objective: '后练',
      focusAreas: [],
      successCriteria: [],
      kind: 'main',
    },
  ],
  cards: [
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'due-tomorrow',
      priority: 'medium',
      reason: '到期卡',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'new-high',
      priority: 'high',
      reason: '优先引入',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-1',
      cardId: 'new-low',
      priority: 'low',
      reason: '随后引入',
      source: 'existing_card',
    },
    {
      planVersionId: 'version-1',
      stageId: 'stage-2',
      cardId: 'locked-card',
      priority: 'high',
      reason: '后续训练',
      source: 'existing_card',
    },
  ],
  newCardIntents: [],
};

/** 新阶段策略计划的夹具：阶段只表达重点提示，不锁定全卡首次排期。 */
const policyBundle: ReviewPlanVersionBundle = {
  ...bundle,
  stages: bundle.stages.map((stage, index) => ({
    ...stage,
    policy: {
      policyVersion: 'stage-policy-v1',
      template: index === 0 ? 'baseline' : 'stabilize',
      scope: 'all_cards',
      minCoverage: 1,
      minMastery: index === 0 ? 55 : 75,
      maxWeakCardRate: index === 0 ? 1 : 0.25,
      minSpacedRecallCoverage: index === 0 ? 0 : 0.6,
      requireRecentPassForRiskCards: index > 0,
      provenance: 'system_policy',
    },
  })),
};

describe('calculateReviewPlanFutureLoad', () => {
  it.each([
    { durationDays: 7, firstDayCount: 5, expectedFutureCount: 25 },
    { durationDays: 15, firstDayCount: 2, expectedFutureCount: 14 },
    { durationDays: 30, firstDayCount: 1, expectedFutureCount: 7 },
  ])(
    '按 %s 天计划把 30 张卡拆到每日预算，而不是只生成明天一列',
    ({ durationDays, firstDayCount, expectedFutureCount }) => {
      const cards = Array.from({ length: 30 }, (_, index) => ({
        planVersionId: 'version-1',
        stageId: 'stage-1',
        cardId: `card-${index + 1}`,
        priority: 'medium' as const,
        reason: '按计划排期',
        source: 'existing_card' as const,
      }));
      const pacingBundle: ReviewPlanVersionBundle = {
        ...bundle,
        version: {
          ...bundle.version,
          durationDays,
          dailyMinutes: 20,
        },
        cards,
      };
      const todayQueueCardIds = cards
        .slice(0, firstDayCount)
        .map(card => card.cardId);
      const result = calculateReviewPlanFutureLoad({
        bundle: pacingBundle,
        memoryStates: [],
        currentStageId: 'stage-1',
        todayQueueCardIds,
        now,
      });

      expect(
        result.days.flatMap(day => day.predictedIntroductionCardIds)
      ).toHaveLength(expectedFutureCount);
      expect(result.days[0]?.predictedIntroductionCardIds).toHaveLength(
        firstDayCount
      );
      expect(
        result.days.every(
          day => day.predictedIntroductionCardIds.length <= firstDayCount
        )
      ).toBe(true);
      expect(result.days.every(day => day.estimatedMinutes <= 20)).toBe(true);
    }
  );

  it('优先保留确定到期，再按预算和优先级推演当前阶段新卡', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle,
      memoryStates: [
        memory('due-tomorrow', Date.parse('2026-07-24T09:00:00+08:00')),
      ],
      currentStageId: 'stage-1',
      now,
    });

    expect(result.days).toHaveLength(7);
    expect(result.days[0]).toMatchObject({
      confirmedCardIds: ['due-tomorrow'],
      predictedIntroductionCardIds: ['new-high'],
      estimatedMinutes: 8,
    });
    expect(result.days[1]).toMatchObject({
      confirmedCardIds: [],
      predictedIntroductionCardIds: ['new-low'],
      estimatedMinutes: 4,
    });
    expect(result.lockedStages).toEqual([
      { stageId: 'stage-2', stageTitle: '后续阶段', cardIds: ['locked-card'] },
    ]);
  });

  it('已有到期时间的新状态卡仍属于确定任务，不重复算作预测引入', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle,
      memoryStates: [
        memory(
          'new-high',
          Date.parse('2026-07-25T09:00:00+08:00'),
          'new'
        ),
      ],
      currentStageId: 'stage-1',
      now,
    });

    expect(result.days[1]?.confirmedCardIds).toContain('new-high');
    expect(
      result.days.flatMap(day => day.predictedIntroductionCardIds)
    ).not.toContain('new-high');
  });

  it('不把今天或已逾期任务伪装成未来七天负载', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle,
      memoryStates: [memory('due-tomorrow', now - 60_000)],
      currentStageId: undefined,
      now,
    });

    expect(result.days.every(day => day.confirmedCardIds.length === 0)).toBe(
      true
    );
  });

  it('全部阶段完成且没有当前阶段时不把已完成阶段重新标为锁定', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle,
      memoryStates: [],
      currentStageId: undefined,
      now,
    });

    expect(result.activeStagePendingCardIds).toEqual([]);
    expect(result.lockedStages).toEqual([]);
  });

  it('今日队列已包含的新卡不再预测为明天首次引入', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle,
      memoryStates: [],
      currentStageId: 'stage-1',
      todayQueueCardIds: ['new-high'],
      now,
    });

    expect(
      result.days.flatMap(day => day.predictedIntroductionCardIds)
    ).not.toContain('new-high');
    expect(result.days[0]?.predictedIntroductionCardIds).toEqual([
      'due-tomorrow',
    ]);
    expect(result.days[1]?.predictedIntroductionCardIds).toEqual(['new-low']);
  });

  it('不在计划持续天数之外预测首次引入', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle: {
        ...bundle,
        version: { ...bundle.version, durationDays: 1 },
      },
      memoryStates: [],
      currentStageId: 'stage-1',
      now,
    });

    expect(
      result.days.flatMap(day => day.predictedIntroductionCardIds)
    ).toEqual([]);
  });

  it('确定到期任务超过每日预算时保留全部卡片并标出超载', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle,
      memoryStates: [
        memory('due-tomorrow', Date.parse('2026-07-24T09:00:00+08:00')),
        memory('new-high', Date.parse('2026-07-24T10:00:00+08:00')),
        memory('new-low', Date.parse('2026-07-24T11:00:00+08:00')),
      ],
      currentStageId: 'stage-1',
      now,
    });

    expect(result.days[0]).toMatchObject({
      confirmedCardIds: ['due-tomorrow', 'new-high', 'new-low'],
      estimatedMinutes: 12,
      isOverBudget: true,
      overBudgetMinutes: 4,
    });
  });

  it('后续阶段卡已有 FSRS 到期事实时进入确定负载而不再标为完全锁定', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle,
      memoryStates: [
        memory('locked-card', Date.parse('2026-07-24T09:00:00+08:00')),
      ],
      currentStageId: 'stage-1',
      now,
    });

    expect(result.days[0]?.confirmedCardIds).toContain('locked-card');
    expect(result.lockedStages).toEqual([]);
  });

  it('新阶段策略计划把所有未练卡纳入未来预算，不生成后续阶段锁定区', () => {
    const result = calculateReviewPlanFutureLoad({
      bundle: policyBundle,
      memoryStates: [],
      currentStageId: 'stage-1',
      now,
    });

    expect(result.activeStagePendingCardIds).toEqual([
      'locked-card',
      'new-high',
      'due-tomorrow',
      'new-low',
    ]);
    expect(result.lockedStages).toEqual([]);
    expect(
      result.days.flatMap(day => day.predictedIntroductionCardIds)
    ).toContain('locked-card');
  });
});
