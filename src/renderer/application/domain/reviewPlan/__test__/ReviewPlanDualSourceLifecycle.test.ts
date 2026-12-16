// 锁定同卡正式到期与阶段补强合并后的完成事务。
import { describe, expect, it, vi } from 'vitest';
import type {
  CommitPracticeReviewInput,
  PracticeAttempt,
} from 'shared/review-plan/types';
import { PracticeAttemptService } from '../PracticeAttemptService';
import { generateDailyReviewQueue } from '../ReviewQueueService';
import { evaluateReviewPlanTrainingPath } from '../ReviewPlanTrainingPath';
import {
  buildLifecycleAttempt,
  buildLifecycleMemory,
  buildStageIsolationBundle,
  LIFECYCLE_NOW,
} from './reviewPlanLifecycleScenario';

const DAY_START = Date.parse('2026-07-26T00:00:00+08:00');
const DAY_END = Date.parse('2026-07-26T23:59:59+08:00');

describe('同卡双来源生命周期', () => {
  it('同卡正式到期与阶段补强合并后，完成一次同时推进 FSRS 和阶段门槛', async () => {
    const bundle = buildStageIsolationBundle();
    const previousDay = LIFECYCLE_NOW - 86_400_000;
    const baselineAgain = {
      ...buildLifecycleAttempt({
        id: 'baseline-again',
        cardId: 'stage-card-a',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        completedAt: previousDay + 1_000,
      }),
      selfRating: 'again' as const,
    };
    const baselineAttempts = [
      baselineAgain,
      buildLifecycleAttempt({
        id: 'baseline-b',
        cardId: 'stage-card-b',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        completedAt: previousDay + 2_000,
      }),
      buildLifecycleAttempt({
        id: 'baseline-c',
        cardId: 'stage-card-c',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        completedAt: previousDay + 3_000,
      }),
      buildLifecycleAttempt({
        id: 'reinforcement-good',
        cardId: 'stage-card-a',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        practiceMode: 'reinforcement',
        completedAt: previousDay + 4_000,
      }),
    ];
    const memoryBefore = buildLifecycleMemory({
      cardId: 'stage-card-a',
      dueAt: LIFECYCLE_NOW,
    });
    const queue = generateDailyReviewQueue({
      queueDate: '2026-07-26',
      dayStartsAt: DAY_START,
      dayEndsAt: DAY_END,
      generatedAt: LIFECYCLE_NOW,
      bundles: [bundle],
      attempts: baselineAttempts,
      memoryStates: [memoryBefore],
      maximumCards: 10,
      maximumNewCards: 10,
    });
    const queueItem = queue.items.find(
      item => item.cardId === 'stage-card-a'
    );

    expect(queueItem).toMatchObject({
      reasonCodes: ['due', 'stage_priority'],
      practiceMode: 'scheduled',
      availability: 'ready',
    });

    let committed: CommitPracticeReviewInput | undefined;
    const service = new PracticeAttemptService({
      listPracticeAttempts: vi.fn(async () => []),
      savePracticeAttempt: vi.fn(async (value: PracticeAttempt) => value),
      saveArtifact: vi.fn(async value => value),
      executeCardReview: vi.fn(async () => {
        throw new Error('not used in completion');
      }),
      cancelAiRequest: vi.fn(),
      resolveCardReviewIntensity: vi.fn(async () => 'standard' as const),
      listCardMemoryStates: vi.fn(async () => [memoryBefore]),
      commitPracticeReview: vi.fn(async input => {
        committed = input;
        return input.attempt;
      }),
      now: vi.fn(() => LIFECYCLE_NOW + 1_000),
      createId: vi.fn(prefix => `${prefix}-current`),
    });
    const currentDraft: PracticeAttempt = {
      ...buildLifecycleAttempt({
        id: 'scheduled-current',
        cardId: 'stage-card-a',
        planId: bundle.plan.id,
        planVersionId: bundle.version.id,
        completedAt: LIFECYCLE_NOW - 100,
      }),
      status: 'draft',
      selfRating: undefined,
      completedAt: undefined,
    };
    const completed = await service.complete(currentDraft, 'good');

    expect(committed?.attempt).toMatchObject({
      id: currentDraft.id,
      practiceMode: 'scheduled',
      status: 'completed',
      selfRating: 'good',
    });
    expect(committed?.memoryState).toMatchObject({
      cardId: 'stage-card-a',
      version: memoryBefore.version + 1,
    });

    const after = evaluateReviewPlanTrainingPath({
      bundle,
      attempts: [...baselineAttempts, completed],
      reviewsByAttemptId: {},
      reviewLogs: committed?.reviewLog ? [committed.reviewLog] : [],
      evaluatedAt: LIFECYCLE_NOW + 1_000,
    });

    expect(after.stage).toBe('exam');
    expect(after.action).toBe('exam');
    expect(after.focusGates).toMatchObject({
      againRemainingCount: 0,
      highPriorityPassed: true,
      overallPassRate: 1,
      allSatisfied: true,
    });
  });
});
