// 复习工作区的可折叠计划管理侧栏。
import { createI18nTextProxy } from 'i18n/proxyText';
import {
  BookOpenCheck,
  FolderPlus,
  Plus,
  Search,
  SearchX,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  ReviewPlanLibraryBatchActionId,
  ReviewPlanLibraryDisplayModel,
  ReviewPlanLibraryGroupId,
} from '../../model/reviewPlanDisplayModels';
import { ReviewPlanSidebarGroup } from './ReviewPlanSidebarGroup';

/** 计划管理侧栏参数。 */
export interface ReviewPlanSidebarProps {
  /** 已完成分组和分页的计划目录。 */
  model: ReviewPlanLibraryDisplayModel;
  /** 用户进入或退出批量选择模式时触发。 */
  onToggleBulkMode: () => void;
  /** 搜索文本改变时触发。 */
  onSearchChange: (query: string) => void;
  /** 用户创建计划时触发。 */
  onCreatePlan: () => void;
  /** 用户打开一份计划时触发。 */
  onSelectPlan: (planId: string) => void;
  /** 用户改变批量选择时触发。 */
  onTogglePlanSelection: (planId: string) => void;
  /** 用户全选或清除当前搜索命中的全部计划时触发。 */
  onToggleSelectAllMatching: () => void;
  /** 用户按生命周期分类选择计划时触发。 */
  onSelectGroup: (groupId: ReviewPlanLibraryGroupId) => void;
  /** 用户归档单份计划时触发。 */
  onArchivePlan: (planId: string) => void;
  /** 用户恢复单份已归档计划时触发。 */
  onRestorePlan: (planId: string) => void;
  /** 用户重试生成失败计划时触发。 */
  onRetryPlan: (planId: string) => void;
  /** 用户请求删除计划时触发；调用方必须先二次确认。 */
  onRequestDeletePlans: (planIds: string[]) => void;
  /** 用户展开或收起一个完整分组时触发。 */
  onExpandGroup: (groupId: ReviewPlanLibraryGroupId) => void;
  /** 用户改变分组页码时触发。 */
  onChangeGroupPage: (groupId: ReviewPlanLibraryGroupId, page: number) => void;
  /** 用户执行批量动作时触发。 */
  onBatchAction: (actionId: ReviewPlanLibraryBatchActionId) => void;
  /** 用户进入复习设置时触发。 */
  onOpenSettings: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'sidebar', {
  title: '复习计划',
  subtitle: '计划库与训练进度',
  searchLabel: '搜索复习计划',
  searchPlaceholder: '搜索计划',
  create: '创建计划',
  bulk: '批量操作',
  exitBulk: '退出批量',
  settings: '设置',
  clearSelectAll: '清除全选',
  selectAll: '全选',
  selectByGroup: '按分类选择',
  selected: '已选',
  noSearchResult: '没有匹配的计划',
  noSearchResultDescription: '调整关键词，或清除搜索查看全部计划。',
  clearSearch: '清除搜索',
  empty: '还没有复习计划',
  emptyDescription: '创建计划后，训练进度会在这里持续更新。',
});

