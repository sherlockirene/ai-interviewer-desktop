// 总览复习路由分支必须使用冻结队列，并把专注页推进动作接到同一入口。
// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReviewPlanVersionBundle } from 'shared/review-plan/types';
import { describe, expect, it, vi } from 'vitest';
import { ReviewPlanOverviewPracticeBranch } from '../ReviewPlanOverviewPracticeBranch';

vi.mock('../ReviewPlanPracticeRoute', () => ({
  ReviewPlanPracticeRoute: (props: {
    cardId: string;
    currentQueueIndex: number;
    queueCardIds: string[];
    onBackToOverview: () => void;
  }) => (
    <div
      data-card-id={props.cardId}
      data-queue-card-ids={props.queueCardIds.join(',')}
      data-queue-index={props.currentQueueIndex}
      data-testid="review-practice-safe-area"
    >
      <button onClick={props.onBackToOverview} type="button">
        back
      </button>
    </div>
  ),
}));

const bundle = {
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
    title: '测试计划',
    goal: '测试专注路由',
    rationale: '测试',
    durationDays: 3,
    dailyMinutes: 20,
    intensity: 'standard',
    successCriteria: [],
    createdBy: 'system',
    createdAt: 1,
  },
  stages: [],
  cards: [{ cardId: 'card-1', stageId: 'stage-1', baselineScore: 60 }],
  newCardIntents: [],
} as unknown as ReviewPlanVersionBundle;

describe('ReviewPlanOverviewPracticeBranch', () => {
  it('从当前可执行队列打开专注页并保留队列顺序', () => {
    const setParams = vi.fn();

    render(
      <ReviewPlanOverviewPracticeBranch
        facade={{} as never}
        loadSafely={async () => undefined}
        onFreshAttempt={vi.fn()}
        practiceCardId="card-1"
        practiceMode="scheduled"
        queueItems={[]}
        route={
          {
            currentPracticeMode: 'scheduled',
            currentQueueIndex: 0,
            isDetail: false,
            requiresAiReview: false,
            selectedQueueCardIds: ['card-1'],
          } as never
        }
        selected={bundle}
        setParams={setParams}
      />
    );

    expect(
      screen.getByTestId('review-practice-safe-area').getAttribute('data-card-id')
    ).toBe('card-1');
    expect(
      screen
        .getByTestId('review-practice-safe-area')
        .getAttribute('data-queue-card-ids')
    ).toBe('card-1');
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(setParams).toHaveBeenCalledWith({ planId: 'plan-1' });
  });
});
