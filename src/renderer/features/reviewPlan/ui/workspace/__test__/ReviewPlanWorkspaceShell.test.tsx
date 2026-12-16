// 复习工作区正常态必须提供稳定的计划管理结构和交互边界。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReviewPlanLibraryDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { ReviewPlanWorkspaceShell } from '../ReviewPlanWorkspaceShell';

const createItems = (
  /** 计划标识前缀。 */ prefix: string,
  /** 计划数量。 */ count: number,
  /** 计划状态。 */ status: 'active' | 'paused' | 'completed' | 'archived'
) =>
  Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${index + 1}`,
    title: `${prefix} 计划 ${index + 1}`,
    status,
    statusLabel:
      status === 'active'
        ? '进行中'
        : status === 'paused'
          ? '已暂停'
          : status === 'completed'
            ? '已完成'
            : '已归档',
    updatedAtLabel: `${index + 1} 小时前`,
    selected: prefix === 'active' && index === 0,
  }));

const model: ReviewPlanLibraryDisplayModel = {
  searchQuery: '',
  sidebarCollapsed: false,
  bulkMode: false,
  selectedPlanId: 'active-1',
  selection: {
    selectedPlanIds: [],
    matchingPlanIds: [
      'active-1',
      'active-2',
      'active-3',
      'active-4',
      'active-5',
      'active-6',
      'active-7',
      'active-8',
      'paused-1',
      'paused-2',
      'completed-1',
      'archived-1',
      'archived-2',
      'archived-3',
    ],
    allMatchingSelected: false,
    groupOptions: [
      {
        groupId: 'active',
        label: '进行中',
        count: 8,
        planIds: Array.from({ length: 8 }, (_, index) => `active-${index + 1}`),
      },
      {
        groupId: 'paused',
        label: '暂停中',
        count: 2,
        planIds: ['paused-1', 'paused-2'],
      },
      {
        groupId: 'completed',
        label: '已完成',
        count: 1,
        planIds: ['completed-1'],
      },
      {
        groupId: 'archived',
        label: '已归档',
        count: 3,
        planIds: ['archived-1', 'archived-2', 'archived-3'],
      },
    ],
    availableActions: [
      {
        id: 'archive',
        label: '归档',
        tone: 'default',
        enabled: false,
        disabledReason: '请先选择计划',
      },
    ],
  },
  groups: [
    {
      id: 'active',
      label: '进行中',
      totalCount: 8,
      previewLimit: 5,
      page: 1,
      pageSize: 10,
      expanded: false,
      items: createItems('active', 5, 'active'),
    },
    {
      id: 'paused',
      label: '暂停中',
      totalCount: 2,
      previewLimit: 5,
      page: 1,
      pageSize: 10,
      expanded: false,
      items: createItems('paused', 2, 'paused'),
    },
    {
      id: 'completed',
      label: '已完成',
      totalCount: 1,
      previewLimit: 5,
      page: 1,
      pageSize: 10,
      expanded: false,
      items: createItems('completed', 1, 'completed'),
    },
    {
      id: 'archived',
      label: '已归档',
      totalCount: 3,
      previewLimit: 5,
      page: 1,
      pageSize: 10,
      expanded: false,
      items: createItems('archived', 3, 'archived'),
    },
  ],
};

const roots: ReturnType<typeof createRoot>[] = [];

/** 渲染允许覆盖正常态计划库的工作区。 */
const renderWorkspace = (library = model) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  const callbacks = {
    onBatchAction: vi.fn(),
    onChangeGroupPage: vi.fn(),
    onCreatePlan: vi.fn(),
    onArchivePlan: vi.fn(),
    onExpandGroup: vi.fn(),
    onOpenSettings: vi.fn(),
    onRequestDeletePlans: vi.fn(),
    onRestorePlan: vi.fn(),
    onRetryPlan: vi.fn(),
    onReturnToInterview: vi.fn(),
    onSearchChange: vi.fn(),
    onSelectPlan: vi.fn(),
    onSelectGroup: vi.fn(),
    onTogglePlanSelection: vi.fn(),
    onToggleSelectAllMatching: vi.fn(),
    onToggleBulkMode: vi.fn(),
    onToggleSidebar: vi.fn(),
    onSidebarWidthChange: vi.fn(),
  };
  act(() =>
    root.render(
      <ReviewPlanWorkspaceShell
        library={library}
        overview={<div data-overview-content>计划报告</div>}
        sidebarWidthPercent={22}
        {...callbacks}
      />
    )
  );
  return { callbacks, container };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  Reflect.deleteProperty(window, 'App');
  document.body.innerHTML = '';
});
describe('ReviewPlanWorkspaceShell normal state', () => {
  it('以独占搜索行、四个非空分组和每组最近五份构成计划库', () => {
    const { container } = renderWorkspace();

    expect(container.querySelector('[data-review-plan-workspace]')).toBeTruthy();
    expect(container.querySelector('[data-review-plan-search-row] input')).toBeTruthy();
    expect(container.querySelectorAll('[data-plan-library-group]')).toHaveLength(4);
    expect(
      container.querySelectorAll(
        '[data-plan-library-group="active"] [data-plan-library-item]'
      )
    ).toHaveLength(5);
    expect(container.textContent).toContain('查看全部 8 份');
    expect(
      container.querySelector('[data-create-review-plan]')?.getAttribute('aria-label')
    ).toBe('创建计划');
    expect(
      container
        .querySelector('[data-toggle-plan-bulk-mode]')
        ?.getAttribute('aria-label')
    ).toBe('批量操作');
    expect(container.querySelector('[data-toggle-plan-selection]')).toBeNull();
    expect(container.textContent).toContain('设置');
    expect(container.querySelector('[data-overview-content]')).toBeTruthy();
  });

  it('把创建计划和批量操作收进侧栏标题右上角图标区', () => {
    const { container } = renderWorkspace();

    const sidebarHeader = container.querySelector('[data-review-sidebar-header]');
    expect(sidebarHeader?.querySelector('[data-create-review-plan]')).toBeTruthy();
    expect(
      sidebarHeader?.querySelector('[data-toggle-plan-bulk-mode]')
    ).toBeTruthy();
    expect(container.querySelector('[data-review-sidebar-action-row]')).toBeNull();
  });

  it('顶部固定侧栏切换与返回面试且不重复显示工作区标题', () => {
    const { callbacks, container } = renderWorkspace();

    const header = container.querySelector('[data-review-workspace-titlebar]');
    expect(header?.querySelector('[data-toggle-review-sidebar]')).toBeTruthy();
    expect(header?.querySelector('[data-return-to-interview]')).toBeTruthy();
    expect(header?.textContent).not.toContain('复习工作区');
    act(() => {
      header
        ?.querySelector<HTMLButtonElement>('[data-toggle-review-sidebar]')
        ?.click();
    });
    expect(callbacks.onToggleSidebar).toHaveBeenCalledOnce();
  });

  it('Windows 自绘标题栏下使用剩余视口并移除 macOS 标题栏缩进', () => {
    Object.defineProperty(window, 'App', {
      configurable: true,
      value: { runtime: { platform: 'win32' } },
    });
    const { container } = renderWorkspace();
    const page = container.querySelector('[data-review-plan-workspace]');
    const header = container.querySelector('[data-review-workspace-titlebar]');

    expect(page?.className).toContain('h-full');
    expect(page?.className).toContain('w-full');
    expect(header?.className).toContain('pl-3');
    expect(header?.className).not.toContain('pl-[78px]');
  });

  it('复用可调分栏并为侧栏与内容保留四周安全边距', () => {
    const { container } = renderWorkspace();

    expect(container.querySelector('[data-resizable-splitter]')).toBeTruthy();
    expect(
      container.querySelector<HTMLElement>('[data-review-workspace-sidebar]')
        ?.style.width
    ).toBe('22%');
    const frame = container.querySelector('[data-review-workspace-frame]');
    expect(frame?.className).toContain('px-3');
    expect(frame?.className).toContain('pb-3');
  });

  it('主内容滚动区不再形成包裹所有复习卡片的外层卡片', () => {
    const { container } = renderWorkspace();
    const main = container.querySelector<HTMLElement>(
      '[data-review-workspace-main]'
    );

    expect(main?.className).toContain('bg-transparent');
    expect(main?.className).toContain('px-4');
    expect(main?.className).toContain('py-3');
    expect(main?.className).not.toContain('rounded-2xl');
    expect(main?.className).not.toContain('border');
    expect(main?.className).not.toContain('bg-[var(--ui-surface-card)]');
  });

  it('仅在点击批量操作进入批量模式后显示计划复选框', () => {
    const regular = renderWorkspace();
    act(() => {
      regular.container
        .querySelector<HTMLButtonElement>('[data-toggle-plan-bulk-mode]')
        ?.click();
    });
    expect(regular.callbacks.onToggleBulkMode).toHaveBeenCalledOnce();

    const bulk = renderWorkspace({ ...model, bulkMode: true });
    expect(
      bulk.container.querySelectorAll('[data-toggle-plan-selection]')
    ).not.toHaveLength(0);
    expect(
      bulk.container
        .querySelector('[data-toggle-plan-bulk-mode]')
        ?.getAttribute('aria-label')
    ).toBe('退出批量');
  });

  it('隐藏零数量分组并把分页、选择和工作区操作交还调用方', () => {
    const { callbacks, container } = renderWorkspace({
      ...model,
      groups: model.groups.map(group =>
        group.id === 'archived'
          ? {
          id: 'archived',
          label: '已归档',
          totalCount: 0,
          previewLimit: 5,
          page: 1,
          pageSize: 10,
          expanded: false,
          items: [],
            }
          : group
      ),
    });

    expect(
      container.querySelectorAll('[data-plan-library-group="archived"]')
    ).toHaveLength(0);
    act(() => {
      container
        .querySelector<HTMLButtonElement>('[data-view-all-plans="active"]')
        ?.click();
      container
        .querySelector<HTMLButtonElement>('[data-open-plan="active-2"]')
        ?.click();
      container
        .querySelector<HTMLButtonElement>('[data-toggle-review-sidebar]')
        ?.click();
    });
    expect(callbacks.onExpandGroup).toHaveBeenCalledWith('active');
    expect(callbacks.onSelectPlan).toHaveBeenCalledWith('active-2');
    expect(callbacks.onToggleSidebar).toHaveBeenCalledOnce();
  });
});
