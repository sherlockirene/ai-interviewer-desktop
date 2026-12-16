import { createI18nTextProxy } from 'i18n/proxyText';
import type {
  ReviewPlanLibraryDisplayModel,
  ReviewPlanLibraryGroupId,
  ReviewPlanLibraryItemDisplayModel,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import {
  REVIEW_PLAN_LIBRARY_GROUP_ORDER,
  REVIEW_PLAN_LIBRARY_PAGE_SIZE,
  REVIEW_PLAN_LIBRARY_PREVIEW_LIMIT,
} from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
// 真实复习计划和版本数据到工作区侧栏展示模型的映射。
import { buildReviewPlanLibrarySelection } from 'renderer/features/reviewPlan/model/reviewPlanLibrarySelection';
import type {
  ReviewPlan,
  ReviewPlanVersionBundle,
} from 'shared/review-plan/types';
import { reviewPlanModelText } from './reviewPlanModelText';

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

const STATUS_LABELS = createI18nTextProxy(
  'reviewPlan',
  'model.workspace.status',
  {
    active: '进行中',
    paused: '已暂停',
    completed: '已完成',
    archived: '已归档',
    generating: '生成中',
    generation_failed: '生成失败',
    generation_cancelled: '生成已取消',
  }
);

/** 工作区侧栏纯映射参数。 */
export interface BuildReviewPlanWorkspaceModelInput {
  /** 包含归档项的全部长期计划。 */
  plans: ReviewPlan[];
  /** 当前可恢复的计划版本。 */
  bundlesByPlanId: ReadonlyMap<string, ReviewPlanVersionBundle>;
  /** 当前路由选中的计划。 */
  selectedPlanId?: string;
  /** 本地搜索文本。 */
  searchQuery: string;
  /** 侧栏是否收起。 */
  sidebarCollapsed: boolean;
  /** 是否进入批量选择。 */
  bulkMode: boolean;
  /** 批量选择的计划标识。 */
  selectedPlanIds: string[];
  /** 已展开并分页的分组。 */
  expandedGroupIds: ReviewPlanLibraryGroupId[];
  /** 每个分组当前页码。 */
  groupPages: Partial<Record<ReviewPlanLibraryGroupId, number>>;
  /** 用于稳定生成更新时间文案的当前时间。 */
  now?: number;
}

const mapGroupId = (
  /** 计划持久化生命周期。 */ status: ReviewPlan['status']
): ReviewPlanLibraryGroupId =>
  status === 'paused' || status === 'completed' || status === 'archived'
    ? status
    : 'active';

const formatUpdatedAt = (
  /** 最近更新时间。 */ updatedAt: number,
  /** 映射发生时间。 */ now: number
): string => {
  const elapsed = Math.max(0, now - updatedAt);
  if (elapsed < 60_000)
    return reviewPlanModelText('workspace.updatedJustNow', '刚刚更新');
  if (elapsed < 3_600_000)
    return reviewPlanModelText(
      'workspace.updatedMinutes',
      '{{count}} 分钟前更新',
      {
        count: Math.floor(elapsed / 60_000),
      }
    );
  if (elapsed < 86_400_000)
    return reviewPlanModelText(
      'workspace.updatedHours',
      '{{count}} 小时前更新',
      {
        count: Math.floor(elapsed / 3_600_000),
      }
    );
  return reviewPlanModelText('workspace.updatedDays', '{{count}} 天前更新', {
    count: Math.floor(elapsed / 86_400_000),
  });
};

/** 从真实计划目录构造已验收的四组侧栏模型。 */
export const buildReviewPlanWorkspaceModel = (
  /** 计划事实和纯 UI 状态。 */ input: BuildReviewPlanWorkspaceModelInput
): ReviewPlanLibraryDisplayModel => {
  const now = input.now ?? Date.now();
  const query = input.searchQuery.trim().toLocaleLowerCase();
  const catalog = input.plans.map(plan => {
    const bundle = input.bundlesByPlanId.get(plan.id);
    const fallbackTitle = reviewPlanModelText(
      'workspace.fallbackTitle',
      '复习计划 {{id}}',
      { id: plan.id }
    );
    const searchable = [
      bundle?.version.title ?? fallbackTitle,
      bundle?.version.goal,
      ...(bundle?.stages ?? []).flatMap(stage => [
        stage.title,
        ...stage.focusAreas,
      ]),
    ]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase();
    return { plan, bundle, groupId: mapGroupId(plan.status), searchable };
  });
  const matching = catalog.filter(
    item => !query || item.searchable.includes(query)
  );
  const selection = buildReviewPlanLibrarySelection({
    matchingPlans: matching.map(item => ({
      id: item.plan.id,
      groupId: item.groupId,
    })),
    selectedPlanIds: input.selectedPlanIds,
  });
  const groups = REVIEW_PLAN_LIBRARY_GROUP_ORDER.flatMap(groupId => {
    const values = matching.filter(item => item.groupId === groupId);
    if (values.length === 0) return [];
    const expanded = input.expandedGroupIds.includes(groupId);
    const page = Math.max(1, input.groupPages[groupId] ?? 1);
    const start = expanded ? (page - 1) * REVIEW_PLAN_LIBRARY_PAGE_SIZE : 0;
    const limit = expanded
      ? REVIEW_PLAN_LIBRARY_PAGE_SIZE
      : REVIEW_PLAN_LIBRARY_PREVIEW_LIMIT;
    const items: ReviewPlanLibraryItemDisplayModel[] = values
      .slice(start, start + limit)
      .map(({ plan, bundle }) => ({
        id: plan.id,
        title:
          bundle?.version.title ??
          reviewPlanModelText('workspace.fallbackTitle', '复习计划 {{id}}', {
            id: plan.id,
          }),
        goal: bundle?.version.goal,
        status: plan.status,
        statusLabel: STATUS_LABELS[plan.status],
        updatedAtLabel: formatUpdatedAt(plan.updatedAt, now),
        selected: plan.id === input.selectedPlanId,
        progressLabel: bundle
          ? reviewPlanModelText(
              'workspace.progress',
              '{{stages}} 个训练阶段 · {{cards}} 张卡片',
              { stages: bundle.stages.length, cards: bundle.cards.length }
            )
          : plan.status === 'generation_failed' ||
              plan.status === 'generation_cancelled'
            ? reviewPlanModelText(
                'workspace.generationFailedProgress',
                '保留输入，可重新生成'
              )
            : reviewPlanModelText(
                'workspace.preparingProgress',
                '正在准备计划结构'
              ),
      }));
    return [
      {
        id: groupId,
        label: GROUP_LABELS[groupId],
        totalCount: values.length,
        previewLimit: REVIEW_PLAN_LIBRARY_PREVIEW_LIMIT,
        page,
        pageSize: REVIEW_PLAN_LIBRARY_PAGE_SIZE,
        expanded,
        items,
      },
    ];
  });
  return {
    searchQuery: input.searchQuery,
    sidebarCollapsed: input.sidebarCollapsed,
    bulkMode: input.bulkMode,
    selectedPlanId: input.selectedPlanId,
    selection,
    groups,
    searchResultLabel: query
      ? reviewPlanModelText('workspace.searchResult', '找到 {{count}} 份计划', {
          count: matching.length,
        })
      : undefined,
  };
};
