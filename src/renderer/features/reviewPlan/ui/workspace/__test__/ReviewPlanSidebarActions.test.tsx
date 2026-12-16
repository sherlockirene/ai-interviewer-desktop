// 复习计划侧栏的单项操作与批量选择交互测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanLibraryDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { reviewPlanWorkspaceReadyFixture } from '../__storybooks__/reviewPlanWorkspaceReadyFixture';
import { ReviewPlanSidebar } from '../ReviewPlanSidebar';

const roots: ReturnType<typeof createRoot>[] = [];

const renderSidebar = (
  /** 允许覆盖正常态侧栏展示数据。 */ model: ReviewPlanLibraryDisplayModel
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const callbacks = {
    onArchivePlan: vi.fn(),
    onBatchAction: vi.fn(),
    onChangeGroupPage: vi.fn(),
    onCreatePlan: vi.fn(),
    onExpandGroup: vi.fn(),
    onOpenSettings: vi.fn(),
    onRequestDeletePlans: vi.fn(),
    onRetryPlan: vi.fn(),
    onRestorePlan: vi.fn(),
    onSearchChange: vi.fn(),
    onSelectGroup: vi.fn(),
    onSelectPlan: vi.fn(),
    onToggleBulkMode: vi.fn(),
    onTogglePlanSelection: vi.fn(),
    onToggleSelectAllMatching: vi.fn(),
  };
  act(() => root.render(<ReviewPlanSidebar model={model} {...callbacks} />));
  return { callbacks, container };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('ReviewPlanSidebar actions', () => {
  it('生成失败只允许重试或删除，生成中的计划不可批量选择', () => {
    const activeGroup = reviewPlanWorkspaceReadyFixture.groups[0]!;
    const failedItem = {
      ...activeGroup.items[0]!,
      status: 'generation_failed' as const,
      statusLabel: '生成失败',
    };
    const generatingItem = {
      ...activeGroup.items[1]!,
      status: 'generating' as const,
      statusLabel: '生成中',
    };
    const regular = renderSidebar({
      ...reviewPlanWorkspaceReadyFixture,
      groups: [
        { ...activeGroup, items: [failedItem, generatingItem] },
        ...reviewPlanWorkspaceReadyFixture.groups.slice(1),
      ],
    });

    expect(
      regular.container.querySelector(`[data-archive-plan="${failedItem.id}"]`)
    ).toBeNull();
    expect(
      regular.container.querySelector(`[data-retry-plan="${failedItem.id}"]`)
    ).toBeTruthy();
    act(() =>
      regular.container
        .querySelector<HTMLButtonElement>(`[data-retry-plan="${failedItem.id}"]`)
        ?.click()
    );
    expect(regular.callbacks.onRetryPlan).toHaveBeenCalledWith(failedItem.id);

    const bulk = renderSidebar({
      ...reviewPlanWorkspaceReadyFixture,
      bulkMode: true,
      groups: [
        { ...activeGroup, items: [failedItem, generatingItem] },
        ...reviewPlanWorkspaceReadyFixture.groups.slice(1),
      ],
    });
    expect(
      bulk.container.querySelector<HTMLButtonElement>(
        `[data-toggle-plan-selection="${generatingItem.id}"]`
      )?.disabled
    ).toBe(true);
  });

  it('搜索无结果和首次无计划都保留明确恢复动作', () => {
    const noResult = renderSidebar({
      ...reviewPlanWorkspaceReadyFixture,
      searchQuery: '不存在的计划',
      groups: [],
    });
    expect(noResult.container.textContent).toContain('没有匹配的计划');
    act(() =>
      noResult.container
        .querySelector<HTMLButtonElement>('[data-clear-plan-search]')
        ?.click()
    );
    expect(noResult.callbacks.onSearchChange).toHaveBeenCalledWith('');

    const empty = renderSidebar({
      ...reviewPlanWorkspaceReadyFixture,
      groups: [],
      searchQuery: '',
      selection: {
        ...reviewPlanWorkspaceReadyFixture.selection,
        matchingPlanIds: [],
        groupOptions: [],
      },
    });
    expect(empty.container.textContent).toContain('还没有复习计划');
    act(() =>
      empty.container
        .querySelector<HTMLButtonElement>('[data-create-first-review-plan]')
        ?.click()
    );
    expect(empty.callbacks.onCreatePlan).toHaveBeenCalledOnce();
  });

  it('在普通模式为计划提供悬浮归档、恢复和删除入口', () => {
    const { callbacks, container } = renderSidebar(
      reviewPlanWorkspaceReadyFixture
    );

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-archive-plan="plan-backend"]')
        ?.click();
      container
        .querySelector<HTMLButtonElement>('[data-restore-plan="plan-spring"]')
        ?.click();
      container
        .querySelector<HTMLButtonElement>('[data-request-delete-plan="plan-backend"]')
        ?.click();
    });

    expect(callbacks.onArchivePlan).toHaveBeenCalledWith('plan-backend');
    expect(callbacks.onRestorePlan).toHaveBeenCalledWith('plan-spring');
    expect(callbacks.onRequestDeletePlans).toHaveBeenCalledWith([
      'plan-backend',
    ]);
  });

  it('批量模式始终提供当前搜索全选和按分类选择入口', () => {
    const { callbacks, container } = renderSidebar({
      ...reviewPlanWorkspaceReadyFixture,
      bulkMode: true,
    });

    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-select-all-matching-plans]')
        ?.click();
      const categorySelect = container.querySelector<HTMLSelectElement>(
        '[data-select-plan-group]'
      );
      if (categorySelect) {
        categorySelect.value = 'archived';
        categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
    });

    expect(callbacks.onToggleSelectAllMatching).toHaveBeenCalledOnce();
    expect(callbacks.onSelectGroup).toHaveBeenCalledWith('archived');
  });

  it('批量删除只发起二次确认请求而不进入普通批量动作', () => {
    const { callbacks, container } = renderSidebar({
      ...reviewPlanWorkspaceReadyFixture,
      bulkMode: true,
      selection: {
        ...reviewPlanWorkspaceReadyFixture.selection,
        selectedPlanIds: ['plan-backend', 'plan-spring'],
        availableActions: [
          { id: 'delete', label: '删除', tone: 'danger', enabled: true },
        ],
      },
    });
    const deleteButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        '[data-plan-bulk-toolbar] button'
      )
    ).find(button => button.textContent === '删除');
    act(() => deleteButton?.click());

    expect(callbacks.onRequestDeletePlans).toHaveBeenCalledWith([
      'plan-backend',
      'plan-spring',
    ]);
    expect(callbacks.onBatchAction).not.toHaveBeenCalled();
  });
});
