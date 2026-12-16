// 复习计划库批量选择范围与可用动作的纯计算逻辑。
import { createI18nTextProxy } from 'i18n/proxyText';
import type {
  ReviewPlanLibraryBatchActionDisplayModel,
  ReviewPlanLibraryGroupId,
  ReviewPlanLibraryGroupSelectionDisplayModel,
  ReviewPlanLibrarySelectionDisplayModel,
  ReviewPlanLibrarySelectionPlan,
} from './display/reviewPlanLibraryDisplayModel';

const GROUP_LABELS = createI18nTextProxy(
  'reviewPlan',
  'model.workspace.group',
  {
    active: '进行中',
    paused: '暂停中',
    completed: '已完成',
    archived: '已归档',
  }
);

const ACTION_LABEL = createI18nTextProxy(
  'reviewPlan',
  'model.legacy.library.actions',
  {
    pause: '暂停',
    resume: '恢复',
    archive: '归档',
    restore: '恢复',
    delete: '删除',
  }
);

const getActions = (): Record<
  'pause' | 'resume' | 'archive' | 'restore' | 'delete',
  ReviewPlanLibraryBatchActionDisplayModel
> => ({
  pause: {
    id: 'pause',
    label: ACTION_LABEL.pause,
    tone: 'default',
    enabled: true,
  },
  resume: {
    id: 'resume',
    label: ACTION_LABEL.resume,
    tone: 'accent',
    enabled: true,
  },
  archive: {
    id: 'archive',
    label: ACTION_LABEL.archive,
    tone: 'default',
    enabled: true,
  },
  restore: {
    id: 'restore',
    label: ACTION_LABEL.restore,
    tone: 'accent',
    enabled: true,
  },
  delete: {
    id: 'delete',
    label: ACTION_LABEL.delete,
    tone: 'danger',
    enabled: true,
  },
});

/** 构造批量选择展示数据的参数。 */
export interface BuildReviewPlanLibrarySelectionParams {
  /** 当前搜索命中的全部计划，不受侧栏预览和分页限制。 */
  matchingPlans: ReviewPlanLibrarySelectionPlan[];
  /** 当前用户已选中的计划标识。 */
  selectedPlanIds: string[];
}

const buildGroupOptions = (
  /** 当前搜索命中的全部计划。 */ matchingPlans: ReviewPlanLibrarySelectionPlan[]
): ReviewPlanLibraryGroupSelectionDisplayModel[] => {
  const groupOrder: ReviewPlanLibraryGroupId[] = [
    'active',
    'paused',
    'completed',
    'archived',
  ];
  return groupOrder.flatMap(groupId => {
    const planIds = matchingPlans
      .filter(plan => plan.groupId === groupId)
      .map(plan => plan.id);
    return planIds.length > 0
      ? [
          {
            groupId,
            label: GROUP_LABELS[groupId],
            count: planIds.length,
            planIds,
          },
        ]
      : [];
  });
};

const buildAvailableActions = (
  /** 当前搜索命中的全部计划。 */ matchingPlans: ReviewPlanLibrarySelectionPlan[],
  /** 当前用户已选中的计划标识。 */ selectedPlanIds: string[]
): ReviewPlanLibraryBatchActionDisplayModel[] => {
  const actions = getActions();
  const selectedGroups = new Set(
    matchingPlans
      .filter(plan => selectedPlanIds.includes(plan.id))
      .map(plan => plan.groupId)
  );
  if (selectedGroups.size === 0) return [];
  if (selectedGroups.size > 1) return [actions.delete];

  const groupId = selectedGroups.values().next().value;
  if (!groupId) return [];
  if (groupId === 'archived') return [actions.restore, actions.delete];
  if (groupId === 'active') {
    return [actions.pause, actions.archive, actions.delete];
  }
  if (groupId === 'paused') {
    return [actions.resume, actions.archive, actions.delete];
  }
  return [actions.archive, actions.delete];
};

/** 从完整搜索结果构造批量范围，避免“全选”只覆盖可见的五份计划。 */
export const buildReviewPlanLibrarySelection = (
  /** 搜索结果和当前选择。 */ {
    matchingPlans,
    selectedPlanIds,
  }: BuildReviewPlanLibrarySelectionParams
): ReviewPlanLibrarySelectionDisplayModel => {
  const matchingPlanIds = matchingPlans.map(plan => plan.id);
  return {
    selectedPlanIds,
    matchingPlanIds,
    allMatchingSelected:
      matchingPlanIds.length > 0 &&
      matchingPlanIds.every(planId => selectedPlanIds.includes(planId)),
    groupOptions: buildGroupOptions(matchingPlans),
    availableActions: buildAvailableActions(matchingPlans, selectedPlanIds),
  };
};
