// 纵向锁定多计划共享卡从排期到完成后的跨模块一致性。
import { describe, expect, it } from 'vitest';
import { aggregateReviewPlanProgress } from 'renderer/application/domain/reviewPlan/reviewPlanProgressAggregation';
import { calculateReviewPlanFutureLoad } from '../ReviewPlanFutureLoadService';
import { ReviewFsrsScheduler } from '../ReviewFsrsScheduler';
import { generateDailyReviewQueue } from '../ReviewQueueService';
import {
  buildLifecycleAttempt,
  buildLifecycleBundle,
  buildLifecycleMemory,
  buildSeededLifecycleMatrix,
  buildStageIsolationBundle,
  LIFECYCLE_NOW,
} from './reviewPlanLifecycleScenario';

const DAY_START = Date.parse('2026-07-26T00:00:00+08:00');
const DAY_END = Date.parse('2026-07-26T23:59:59+08:00');

describe('多计划复习纵向生命周期契约', () => {
  it('一张共享卡只产生一个今日任务并汇总全部有效计划来源', () => {
    const planA = buildLifecycleBundle({
      planId: 'plan-a',
      status: 'active',
      createdAt: LIFECYCLE_NOW - 3 * 86_400_000,
      cardIds: Array.from({ length: 10 }, (_, index) => `card-${index + 1}`),
    });
    const planB = buildLifecycleBundle({
      planId: 'plan-b',
      status: 'active',
      createdAt: LIFECYCLE_NOW - 2 * 86_400_000,
      cardIds: Array.from({ length: 10 }, (_, index) => `card-${index + 6}`),
    });
    const paused = buildLifecycleBundle({
      planId: 'plan-paused',
      status: 'paused',
      createdAt: LIFECYCLE_NOW - 86_400_000,
      cardIds: ['card-6', 'card-16'],
    });
    const queue = generateDailyReviewQueue({
      queueDate: '2026-07-26',
      dayStartsAt: DAY_START,
      dayEndsAt: DAY_END,
      generatedAt: LIFECYCLE_NOW,
      bundles: [planA, planB, paused],
      memoryStates: [
        buildLifecycleMemory({
          cardId: 'card-6',
          dueAt: LIFECYCLE_NOW - 3 * 86_400_000,
        }),
      ],
      maximumCards: 20,
      maximumNewCards: 20,
    });

    expect(new Set(queue.items.map(item => item.cardId)).size).toBe(
      queue.items.length
    );
    expect(queue.items.find(item => item.cardId === 'card-6')).toMatchObject({
      planIds: ['plan-a', 'plan-b'],
      reasonCodes: ['overdue', 'stage_priority'],
    });
    expect(queue.items.some(item => item.planIds.includes('plan-paused'))).toBe(
      false
    );
  });

  describe('阶段顺序解锁与条件隔离', () => {
    it('显式新卡上限下基线按当日容量释放，后续关卡仍保持锁定', () => {
      const bundle = buildStageIsolationBundle();
      const queue = generateDailyReviewQueue({
        queueDate: '2026-07-26',
        dayStartsAt: DAY_START,
        dayEndsAt: DAY_END,
        generatedAt: LIFECYCLE_NOW,
        bundles: [bundle],
        memoryStates: [],
        maximumCards: 10,
        maximumNewCards: 10,
      });

      expect(queue.items.map(item => item.cardId)).toEqual([
        'stage-card-a',
        'stage-card-b',
      ]);
      expect(queue.items.some(item => item.cardId === 'stage-card-c')).toBe(false);
    });

    it('阶段一完成后只解锁阶段二，阶段三仍保持 pending', () => {
      const bundle = buildStageIsolationBundle();
      const stageOneAttempt = buildLifecycleAttempt({
        id: 'stage-one-attempt',
        cardId: 'stage-card-a',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        completedAt: LIFECYCLE_NOW,
      });
      const progress = aggregateReviewPlanProgress({
        bundle,
        attempts: [stageOneAttempt],
        now: LIFECYCLE_NOW,
      });
      expect(progress.activeStageIndex).toBe(1);
      expect(progress.stageProgress).toEqual([
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-1` }), status: 'completed' }),
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-2` }), status: 'active' }),
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-3` }), status: 'pending' }),
      ]);
    });

    it('阶段二完成不会满足阶段三，阶段三只统计自己的卡片证据', () => {
      const bundle = buildStageIsolationBundle();
      const attempts = [
        buildLifecycleAttempt({
          id: 'stage-one-attempt',
          cardId: 'stage-card-a',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW - 3_000,
        }),
        buildLifecycleAttempt({
          id: 'stage-two-attempt-1',
          cardId: 'stage-card-b',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW - 2_000,
        }),
        buildLifecycleAttempt({
          id: 'stage-two-attempt-2',
          cardId: 'stage-card-b',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW - 1_000,
        }),
      ];
      const progress = aggregateReviewPlanProgress({
        bundle,
        attempts,
        now: LIFECYCLE_NOW,
      });

      expect(progress.activeStageIndex).toBe(2);
      expect(progress.stageProgress).toEqual([
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-1` }), status: 'completed' }),
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-2` }), status: 'completed' }),
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-3` }), status: 'active', progressPercent: 0 }),
      ]);
      expect(progress.completedAttempts.map(attempt => attempt.cardId)).toEqual([
        'stage-card-a',
        'stage-card-b',
        'stage-card-b',
      ]);
    });

    it('强化复习可以推进所属阶段，但不会替代阶段三条件', () => {
      const bundle = buildStageIsolationBundle();
      const attempts = [
        buildLifecycleAttempt({
          id: 'stage-one-attempt',
          cardId: 'stage-card-a',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW - 3_000,
        }),
        buildLifecycleAttempt({
          id: 'stage-two-reinforcement-1',
          cardId: 'stage-card-b',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          practiceMode: 'reinforcement',
          completedAt: LIFECYCLE_NOW - 2_000,
        }),
        buildLifecycleAttempt({
          id: 'stage-two-reinforcement-2',
          cardId: 'stage-card-b',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          practiceMode: 'reinforcement',
          completedAt: LIFECYCLE_NOW - 1_000,
        }),
      ];
      const progress = aggregateReviewPlanProgress({
        bundle,
        attempts,
        now: LIFECYCLE_NOW,
      });

      expect(progress.activeStageIndex).toBe(2);
      expect(
        progress.stageProgress.find(
          stage => stage.stage.id === `${bundle.plan.id}-stage-2`
        )
      ).toMatchObject({ status: 'completed' });
      expect(
        progress.stageProgress.find(
          stage => stage.stage.id === `${bundle.plan.id}-stage-3`
        )
      ).toMatchObject({ status: 'active', progressPercent: 0 });
    });

    it('未解锁阶段即使存在自己的回答证据也不能提前完成', () => {
      const bundle = buildStageIsolationBundle();
      const earlyStageThreeAttempt = buildLifecycleAttempt({
        id: 'early-stage-three-attempt',
        cardId: 'stage-card-c',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'reinforcement',
        completedAt: LIFECYCLE_NOW,
      });
      const progress = aggregateReviewPlanProgress({
        bundle,
        attempts: [earlyStageThreeAttempt],
        now: LIFECYCLE_NOW,
      });

      expect(progress.activeStageIndex).toBe(0);
      expect(progress.stageProgress).toEqual([
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-1` }), status: 'active' }),
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-2` }), status: 'pending' }),
        expect.objectContaining({ stage: expect.objectContaining({ id: `${bundle.plan.id}-stage-3` }), status: 'pending' }),
      ]);
    });

    it('阶段三解锁后同时出现阶段二到期卡和阶段三新卡，但阶段三进度不被到期卡改变', () => {
      const bundle = buildStageIsolationBundle();
      const attempts = [
        buildLifecycleAttempt({
          id: 'stage-one-attempt',
          cardId: 'stage-card-a',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW - 3_000,
        }),
        buildLifecycleAttempt({
          id: 'stage-two-attempt-1',
          cardId: 'stage-card-b',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW - 2_000,
        }),
        buildLifecycleAttempt({
          id: 'stage-two-attempt-2',
          cardId: 'stage-card-b',
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW - 1_000,
        }),
      ];
      const queue = generateDailyReviewQueue({
        queueDate: '2026-07-26',
        dayStartsAt: DAY_START,
        dayEndsAt: DAY_END,
        generatedAt: LIFECYCLE_NOW,
        bundles: [bundle],
        attempts,
        memoryStates: [
          buildLifecycleMemory({
            cardId: 'stage-card-b',
            dueAt: LIFECYCLE_NOW - 1_000,
          }),
        ],
        maximumCards: 10,
        maximumNewCards: 10,
      });

      expect(queue.items.map(item => item.cardId)).toEqual(['stage-card-c']);
      const progress = aggregateReviewPlanProgress({
        bundle,
        attempts,
        memoryStates: [
          buildLifecycleMemory({
            cardId: 'stage-card-b',
            dueAt: LIFECYCLE_NOW - 1_000,
          }),
        ],
        now: LIFECYCLE_NOW,
      });
      expect(progress.activeStageIndex).toBe(2);
      expect(progress.stageProgress.find(stage => stage.stage.id === `${bundle.plan.id}-stage-3`)).toMatchObject({
        status: 'active',
        progressPercent: 0,
      });
    });
  });

  it('正式共享练习只迁移一次全局 FSRS，并同步推进所有满足时间边界的计划', () => {
    const planA = buildLifecycleBundle({
      planId: 'plan-a',
      status: 'active',
      createdAt: LIFECYCLE_NOW - 3_000,
      cardIds: ['card-shared'],
    });
    const planB = buildLifecycleBundle({
      planId: 'plan-b',
      status: 'active',
      createdAt: LIFECYCLE_NOW - 2_000,
      cardIds: ['card-shared'],
    });
    const attempt = buildLifecycleAttempt({
      id: 'attempt-shared',
      cardId: 'card-shared',
      planId: 'plan-a',
      planVersionId: planA.version.id,
      completedAt: LIFECYCLE_NOW,
    });
    const previousMemory = buildLifecycleMemory({
      cardId: 'card-shared',
      dueAt: LIFECYCLE_NOW - 86_400_000,
      version: 3,
    });
    const scheduled = new ReviewFsrsScheduler().review({
      cardId: attempt.cardId,
      attemptId: attempt.id,
      rating: 'good',
      reviewedAt: LIFECYCLE_NOW,
      current: previousMemory,
    });

    expect(scheduled.stateAfter.version).toBe(4);
    expect(scheduled.log.stateBefore.version).toBe(3);
    for (const bundle of [planA, planB]) {
      const progress = aggregateReviewPlanProgress({
        bundle,
        attempts: [attempt],
        memoryStates: [scheduled.stateAfter],
        reviewLogs: [scheduled.log],
        now: LIFECYCLE_NOW,
      });
      expect(progress.planProgress).toBe(100);
      expect(progress.stageProgress[0]?.practicedCount).toBe(1);
    }
  });

  it('版本创建前记录不推进新计划，强化记录只进入成长证据', () => {
    const createdAt = LIFECYCLE_NOW - 10_000;
    const plan = buildLifecycleBundle({
      planId: 'plan-new',
      status: 'active',
      createdAt,
      cardIds: ['card-shared'],
    });
    const before = buildLifecycleAttempt({
      id: 'attempt-before',
      cardId: 'card-shared',
      planId: 'plan-old',
      planVersionId: 'old-version',
      completedAt: createdAt - 1,
    });
    const reinforcement = buildLifecycleAttempt({
      id: 'attempt-reinforcement',
      cardId: 'card-shared',
      planId: 'plan-old',
      planVersionId: 'old-version',
      practiceMode: 'reinforcement',
      completedAt: createdAt + 1,
    });
    const progress = aggregateReviewPlanProgress({
      bundle: plan,
      attempts: [before, reinforcement],
      now: createdAt + 2,
    });

    expect(progress.completedAttempts.map(item => item.id)).toEqual([
      'attempt-reinforcement',
    ]);
    expect(progress.planProgress).toBe(100);
    expect(progress.completedTodayCount).toBe(1);
    expect(progress.todayScheduleCompletion).toBe(100);
  });

  it.each([11, 29, 47])(
    '固定种子 %s 的二十卡多对多矩阵保持队列和未来负载不变量',
    seed => {
      const bundles = buildSeededLifecycleMatrix(seed);
      const queue = generateDailyReviewQueue({
        queueDate: '2026-07-26',
        dayStartsAt: DAY_START,
        dayEndsAt: DAY_END,
        generatedAt: LIFECYCLE_NOW,
        bundles,
        memoryStates: [],
        maximumCards: 20,
        maximumNewCards: 20,
      });
      expect(new Set(queue.items.map(item => item.cardId)).size).toBe(
        queue.items.length
      );
      for (const item of queue.items) {
        const expectedPlanIds = bundles
          .filter(
            bundle =>
              bundle.plan.status === 'active' &&
              bundle.cards.some(card => card.cardId === item.cardId)
          )
          .map(bundle => bundle.plan.id)
          .sort();
        expect(item.planIds, `seed=${seed}, card=${item.cardId}`).not.toHaveLength(
          0
        );
        expect(
          item.planIds.every(planId => expectedPlanIds.includes(planId)),
          `seed=${seed}, card=${item.cardId}`
        ).toBe(true);
      }
      for (const bundle of bundles.filter(item => item.plan.status === 'active')) {
        const forecast = calculateReviewPlanFutureLoad({
          bundle,
          memoryStates: [],
          currentStageId: bundle.stages[0]?.id,
          todayQueueCardIds: queue.items.map(item => item.cardId),
          now: LIFECYCLE_NOW,
        });
        const futureIntroductions = forecast.days.flatMap(
          day => day.predictedIntroductionCardIds
        );
        expect(
          futureIntroductions.filter(cardId =>
            queue.items.some(item => item.cardId === cardId)
          ),
          `seed=${seed}, plan=${bundle.plan.id}`
        ).toEqual([]);
      }
    }
  );
});