/** 渲染计划目录、独占搜索行和固定底部设置入口。 */
export const ReviewPlanSidebar = (
  /** 侧栏展示数据与稳定回调。 */ {
    model,
    onToggleBulkMode,
    onSearchChange,
    onCreatePlan,
    onSelectPlan,
    onTogglePlanSelection,
    onToggleSelectAllMatching,
    onSelectGroup,
    onArchivePlan,
    onRestorePlan,
    onRetryPlan,
    onRequestDeletePlans,
    onExpandGroup,
    onChangeGroupPage,
    onBatchAction,
    onOpenSettings,
  }: ReviewPlanSidebarProps
) => {
  const visibleGroups = model.groups.filter(group => group.totalCount > 0);
  const selectedCount = model.selection.selectedPlanIds.length;

  return (
    <aside
      className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] shadow-sm"
      data-review-plan-sidebar
    >
      <div
        className="flex items-center gap-2 px-3 py-3"
        data-review-sidebar-header
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
          <BookOpenCheck aria-hidden="true" className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--ui-text-primary)]">
            {TEXT.title}
          </p>
          <p className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
            {TEXT.subtitle}
          </p>
        </div>
        <button
          aria-label={TEXT.create}
          className="app-no-drag inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)] hover:bg-[var(--ui-selected-surface)]"
          data-create-review-plan
          onClick={onCreatePlan}
          title={TEXT.create}
          type="button"
        >
          <Plus aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
        <button
          aria-label={model.bulkMode ? TEXT.exitBulk : TEXT.bulk}
          aria-pressed={model.bulkMode}
          className="app-no-drag inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
          data-toggle-plan-bulk-mode
          onClick={onToggleBulkMode}
          title={model.bulkMode ? TEXT.exitBulk : TEXT.bulk}
          type="button"
        >
          <SlidersHorizontal aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="px-3 pb-2" data-review-plan-search-row>
        <label className="relative block w-full">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ui-text-subtle)]"
          />
          <input
            aria-label={TEXT.searchLabel}
            className="app-no-drag w-full rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] py-2 pl-8 pr-2 text-sm text-[var(--ui-text-primary)] outline-none placeholder:text-[var(--ui-text-subtle)] focus:border-[var(--ui-status-info-border)]"
            onChange={event => onSearchChange(event.currentTarget.value)}
            placeholder={TEXT.searchPlaceholder}
            type="search"
            value={model.searchQuery}
          />
        </label>
      </div>

      {model.bulkMode ? (
        <div
          className="space-y-2 border-y border-[var(--ui-border)] px-3 py-2.5"
          data-plan-bulk-toolbar
        >
          <div className="flex items-center gap-1.5">
            <button
              className="app-no-drag shrink-0 rounded-md border border-[var(--ui-border)] px-2 py-1.5 text-xs text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
              data-select-all-matching-plans
              onClick={onToggleSelectAllMatching}
              type="button"
            >
              {model.selection.allMatchingSelected
                ? TEXT.clearSelectAll
                : `${TEXT.selectAll} ${model.selection.matchingPlanIds.length}`}
            </button>
            <select
              aria-label={TEXT.selectByGroup}
              className="app-no-drag min-w-0 flex-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-2 py-1.5 text-xs text-[var(--ui-text-primary)] outline-none"
              data-select-plan-group
              onChange={event => {
                const groupId = event.currentTarget
                  .value as ReviewPlanLibraryGroupId;
                if (groupId) onSelectGroup(groupId);
              }}
              value=""
            >
              <option value="">{TEXT.selectByGroup}</option>
              {model.selection.groupOptions.map(option => (
                <option key={option.groupId} value={option.groupId}>
                  {`${option.label} ${option.count}`}
                </option>
              ))}
            </select>
            <span className="shrink-0 text-xs tabular-nums text-[var(--ui-text-subtle)]">
              {TEXT.selected} {selectedCount}
            </span>
          </div>
          {selectedCount > 0 ? (
            <div className="flex flex-wrap gap-1">
              {model.selection.availableActions.map(action => (
                <button
                  className={`app-no-drag rounded border px-2 py-1 text-xs disabled:opacity-35 ${
                    action.tone === 'danger'
                      ? 'border-[var(--ui-status-error-border)] text-[var(--ui-status-error)]'
                      : action.tone === 'accent'
                        ? 'border-[var(--ui-selected-border)] text-[var(--ui-action)]'
                        : 'border-[var(--ui-border)] text-[var(--ui-text-secondary)]'
                  }`}
                  disabled={!action.enabled}
                  key={action.id}
                  onClick={() =>
                    action.id === 'delete'
                      ? onRequestDeletePlans(model.selection.selectedPlanIds)
                      : onBatchAction(action.id)
                  }
                  title={action.disabledReason}
                  type="button"
                >
                  {action.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {visibleGroups.length === 0 ? (
          <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-4 text-center">
            {model.searchQuery.trim() ? (
              <>
                <SearchX
                  aria-hidden="true"
                  className="h-5 w-5 text-[var(--ui-text-subtle)]"
                />
                <p className="mt-2 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                  {TEXT.noSearchResult}
                </p>
                <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                  {TEXT.noSearchResultDescription}
                </p>
                <button
                  className="app-no-drag mt-3 rounded-md border border-[var(--ui-border)] px-2.5 py-1.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
                  data-clear-plan-search
                  onClick={() => onSearchChange('')}
                  type="button"
                >
                  {TEXT.clearSearch}
                </button>
              </>
            ) : (
              <>
                <FolderPlus
                  aria-hidden="true"
                  className="h-5 w-5 text-[var(--ui-text-subtle)]"
                />
                <p className="mt-2 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
                  {TEXT.empty}
                </p>
                <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
                  {TEXT.emptyDescription}
                </p>
                <button
                  className="app-no-drag mt-3 rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-2.5 py-1.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-action)] hover:bg-[var(--ui-selected-surface)]"
                  data-create-first-review-plan
                  onClick={onCreatePlan}
                  type="button"
                >
                  {TEXT.create}
                </button>
              </>
            )}
          </div>
        ) : null}
        {visibleGroups.map(group => (
          <ReviewPlanSidebarGroup
            group={group}
            bulkMode={model.bulkMode}
            key={group.id}
            onChangePage={onChangeGroupPage}
            onArchivePlan={onArchivePlan}
            onExpandGroup={onExpandGroup}
            onRequestDeletePlan={planId => onRequestDeletePlans([planId])}
            onRestorePlan={onRestorePlan}
            onRetryPlan={onRetryPlan}
            onSelectPlan={onSelectPlan}
            onTogglePlanSelection={onTogglePlanSelection}
            selectedPlanIds={model.selection.selectedPlanIds}
          />
        ))}
      </div>

      <button
        className="app-no-drag flex items-center gap-2 border-t border-[var(--ui-border)] px-4 py-3 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
        onClick={onOpenSettings}
        type="button"
      >
        <Settings aria-hidden="true" className="h-3.5 w-3.5" />
        {TEXT.settings}
      </button>
    </aside>
  );
};
