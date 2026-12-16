import { describe, expect, it } from 'vitest';
import {
  reviewPlanBlockedIncompleteFixture,
  reviewPlanTrainingPathExamFixture,
  reviewPlanTrainingPathReadyFixture,
} from '../../ui/overview/__storybooks__/reviewPlanOverviewStateFixtures';
import { buildReviewPlanOverviewViewState } from '../reviewPlanOverviewViewState';

describe('buildReviewPlanOverviewViewState', () => {
  it('将正常队列的可执行性和恢复入口转换成哑页面状态', () => {
    const viewState = buildReviewPlanOverviewViewState({
      hasResumableAheadSession: true,
      hasResumableAttempt: true,
      hasResumableSession: true,
      model: reviewPlanTrainingPathReadyFixture,
    });

    expect(viewState).toMatchObject({
      canResumeReview: true,
      canStartReview: true,
      hasResumableAheadSession: true,
      hasResumableAttempt: true,
      hasResumableSession: true,
    });
  });

  it('考试动作即使没有队列卡片也保留开始入口', () => {
    const viewState = buildReviewPlanOverviewViewState({
      model: reviewPlanTrainingPathExamFixture,
    });

    expect(viewState.canStartReview).toBe(true);
  });

  it('结构阻塞时同时关闭开始和恢复入口', () => {
    const viewState = buildReviewPlanOverviewViewState({
      hasResumableAttempt: true,
      model: reviewPlanBlockedIncompleteFixture,
    });

    expect(viewState.canStartReview).toBe(false);
    expect(viewState.canResumeReview).toBe(false);
  });

  it('把归档计划从可切换计划选项中分开', () => {
    const model = {
      ...reviewPlanTrainingPathReadyFixture,
      availablePlans: [
        ...reviewPlanTrainingPathReadyFixture.availablePlans,
        {
          id: 'plan-archived',
          title: '已归档计划',
          status: 'archived' as const,
          statusLabel: '已归档',
        },
      ],
    };

    const viewState = buildReviewPlanOverviewViewState({ model });

    expect(viewState.activePlanOptions.map(plan => plan.id)).not.toContain(
      'plan-archived'
    );
    expect(viewState.archivedPlanOptions.map(plan => plan.id)).toEqual([
      'plan-archived',
    ]);
  });
});
