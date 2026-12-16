import 'renderer/__test__/useChineseTestLanguage';
import { describe, expect, it } from 'vitest';
import { buildReviewPlanLibrarySelection } from '../reviewPlanLibrarySelection';

const plans = [
  { id: 'active-1', groupId: 'active' as const },
  { id: 'active-2', groupId: 'active' as const },
  { id: 'paused-1', groupId: 'paused' as const },
  { id: 'archived-1', groupId: 'archived' as const },
];

describe('buildReviewPlanLibrarySelection', () => {
  it('把当前搜索命中的全部计划作为全选范围而不是只包含已展示条目', () => {
    const selection = buildReviewPlanLibrarySelection({
      matchingPlans: plans,
      selectedPlanIds: ['active-1'],
    });

    expect(selection.matchingPlanIds).toEqual([
      'active-1',
      'active-2',
      'paused-1',
      'archived-1',
    ]);
    expect(selection.groupOptions).toEqual([
      {
        groupId: 'active',
        label: '进行中',
        count: 2,
        planIds: ['active-1', 'active-2'],
      },
      {
        groupId: 'paused',
        label: '暂停中',
        count: 1,
        planIds: ['paused-1'],
      },
      {
        groupId: 'archived',
        label: '已归档',
        count: 1,
        planIds: ['archived-1'],
      },
    ]);
  });

  it('跨分类选择只允许删除', () => {
    const selection = buildReviewPlanLibrarySelection({
      matchingPlans: plans,
      selectedPlanIds: ['active-1', 'archived-1'],
    });

    expect(selection.availableActions.map(action => action.id)).toEqual([
      'delete',
    ]);
  });

  it('只选择归档计划时允许恢复和删除', () => {
    const selection = buildReviewPlanLibrarySelection({
      matchingPlans: plans,
      selectedPlanIds: ['archived-1'],
    });

    expect(selection.availableActions.map(action => action.id)).toEqual([
      'restore',
      'delete',
    ]);
  });
});
