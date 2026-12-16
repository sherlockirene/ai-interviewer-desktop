// 复习工作区侧栏计划库的展示契约。

import type { ReviewPlanLifecycleDisplayStatus } from './reviewPlanOverviewDisplayModel';

/** 计划库固定分组顺序；零数量分组由展示层隐藏。 */
export const REVIEW_PLAN_LIBRARY_GROUP_ORDER = [
  'active',
  'paused',
  'completed',
  'archived',
] as const;

/** 每组收起时默认展示最近五份计划。 */
export const REVIEW_PLAN_LIBRARY_PREVIEW_LIMIT = 5;

/** 展开计划组后的单页数量，避免无限滚动。 */
export const REVIEW_PLAN_LIBRARY_PAGE_SIZE = 10;

/** 计划库中允许出现的分组。 */
export type ReviewPlanLibraryGroupId =
  (typeof REVIEW_PLAN_LIBRARY_GROUP_ORDER)[number];

/** 计划库批量操作的稳定标识。 */
export type ReviewPlanLibraryBatchActionId =
  | 'pause'
  | 'resume'
  | 'archive'
  | 'restore'
  | 'delete';

/** 计算批量范围时使用的轻量计划索引。 */
export interface ReviewPlanLibrarySelectionPlan {
  /** 计划稳定标识。 */
  id: string;
  /** 计划当前所属生命周期分组。 */
  groupId: ReviewPlanLibraryGroupId;
}

/** 计划库中的一份轻量计划摘要。 */
export interface ReviewPlanLibraryItemDisplayModel {
  /** 计划稳定标识。 */
  id: string;
  /** 计划标题。 */
  title: string;
  /** 计划生命周期状态。 */
  status: ReviewPlanLifecycleDisplayStatus;
  /** 已本地化的状态文案。 */
  statusLabel: string;
  /** 最近更新时间的用户可读文案。 */
  updatedAtLabel: string;
  /** 当前计划是否在工作区中打开。 */
  selected: boolean;
  /** 计划目标摘要；缺失时不占位。 */
  goal?: string;
  /** 当前阶段或下一动作的紧凑说明。 */
  progressLabel?: string;
}

/** 计划库中的一个可折叠、可分页分组。 */
export interface ReviewPlanLibraryGroupDisplayModel {
  /** 分组稳定标识。 */
  id: ReviewPlanLibraryGroupId;
  /** 分组标题。 */
  label: string;
  /** 分组内全部计划数量。 */
  totalCount: number;
  /** 收起状态最多展示的最近计划数量。 */
  previewLimit: number;
  /** 展开状态当前页码，从 1 开始。 */
  page: number;
  /** 展开状态每页最多展示的计划数量。 */
  pageSize: number;
  /** 当前分组是否进入分页展开状态。 */
  expanded: boolean;
  /** 当前预览或当前分页实际展示的计划。 */
  items: ReviewPlanLibraryItemDisplayModel[];
}

/** 一项可由当前批量选择触发的操作。 */
export interface ReviewPlanLibraryBatchActionDisplayModel {
  /** 操作稳定标识。 */
  id: ReviewPlanLibraryBatchActionId;
  /** 操作按钮文案。 */
  label: string;
  /** 普通、强调或危险操作的视觉语义。 */
  tone: 'default' | 'accent' | 'danger';
  /** 当前选择是否满足操作约束。 */
  enabled: boolean;
  /** 操作不可用时的用户可读原因。 */
  disabledReason?: string;
}

/** 计划库批量选择的展示状态。 */
export interface ReviewPlanLibrarySelectionDisplayModel {
  /** 当前选中的计划标识。 */
  selectedPlanIds: string[];
  /** 当前搜索命中的全部计划标识，包含尚未展示的分页项目。 */
  matchingPlanIds: string[];
  /** 当前搜索命中的计划是否已全部选中。 */
  allMatchingSelected: boolean;
  /** 可按生命周期分类选择的完整范围。 */
  groupOptions: ReviewPlanLibraryGroupSelectionDisplayModel[];
  /** 根据所选计划生命周期计算出的可用操作。 */
  availableActions: ReviewPlanLibraryBatchActionDisplayModel[];
}

/** 批量模式中的一个分类选择范围。 */
export interface ReviewPlanLibraryGroupSelectionDisplayModel {
  /** 生命周期分组。 */
  groupId: ReviewPlanLibraryGroupId;
  /** 用户可读的分组名称。 */
  label: string;
  /** 当前搜索下该分类命中的计划数量。 */
  count: number;
  /** 当前搜索下该分类的全部计划标识。 */
  planIds: string[];
}

/** 复习工作区侧栏计划库的完整展示模型。 */
export interface ReviewPlanLibraryDisplayModel {
  /** 搜索框当前查询文本。 */
  searchQuery: string;
  /** 侧栏当前是否收起。 */
  sidebarCollapsed: boolean;
  /** 是否已进入显式批量选择模式。 */
  bulkMode: boolean;
  /** 工作区当前打开的计划标识。 */
  selectedPlanId?: string;
  /** 批量选择与操作状态。 */
  selection: ReviewPlanLibrarySelectionDisplayModel;
  /** 按固定顺序提供的非空计划分组。 */
  groups: ReviewPlanLibraryGroupDisplayModel[];
  /** 搜索模式下的结果数量说明。 */
  searchResultLabel?: string;
}
