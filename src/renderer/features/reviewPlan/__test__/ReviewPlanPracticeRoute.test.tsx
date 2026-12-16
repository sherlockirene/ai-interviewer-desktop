// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReviewPlanPracticeRoute } from '../ReviewPlanPracticeRoute';

vi.mock('../ReviewPracticeSession.container', () => ({
  ReviewPracticeSessionContainer: (props: {
    cardId: string;
    practiceMode: string;
    interactionMode: string;
  }) => (
    <div
      data-interaction-mode={props.interactionMode}
      data-practice-mode={props.practiceMode}
      data-review-practice-session={props.cardId}
    />
  ),
}));

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanPracticeRoute', () => {
  it('渲染稳定复习会话并提供返回总览入口', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    const onBackToOverview = vi.fn();

    act(() =>
      root.render(
        <ReviewPlanPracticeRoute
          cardId="card-1"
          currentPracticeMode="reinforcement"
          currentQueueIndex={1}
          interactionMode="practice"
          onAdvance={vi.fn()}
          onBackToOverview={onBackToOverview}
          planId="plan-1"
          planVersionId="version-1"
          queueCardIds={['card-0', 'card-1']}
          requiresAiReviewForStage
        />
      )
    );

    expect(
      container.querySelector('[data-review-practice-safe-area]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-review-practice-session="card-1"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-practice-mode="reinforcement"]')
    ).toBeTruthy();

    const backButton = container.querySelector('button');
    expect(backButton?.textContent).toContain('返回复习总览');
    act(() => backButton?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onBackToOverview).toHaveBeenCalledTimes(1);
  });

  it('详情模式仍复用同一会话壳但不改变队列参数', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() =>
      root.render(
        <ReviewPlanPracticeRoute
          baselineScore={0.8}
          cardId="card-detail"
          currentPracticeMode="scheduled"
          currentQueueIndex={0}
          interactionMode="detail"
          onAdvance={vi.fn()}
          onBackToOverview={vi.fn()}
          planId="plan-1"
          planVersionId="version-1"
          queueCardIds={['card-detail']}
        />
      )
    );

    expect(
      container.querySelector('[data-interaction-mode="detail"]')
    ).toBeTruthy();
    expect(container.querySelector('[data-review-practice-safe-area]')).toBeTruthy();
  });
});
