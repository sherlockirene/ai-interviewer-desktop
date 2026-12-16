// 复习模式生命周期集成测试：正式复习使用真实 FSRS，补强/考试/巩固不污染正式记忆与阶段事实。
import { describe, expect, it, vi } from 'vitest';
import type {
  CardMemoryState,
  CardReviewLog,
  PracticeAttempt,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { generateDailyReviewQueue } from '../ReviewQueueService';
import { evaluateReviewPlanTrainingPath } from '../ReviewPlanTrainingPath';
import { aggregateReviewPlanMastery } from '../ReviewPlanMasteryAggregator';
import { PracticeAttemptService } from '../PracticeAttemptService';
import { ReviewFsrsScheduler } from '../ReviewFsrsScheduler';
import { evaluateReviewPlanStages } from '../ReviewPlanStageEvaluator';
import {
  buildLifecycleAttempt,
  buildStageIsolationBundle,
  LIFECYCLE_NOW,
} from './reviewPlanLifecycleScenario';

const DAY_MS = 86_400_000;

const createDraft = (
  mode: NonNullable<PracticeAttempt['practiceMode']>
): PracticeAttempt => ({
  ...buildLifecycleAttempt({
    id: `${mode}-draft`,
    cardId: 'stage-card-a',
    planId: 'stage-isolation-plan',
    planVersionId: 'stage-isolation-plan-version',
    completedAt: LIFECYCLE_NOW,
    practiceMode: 'scheduled',
  }),
  practiceMode: mode,
  status: 'draft',
  selfRating: undefined,
  completedAt: undefined,
});

const createService = (input: {
  memoryState?: CardMemoryState;
  now?: number;
}) => {
  const savePracticeAttempt = vi.fn(async (attempt: PracticeAttempt) => attempt);
  const commitPracticeReview = vi.fn(async input => input.attempt);
  const service = new PracticeAttemptService({
    listPracticeAttempts: vi.fn(async () => []),
    savePracticeAttempt,
    saveArtifact: vi.fn(async artifact => artifact),
    executeCardReview: vi.fn(),
    cancelAiRequest: vi.fn(),
    resolveCardReviewIntensity: vi.fn(async () => 'standard' as const),
    listCardMemoryStates: vi.fn(async () =>
      input.memoryState ? [input.memoryState] : []
    ),
    commitPracticeReview,
    now: vi.fn(() => input.now ?? LIFECYCLE_NOW),
    createId: vi.fn(prefix => `${prefix}-test`),
  });
  return { service, savePracticeAttempt, commitPracticeReview };
};

const completeBaselineWithRealFsrs = async (
  bundle: ReviewPlanVersionBundle,
  ratings: readonly PracticeAttempt['selfRating'][]
) => {
  const memoryByCardId = new Map<string, CardMemoryState>();
  const attempts: PracticeAttempt[] = [];
  const reviewLogs: CardReviewLog[] = [];
  const service = new PracticeAttemptService({
    listPracticeAttempts: vi.fn(async () => attempts),
    savePracticeAttempt: vi.fn(async (attempt: PracticeAttempt) => attempt),
    saveArtifact: vi.fn(async artifact => artifact),
    executeCardReview: vi.fn(),
    cancelAiRequest: vi.fn(),
    resolveCardReviewIntensity: vi.fn(async () => 'standard' as const),
    listCardMemoryStates: vi.fn(async (cardIds: string[]) =>
      cardIds.flatMap(cardId => {
        const memory = memoryByCardId.get(cardId);
        return memory ? [memory] : [];
      })
    ),
    commitPracticeReview: vi.fn(async input => {
      attempts.push(input.attempt);
      memoryByCardId.set(input.memoryState.cardId, input.memoryState);
      reviewLogs.push(input.reviewLog);
      return input.attempt;
    }),
    now: vi.fn(() => LIFECYCLE_NOW),
    createId: vi.fn(prefix => `${prefix}-baseline`),
  });

  for (const [index, card] of bundle.cards.entries()) {
    await service.complete(
      {
        ...buildLifecycleAttempt({
          id: `baseline-${card.cardId}`,
          cardId: card.cardId,
          planId: bundle.plan.id,
          planVersionId: bundle.version.id,
          completedAt: LIFECYCLE_NOW,
        }),
        status: 'draft',
        selfRating: undefined,
        completedAt: undefined,
      },
      ratings[index] ?? 'good'
    );
  }

  return {
    attempts,
    memoryStates: [...memoryByCardId.values()],
    reviewLogs,
  };
};

describe('复习模式生命周期集成', () => {
  it('正式复习使用真实 FSRS 迁移，并提交准确的状态与日志', async () => {
    const scheduler = new ReviewFsrsScheduler();
    const seeded = scheduler.review({
      cardId: 'stage-card-a',
      attemptId: 'seed-attempt',
      rating: 'good',
      reviewedAt: LIFECYCLE_NOW,
    });
    const reviewedAt = seeded.stateAfter.dueAt;
    const expected = scheduler.review({
      cardId: 'stage-card-a',
      attemptId: 'scheduled-draft',
      rating: 'again',
      reviewedAt,
      current: seeded.stateAfter,
    });
    const { service, commitPracticeReview } = createService({
      memoryState: seeded.stateAfter,
      now: reviewedAt,
    });

    const completed = await service.complete(
      createDraft('scheduled'),
      'again'
    );

    expect(completed).toMatchObject({
      practiceMode: 'scheduled',
      status: 'completed',
      selfRating: 'again',
      completedAt: reviewedAt,
    });
    expect(commitPracticeReview).toHaveBeenCalledWith({
      attempt: completed,
      memoryState: expected.stateAfter,
      reviewLog: expected.log,
      expectedMemoryVersion: seeded.stateAfter.version,
    });
  });

  it('真实 FSRS 未到期时，阶段补强仍入现在复习且保留后续排期', async () => {
    const bundle = buildStageIsolationBundle({
      createdAt: LIFECYCLE_NOW - DAY_MS,
    });
    const facts = await completeBaselineWithRealFsrs(bundle, [
      'again',
      'good',
      'good',
    ]);

    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-26',
      dayStartsAt: Date.parse('2026-07-26T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-26T23:59:59+08:00'),
      generatedAt: LIFECYCLE_NOW + 1_000,
      bundles: [bundle],
      attempts: facts.attempts,
      memoryStates: facts.memoryStates,
      reviewLogs: facts.reviewLogs,
      maximumCards: 10,
      maximumNewCards: 10,
    });

    expect(snapshot.items).toHaveLength(3);
    expect(snapshot.items.find(item => item.cardId === 'stage-card-a')).toMatchObject({
      reasonCodes: ['stage_priority', 'scheduled'],
      practiceMode: 'reinforcement',
      availability: 'ready',
    });
    expect(
      snapshot.items
        .filter(item => item.cardId !== 'stage-card-a')
        .every(item => item.reasonCodes.includes('scheduled'))
    ).toBe(true);
    expect(
      snapshot.items
        .filter(item => item.cardId !== 'stage-card-a')
        .every(item => item.availability === 'later')
    ).toBe(true);
  });

  it('真实 FSRS 到期时与阶段补强合并为一张正式复习卡并保留双标签', async () => {
    const bundle = buildStageIsolationBundle({
      createdAt: LIFECYCLE_NOW - DAY_MS,
    });
    const facts = await completeBaselineWithRealFsrs(bundle, [
      'again',
      'good',
      'good',
    ]);
    const cardMemory = facts.memoryStates.find(
      memory => memory.cardId === 'stage-card-a'
    );
    expect(cardMemory).toBeDefined();

    const snapshot = generateDailyReviewQueue({
      queueDate: '2026-07-27',
      dayStartsAt: Date.parse('2026-07-27T00:00:00+08:00'),
      dayEndsAt: Date.parse('2026-07-27T23:59:59+08:00'),
      generatedAt: cardMemory?.dueAt ?? LIFECYCLE_NOW,
      bundles: [bundle],
      attempts: facts.attempts,
      memoryStates: facts.memoryStates,
      reviewLogs: facts.reviewLogs,
      maximumCards: 10,
      maximumNewCards: 10,
    });

    expect(snapshot.items.find(item => item.cardId === 'stage-card-a')).toMatchObject({
      reasonCodes: ['due', 'stage_priority'],
      practiceMode: 'scheduled',
      availability: 'ready',
    });
    expect(snapshot.items.filter(item => item.cardId === 'stage-card-a')).toHaveLength(1);
  });

  it.each([
    ['again', 'focus'],
    ['hard', 'focus'],
    ['good', 'exam'],
    ['easy', 'exam'],
  ] as const)('%s 首次正式复习后的阶段判定来自真实 FSRS 事实', async (rating, stage) => {
    const bundle = buildStageIsolationBundle({
      createdAt: LIFECYCLE_NOW - DAY_MS,
    });
    const facts = await completeBaselineWithRealFsrs(bundle, [
      rating,
      'good',
      'good',
    ]);

    const path = evaluateReviewPlanTrainingPath({
      bundle,
      attempts: facts.attempts,
      reviewsByAttemptId: {},
      reviewLogs: facts.reviewLogs,
      evaluatedAt: LIFECYCLE_NOW + 1_000,
    });

    expect(path.stage).toBe(stage);
    if (stage === 'focus') {
      expect(path.focusCardIds).toEqual(['stage-card-a']);
    } else {
      expect(path.action).toBe('exam');
      expect(path.examCardIds).toEqual([
        'stage-card-a',
        'stage-card-b',
        'stage-card-c',
      ]);
    }
  });

  it.each(['reinforcement', 'exam', 'consolidation'] as const)(
    '%s 完成只保存练习事实，不迁移 FSRS',
    async mode => {
      const scheduler = new ReviewFsrsScheduler();
      const seeded = scheduler.review({
        cardId: 'stage-card-a',
        attemptId: `seed-${mode}`,
        rating: 'easy',
        reviewedAt: LIFECYCLE_NOW,
      });
      const { service, savePracticeAttempt, commitPracticeReview } =
        createService({
          memoryState: seeded.stateAfter,
          now: seeded.stateAfter.dueAt,
        });

      const completed = await service.complete(createDraft(mode), 'again');

      expect(completed).toMatchObject({
        practiceMode: mode,
        status: 'completed',
        selfRating: 'again',
      });
      expect(savePracticeAttempt).toHaveBeenCalledWith(completed);
      expect(commitPracticeReview).not.toHaveBeenCalled();
    }
  );

  it('巩固练习不计入阶段规则的有效练习次数', () => {
    const bundle = buildStageIsolationBundle();
    const consolidation = {
      ...createDraft('consolidation'),
      status: 'completed' as const,
      completedAt: LIFECYCLE_NOW,
      selfRating: 'good' as const,
    };

    const evaluation = evaluateReviewPlanStages({
      bundle,
      attempts: [consolidation],
      reviewsByAttemptId: {},
      evaluatedAt: LIFECYCLE_NOW,
    });

    expect(evaluation.ruleEvaluations[0]).toMatchObject({
      stageId: `${bundle.plan.id}-stage-1`,
      currentValue: 0,
      targetValue: 1,
      satisfied: false,
    });
  });

  it('巩固练习不改变阶段掌握事实', () => {
    const bundle = buildStageIsolationBundle();
    const consolidation = {
      ...createDraft('consolidation'),
      status: 'completed' as const,
      completedAt: LIFECYCLE_NOW,
      selfRating: 'good' as const,
    };

    const mastery = aggregateReviewPlanMastery({
      bundle,
      attempts: [consolidation],
      reviewsByAttemptId: {},
      cardIds: ['stage-card-a'],
      evaluatedAt: LIFECYCLE_NOW + DAY_MS,
    });

    expect(mastery).toMatchObject({
      practicedCardCount: 0,
      coverage: 0,
      riskCardIds: ['stage-card-a'],
    });
    expect(mastery.cards[0]).toMatchObject({
      practiced: false,
      latestRating: undefined,
      latestAttemptId: undefined,
    });
  });
});
