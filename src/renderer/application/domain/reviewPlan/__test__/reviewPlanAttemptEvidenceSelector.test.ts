// 共享卡跨计划证据选择的边界测试。
import { describe, expect, it } from 'vitest';
import {
  buildLifecycleAttempt,
  buildLifecycleBundle,
  LIFECYCLE_NOW,
} from './reviewPlanLifecycleScenario';
import { selectReviewPlanCompatibleAttempts } from '../reviewPlanAttemptEvidenceSelector';

describe('selectReviewPlanCompatibleAttempts', () => {
  it('接受其他计划来源但在当前版本创建后完成的共享卡练习', () => {
    const bundle = buildLifecycleBundle({
      planId: 'plan-current',
      status: 'active',
      createdAt: LIFECYCLE_NOW - 1_000,
      cardIds: ['card-shared'],
    });
    const attempts = [
      buildLifecycleAttempt({
        id: 'attempt-other-plan',
        cardId: 'card-shared',
        planId: 'plan-other',
        planVersionId: 'plan-other-version',
        completedAt: LIFECYCLE_NOW,
      }),
      buildLifecycleAttempt({
        id: 'attempt-before-version',
        cardId: 'card-shared',
        planId: 'plan-other',
        planVersionId: 'plan-other-version',
        completedAt: LIFECYCLE_NOW - 2_000,
      }),
    ];

    expect(
      selectReviewPlanCompatibleAttempts({ bundle, attempts }).map(
        attempt => attempt.id
      )
    ).toEqual(['attempt-other-plan']);
  });

  it('按用途可只选择正式复习或强化复习证据', () => {
    const bundle = buildLifecycleBundle({
      planId: 'plan-current',
      status: 'active',
      createdAt: LIFECYCLE_NOW - 1_000,
      cardIds: ['card-shared'],
    });
    const attempts = [
      buildLifecycleAttempt({
        id: 'attempt-scheduled',
        cardId: 'card-shared',
        planId: 'plan-other',
        planVersionId: 'plan-other-version',
        completedAt: LIFECYCLE_NOW,
      }),
      buildLifecycleAttempt({
        id: 'attempt-reinforcement',
        cardId: 'card-shared',
        planId: 'plan-other',
        planVersionId: 'plan-other-version',
        practiceMode: 'reinforcement',
        completedAt: LIFECYCLE_NOW + 1,
      }),
    ];

    expect(
      selectReviewPlanCompatibleAttempts({
        bundle,
        attempts,
        practiceMode: 'scheduled',
      }).map(attempt => attempt.id)
    ).toEqual(['attempt-scheduled']);
    expect(
      selectReviewPlanCompatibleAttempts({
        bundle,
        attempts,
        practiceMode: 'reinforcement',
      }).map(attempt => attempt.id)
    ).toEqual(['attempt-reinforcement']);
  });
});
