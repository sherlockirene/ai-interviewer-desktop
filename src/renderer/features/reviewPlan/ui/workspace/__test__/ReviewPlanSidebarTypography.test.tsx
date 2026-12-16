// 复习侧栏字号锁：与面试侧栏基准（标题 text-sm、次要行 text-[11px]）对齐。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { reviewPlanWorkspaceReadyFixture } from '../__storybooks__/reviewPlanWorkspaceReadyFixture';
import { ReviewPlanSidebar } from '../ReviewPlanSidebar';

const roots: ReturnType<typeof createRoot>[] = [];

const renderSidebar = () => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const noop = vi.fn();
  act(() =>
    root.render(
      <ReviewPlanSidebar
        model={reviewPlanWorkspaceReadyFixture}
        onArchivePlan={noop}
        onBatchAction={noop}
        onChangeGroupPage={noop}
        onCreatePlan={noop}
        onExpandGroup={noop}
        onOpenSettings={noop}
        onRequestDeletePlans={noop}
        onRetryPlan={noop}
        onRestorePlan={noop}
        onSearchChange={noop}
        onSelectGroup={noop}
        onSelectPlan={noop}
        onToggleBulkMode={noop}
        onTogglePlanSelection={noop}
        onToggleSelectAllMatching={noop}
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

const spanByClassFragment = (item: Element | null, fragment: string) =>
  Array.from(item?.querySelectorAll<HTMLElement>('span') ?? []).find(span =>
    span.className.includes(fragment)
  );

describe('ReviewPlanSidebar typography', () => {
  it('头部标题与列表项标题对齐面试侧栏 text-sm', () => {
    const container = renderSidebar();

    const header = container.querySelector('[data-review-sidebar-header]');
    expect(header?.querySelector('p')?.className).toContain('text-sm');

    const item = container.querySelector('[data-open-plan="plan-backend"]');
    expect(spanByClassFragment(item, 'font-medium')?.className).toContain(
      'text-sm'
    );
  });

  it('头部副标题与列表项次要行使用全局可缩放的小字号', () => {
    const container = renderSidebar();

    const header = container.querySelector('[data-review-sidebar-header]');
    expect(header?.querySelectorAll('p')[1]?.className).toContain(
      'text-[length:var(--ui-font-size-11px)]'
    );

    const item = container.querySelector('[data-open-plan="plan-backend"]');
    expect(spanByClassFragment(item, 'mt-1')?.className).toContain(
      'text-[length:var(--ui-font-size-11px)]'
    );
  });

  it('搜索输入对齐面试侧栏 text-sm', () => {
    const container = renderSidebar();

    const input = container.querySelector<HTMLInputElement>(
      '[data-review-plan-search-row] input'
    );
    expect(input?.className).toContain('text-sm');
  });

  it('侧栏根暴露稳定选择器供镜头取景', () => {
    const container = renderSidebar();

    expect(container.querySelector('[data-review-plan-sidebar]')).toBeTruthy();
  });
});
