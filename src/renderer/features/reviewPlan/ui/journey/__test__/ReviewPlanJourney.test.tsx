// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reviewDirectionReadyFixture } from '../../directions/__storybooks__/reviewDirectionReadyFixture';
import { cardGrowthReadyFixture } from '../../growth/__storybooks__/cardGrowthReadyFixture';
import { reviewPlanAdjustmentFixture } from '../../overview/__storybooks__/reviewPlanOverviewStateFixtures';
import { autoAppliedAdjustmentFixture } from '../../adjustment/__storybooks__/planAdjustmentReadyFixtures';
import { practiceCardContinuousReadyFixture } from '../../practice/__storybooks__/practiceCardReadyFixtures';
import { ReviewPlanJourneyHarness } from '../__storybooks__/ReviewPlanJourneyHarness';

vi.mock('../../directions/ReviewDirectionSection', () => ({
  ReviewDirectionSection: ({ onSelectDirection }: { onSelectDirection: (id: string) => void }) => (
    <button onClick={() => onSelectDirection('direction-evidence')} type="button">
      选择方向
    </button>
  ),
}));

vi.mock('../../directions/PlanDestinationDialog', () => ({
  PlanDestinationDialog: ({ isOpen, onConfirm }: { isOpen: boolean; onConfirm: () => void }) =>
    isOpen ? (
      <button onClick={onConfirm} type="button">
        确认并继续
      </button>
    ) : null,
}));

vi.mock('../../overview/ReviewPlanOverview', () => ({
  ReviewPlanOverview: ({
    onOpenAdjustment,
    onOpenCard,
    onStartReview,
  }: {
    onOpenAdjustment: () => void;
    onOpenCard: (id: string) => void;
    onStartReview: () => void;
  }) => (
    <div>
      <button onClick={onStartReview} type="button">开始复习</button>
      <button onClick={() => onOpenCard('card-1')} type="button">卡片成长</button>
      <button onClick={onOpenAdjustment} type="button">计划调整</button>
    </div>
  ),
}));

vi.mock('../../growth/CardGrowthDetail', () => ({
  CardGrowthDetail: ({ model, onRevealReference }: {
    model: { practice: { referenceVisibility: string } };
    onRevealReference: (input: { generateAiReview: boolean }) => void;
  }) => (
    <div>
      {model.practice.referenceVisibility === 'revealed' ? '成长详情' : '专注复习'}
      {model.practice.referenceVisibility !== 'revealed' ? (
        <button
          onClick={() => onRevealReference({ generateAiReview: true })}
          type="button"
        >
          揭晓答案
        </button>
      ) : null}
    </div>
  ),
}));

vi.mock('../../adjustment/PlanAdjustmentSummary', () => ({
  PlanAdjustmentSummary: ({ onBackToPlan }: { onBackToPlan: () => void }) => (
    <button onClick={onBackToPlan} type="button">返回计划</button>
  ),
}));

/** 渲染仅用于 Storybook 的关键页面流转协调器。 */
const renderJourney = (entrySource: 'session_review' | 'review_center') =>
  render(
    <ReviewPlanJourneyHarness
      adjustmentModel={autoAppliedAdjustmentFixture}
      directionModel={reviewDirectionReadyFixture}
      entrySource={entrySource}
      growthModel={cardGrowthReadyFixture}
      overviewModel={reviewPlanAdjustmentFixture}
      practiceModel={practiceCardContinuousReadyFixture}
    />
  );

afterEach(cleanup);

describe('ReviewPlanJourneyHarness', () => {
  it('uses theme surfaces instead of hard-coded dark shell colors', () => {
    renderJourney('session_review');

    const journey = screen.getByTestId('review-plan-journey-page').parentElement
      ?.parentElement;
    expect(journey?.className).toContain('bg-[var(--ui-surface-base)]');
    expect(journey?.className).not.toContain('bg-zinc-950');
  });

  it('从整轮复盘方向进入计划，再开始复习并在揭晓后进入成长详情', () => {
    renderJourney('session_review');

    expect(
      screen
        .getByTestId('review-plan-journey-page')
        .getAttribute('data-journey-page')
    ).toBe('directions');
    fireEvent.click(screen.getByRole('button', { name: '选择方向' }));
    fireEvent.click(screen.getByRole('button', { name: '确认并继续' }));
    expect(
      screen
        .getByTestId('review-plan-journey-page')
        .getAttribute('data-journey-page')
    ).toBe('overview');

    fireEvent.click(screen.getByRole('button', { name: '开始复习' }));
    expect(
      screen
        .getByTestId('review-plan-journey-page')
        .getAttribute('data-journey-page')
    ).toBe('practice');
    fireEvent.click(screen.getByRole('button', { name: '揭晓答案' }));
    expect(
      screen
        .getByTestId('review-plan-journey-page')
        .getAttribute('data-journey-page')
    ).toBe('growth');
  });

  it('从顶层复习入口直达总览，并可进入卡片成长或计划调整后返回', () => {
    renderJourney('review_center');

    expect(
      screen
        .getByTestId('review-plan-journey-page')
        .getAttribute('data-journey-page')
    ).toBe('overview');
    fireEvent.click(screen.getByRole('button', { name: '卡片成长' }));
    expect(
      screen
        .getByTestId('review-plan-journey-page')
        .getAttribute('data-journey-page')
    ).toBe('growth');
    fireEvent.click(screen.getByRole('button', { name: '返回复习计划' }));

    fireEvent.click(screen.getByRole('button', { name: '计划调整' }));
    fireEvent.click(screen.getByRole('button', { name: '返回计划' }));
    expect(screen.getByRole('button', { name: '开始复习' })).toBeTruthy();
  });
});
