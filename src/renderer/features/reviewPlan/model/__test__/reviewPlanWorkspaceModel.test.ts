// 复习工作区分组、最近五份、分页与搜索的纯映射测试。
import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import type { ReviewPlan } from 'shared/review-plan/types';
import { buildReviewPlanWorkspaceModel } from '../reviewPlanWorkspaceModel';

const plan = (
  /** 计划标识。 */ id: string,
  /** 生命周期状态。 */ status: ReviewPlan['status'],
  /** 最近更新时间。 */ updatedAt: number
): ReviewPlan => ({
  id,
  status,
  currentVersionId: status === 'generating' ? undefined : `${id}-version`,
  graphSchemaVersion: 1,
  createdAt: 1,
  updatedAt,
});

const build = (
  /** 覆盖默认映射参数。 */ overrides: Partial<
    Parameters<typeof buildReviewPlanWorkspaceModel>[0]
  > = {}
) =>
  buildReviewPlanWorkspaceModel({
    plans: [],
    bundlesByPlanId: new Map(),
    searchQuery: '',
    sidebarCollapsed: false,
    bulkMode: false,
    selectedPlanIds: [],
    expandedGroupIds: [],
    groupPages: {},
    now: 100,
    ...overrides,
  });

describe('buildReviewPlanWorkspaceModel', () => {
  it('零数量分组隐藏且进行中分组默认只展示最近五份', () => {
    const plans = Array.from({ length: 7 }, (_, index) =>
      plan(`plan-${index + 1}`, 'active', 70 - index)
    );

    const model = build({ plans });

    expect(model.groups).toHaveLength(1);
    expect(model.groups[0]).toMatchObject({
      id: 'active',
      totalCount: 7,
      previewLimit: 5,
      expanded: false,
    });
    expect(model.groups[0]?.items.map(item => item.id)).toEqual([
      'plan-1',
      'plan-2',
      'plan-3',
      'plan-4',
      'plan-5',
    ]);
  });

  it('展开分组后按十份分页且全选范围包含未显示页面', () => {
    const plans = Array.from({ length: 12 }, (_, index) =>
      plan(`plan-${index + 1}`, 'archived', 70 - index)
    );

    const model = build({
      plans,
      expandedGroupIds: ['archived'],
      groupPages: { archived: 2 },
    });

    expect(model.groups[0]?.items.map(item => item.id)).toEqual([
      'plan-11',
      'plan-12',
    ]);
    expect(model.selection.matchingPlanIds).toHaveLength(12);
  });

  it('没有完整版本的生成中计划仍可按侧栏显示标题搜索', () => {
    const model = build({
      plans: [plan('plan-generating', 'generating', 80)],
      searchQuery: 'plan-generating',
    });

    expect(model.searchResultLabel).toBe('找到 1 份计划');
    expect(model.groups[0]?.items[0]?.title).toBe(
      '复习计划 plan-generating'
    );
  });
});
