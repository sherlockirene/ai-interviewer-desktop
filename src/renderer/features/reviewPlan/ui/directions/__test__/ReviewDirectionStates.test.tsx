// 复习方向建议非正常态与版本冲突恢复测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlanDestinationDialog } from '../PlanDestinationDialog';
import { ReviewDirectionSection } from '../ReviewDirectionSection';
import { reviewDirectionReadyFixture } from '../__storybooks__/reviewDirectionReadyFixture';

const roots: ReturnType<typeof createRoot>[] = [];

const render = (element: React.ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewDirectionSection abnormal states', () => {
  it('生成中保持正常标题和三列卡片骨架', () => {
    const container = render(
      <ReviewDirectionSection
        model={{
          ...reviewDirectionReadyFixture,
          directions: [],
          status: 'loading',
          statusMessage: '正在根据本轮证据归纳复习方向。',
        }}
        onSelectDirection={vi.fn()}
      />
    );

    expect(container.textContent).toContain('建议优先从这些方向开始');
    expect(container.textContent).toContain('正在根据本轮证据归纳复习方向');
    expect(
      container.querySelectorAll('[data-review-direction-skeleton]')
    ).toHaveLength(3);
    expect(container.querySelector('[data-review-direction]')).toBeNull();
  });

  it('部分结果按实际方向展示并允许补充建议', () => {
    const onRegenerate = vi.fn();
    const onSelectDirection = vi.fn();
    const container = render(
      <ReviewDirectionSection
        model={{
          ...reviewDirectionReadyFixture,
          directions: reviewDirectionReadyFixture.directions.slice(0, 1),
          status: 'partial',
          statusMessage: '当前仅得到 1 个完整方向，可以先使用或补充建议。',
        }}
        onRegenerate={onRegenerate}
        onSelectDirection={onSelectDirection}
      />
    );

    expect(container.querySelectorAll('[data-review-direction]')).toHaveLength(1);
    expect(container.textContent).toContain('当前仅得到 1 个完整方向');
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-regenerate-directions]')
        ?.click()
    );
    expect(onRegenerate).toHaveBeenCalledOnce();
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-select-review-direction="direction-evidence"]'
        )
        ?.click()
    );
    expect(onSelectDirection).toHaveBeenCalledWith('direction-evidence');
  });

  it('过期结果保留原布局但禁止基于旧证据创建计划', () => {
    const onRegenerate = vi.fn();
    const container = render(
      <ReviewDirectionSection
        model={{
          ...reviewDirectionReadyFixture,
          status: 'stale',
          statusMessage: '整轮复盘已经更新，请重新生成方向后再创建计划。',
        }}
        onRegenerate={onRegenerate}
        onSelectDirection={vi.fn()}
      />
    );

    expect(container.querySelectorAll('[data-review-direction]')).toHaveLength(3);
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-select-review-direction="direction-evidence"]'
      )?.disabled
    ).toBe(true);
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-regenerate-directions]')
        ?.click()
    );
    expect(onRegenerate).toHaveBeenCalledOnce();
  });

  it('无建议和生成失败都在原布局提供明确恢复动作', () => {
    const onRequestCardPoolDirections = vi.fn();
    const empty = render(
      <ReviewDirectionSection
        model={{
          ...reviewDirectionReadyFixture,
          directions: [],
          status: 'empty',
          statusMessage: '本轮证据不足，暂时没有可靠方向。',
        }}
        onRequestCardPoolDirections={onRequestCardPoolDirections}
        onSelectDirection={vi.fn()}
      />
    );
    act(() =>
      empty
        .querySelector<HTMLButtonElement>('[data-request-card-pool-directions]')
        ?.click()
    );
    expect(onRequestCardPoolDirections).toHaveBeenCalledOnce();

    const onRegenerate = vi.fn();
    const error = render(
      <ReviewDirectionSection
        model={{
          ...reviewDirectionReadyFixture,
          directions: [],
          status: 'error',
          statusMessage: '方向建议生成失败，整轮复盘报告不受影响。',
        }}
        onRegenerate={onRegenerate}
        onSelectDirection={vi.fn()}
      />
    );
    act(() =>
      error
        .querySelector<HTMLButtonElement>('[data-regenerate-directions]')
        ?.click()
    );
    expect(onRegenerate).toHaveBeenCalledOnce();
  });
});

describe('PlanDestinationDialog conflict state', () => {
  it('版本冲突时保留已有计划选择并阻止覆盖当前版本', () => {
    const onRefreshPlans = vi.fn();
    const onConfirm = vi.fn();
    render(
      <PlanDestinationDialog
        direction={reviewDirectionReadyFixture.directions[0]}
        existingPlans={reviewDirectionReadyFixture.existingPlans}
        initialSelection={{
          kind: 'existing_plan',
          planId: 'plan-backend',
        }}
        isOpen
        onClose={vi.fn()}
        onConfirm={onConfirm}
        onRefreshPlans={onRefreshPlans}
        status="version_conflict"
        statusMessage="该计划已产生新版本，请刷新后重新确认。"
      />
    );
    const container = document.body;

    expect(container.textContent).toContain('该计划已产生新版本');
    expect(
      container.querySelector<HTMLInputElement>(
        '[data-plan-destination="existing_plan"]'
      )?.checked
    ).toBe(true);
    expect(
      container.querySelector<HTMLButtonElement>(
        '[data-confirm-plan-destination]'
      )?.disabled
    ).toBe(true);
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-refresh-existing-plans]')
        ?.click()
    );
    expect(onRefreshPlans).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
