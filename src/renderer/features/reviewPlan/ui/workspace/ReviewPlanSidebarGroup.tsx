// 复习计划侧栏中的单个生命周期分组。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type {
  ReviewPlanLibraryGroupDisplayModel,
  ReviewPlanLibraryGroupId,
} from '../../model/reviewPlanDisplayModels';

/** 单个计划分组参数。 */
export interface ReviewPlanSidebarGroupProps {
  /** 已完成排序和分页的计划分组。 */
  group: ReviewPlanLibraryGroupDisplayModel;
  /** 当前批量选中的计划标识。 */
  selectedPlanIds: string[];
  /** 是否进入批量选择模式。 */
  bulkMode: boolean;
  /** 用户打开计划时触发。 */
  onSelectPlan: (planId: string) => void;
  /** 用户改变批量选择时触发。 */
  onTogglePlanSelection: (planId: string) => void;
  /** 用户归档单份计划时触发。 */
  onArchivePlan: (planId: string) => void;
  /** 用户恢复单份已归档计划时触发。 */
  onRestorePlan: (planId: string) => void;
  /** 用户重试生成失败计划时触发。 */
  onRetryPlan: (planId: string) => void;
  /** 用户请求删除单份计划时触发；调用方必须先二次确认。 */
  onRequestDeletePlan: (planId: string) => void;
  /** 用户在预览和完整分页间切换时触发。 */
  onExpandGroup: (groupId: ReviewPlanLibraryGroupId) => void;
  /** 用户切换完整列表页码时触发。 */
  onChangePage: (groupId: ReviewPlanLibraryGroupId, page: number) => void;
}

const STATUS_DOT_CLASS = {
  active: 'bg-[var(--ui-status-success)]',
  paused: 'bg-[var(--ui-status-warning)]',
  completed: 'bg-[var(--ui-status-info)]',
  archived: 'bg-[var(--ui-surface-raised)]',
  generating: 'bg-[var(--chart-3)]',
  generation_failed: 'bg-[var(--ui-status-error)]',
  generation_cancelled: 'bg-[var(--ui-status-warning)]',
} as const;

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.workspaceSidebar', {
  generatingSelection:
    'Bulk selection is unavailable until plan generation completes',
  retryPlan: 'Regenerate plan',
  restorePlan: 'Restore plan',
  archivePlan: 'Archive plan',
  deletePlan: 'Delete plan',
  viewAll: 'View all {{count}} plans',
  previousPage: 'Previous page',
  nextPage: 'Next page',
});

/** 渲染一组紧凑计划条目和有限分页，不在侧栏内无限滚动。 */
export const ReviewPlanSidebarGroup = (
  /** 分组展示数据与稳定回调。 */ {
    group,
    selectedPlanIds,
    bulkMode,
    onSelectPlan,
    onTogglePlanSelection,
    onArchivePlan,
    onRestorePlan,
    onRetryPlan,
    onRequestDeletePlan,
    onExpandGroup,
    onChangePage,
  }: ReviewPlanSidebarGroupProps
) => {
  const pageCount = Math.max(1, Math.ceil(group.totalCount / group.pageSize));

  return (
    <section className="space-y-1.5" data-plan-library-group={group.id}>
      <div className="flex items-center justify-between px-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="text-xs font-medium text-[var(--ui-text-secondary)]">
            {group.label}
          </span>
          <span className="rounded-full bg-[var(--ui-surface-raised)] px-1.5 py-0.5 text-[length:var(--ui-font-size-11px)] tabular-nums text-[var(--ui-text-subtle)]">
            {group.totalCount}
          </span>
        </div>
        {group.totalCount > group.previewLimit ? (
          <button
            aria-label={translateI18nText(
              'reviewPlan',
              group.expanded
                ? 'ui.legacy.workspaceSidebar.collapseGroup'
                : 'ui.legacy.workspaceSidebar.expandGroup',
              group.expanded ? 'Collapse {{group}}' : 'View all {{group}}',
              { group: group.label }
            )}
            className="app-no-drag rounded p-1 text-[var(--ui-text-subtle)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
            data-view-all-plans={group.id}
            onClick={() => onExpandGroup(group.id)}
            type="button"
          >
            <MoreHorizontal aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <div className="space-y-1">
        {group.items.map(item => {
          const checked = selectedPlanIds.includes(item.id);
          return (
            <div
              className={`group flex items-center gap-1 rounded-md border px-1 py-1 transition-colors ${
                item.selected
                  ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)]'
                  : 'border-transparent hover:border-[var(--ui-border)] hover:bg-[var(--ui-neutral-hover)]'
              }`}
              data-plan-library-item={item.id}
              key={item.id}
            >
              {bulkMode ? (
                <button
                  aria-label={translateI18nText(
                    'reviewPlan',
                    checked
                      ? 'ui.legacy.workspaceSidebar.cancelSelection'
                      : 'ui.legacy.workspaceSidebar.selectItem',
                    checked ? 'Cancel selection {{title}}' : 'Select {{title}}',
                    { title: item.title }
                  )}
                  className={`app-no-drag flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked
                      ? 'border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] text-[var(--ui-action)]'
                      : 'border-[var(--ui-border)] text-transparent group-hover:text-[var(--ui-text-subtle)]'
                  }`}
                  data-toggle-plan-selection={item.id}
                  disabled={item.status === 'generating'}
                  onClick={() => onTogglePlanSelection(item.id)}
                  title={
                    item.status === 'generating'
                      ? TEXT.generatingSelection
                      : undefined
                  }
                  type="button"
                >
                  <Check aria-hidden="true" className="h-3 w-3" />
                </button>
              ) : null}
              <button
                className="app-no-drag min-w-0 flex-1 px-1.5 py-1 text-left"
                data-open-plan={item.id}
                disabled={bulkMode && item.status === 'generating'}
                onClick={() =>
                  bulkMode
                    ? onTogglePlanSelection(item.id)
                    : onSelectPlan(item.id)
                }
                type="button"
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${STATUS_DOT_CLASS[item.status]}`}
                  />
                  <span className="truncate text-sm font-medium text-[var(--ui-text-primary)]">
                    {item.title}
                  </span>
                </span>
                <span className="mt-1 flex items-center justify-between gap-2 pl-3.5 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
                  <span className="truncate">
                    {item.progressLabel ?? item.statusLabel}
                  </span>
                  <span className="shrink-0">{item.updatedAtLabel}</span>
                </span>
              </button>
              {!bulkMode ? (
                <span className="flex shrink-0 items-center gap-0.5 pr-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  {item.status === 'generation_failed' ||
                  item.status === 'generation_cancelled' ? (
                    <button
                      aria-label={translateI18nText(
                        'reviewPlan',
                        'ui.legacy.workspaceSidebar.retryItem',
                        'Regenerate {{title}}',
                        { title: item.title }
                      )}
                      className="app-no-drag rounded p-1.5 text-[var(--ui-text-subtle)] hover:bg-[var(--ui-selected-surface)] hover:text-[var(--ui-action)]"
                      data-retry-plan={item.id}
                      onClick={() => onRetryPlan(item.id)}
                      title={TEXT.retryPlan}
                      type="button"
                    >
                      <RefreshCw aria-hidden="true" className="h-3 w-3" />
                    </button>
                  ) : item.status === 'archived' ? (
                    <button
                      aria-label={translateI18nText(
                        'reviewPlan',
                        'ui.legacy.workspaceSidebar.restoreItem',
                        'Restore {{title}}',
                        { title: item.title }
                      )}
                      className="app-no-drag rounded p-1.5 text-[var(--ui-text-subtle)] hover:bg-[var(--ui-selected-surface)] hover:text-[var(--ui-action)]"
                      data-restore-plan={item.id}
                      onClick={() => onRestorePlan(item.id)}
                      title={TEXT.restorePlan}
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" className="h-3 w-3" />
                    </button>
                  ) : item.status !== 'generating' ? (
                    <button
                      aria-label={translateI18nText(
                        'reviewPlan',
                        'ui.legacy.workspaceSidebar.archiveItem',
                        'Archive {{title}}',
                        { title: item.title }
                      )}
                      className="app-no-drag rounded p-1.5 text-[var(--ui-text-subtle)] hover:bg-[var(--ui-status-warning-surface)] hover:text-[var(--ui-status-warning)]"
                      data-archive-plan={item.id}
                      onClick={() => onArchivePlan(item.id)}
                      title={TEXT.archivePlan}
                      type="button"
                    >
                      <Archive aria-hidden="true" className="h-3 w-3" />
                    </button>
                  ) : null}
                  {item.status !== 'generating' ? (
                    <button
                      aria-label={translateI18nText(
                        'reviewPlan',
                        'ui.legacy.workspaceSidebar.deleteItem',
                        'Delete {{title}}',
                        { title: item.title }
                      )}
                      className="app-no-drag rounded p-1.5 text-[var(--ui-text-subtle)] hover:bg-[var(--ui-status-error-surface)] hover:text-[var(--ui-status-error)]"
                      data-request-delete-plan={item.id}
                      onClick={() => onRequestDeletePlan(item.id)}
                      title={TEXT.deletePlan}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" className="h-3 w-3" />
                    </button>
                  ) : null}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      {!group.expanded && group.totalCount > group.previewLimit ? (
        <button
          className="app-no-drag flex w-full items-center justify-center rounded-md py-1.5 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
          data-view-all-plans={group.id}
          onClick={() => onExpandGroup(group.id)}
          type="button"
        >
          {translateI18nText(
            'reviewPlan',
            'ui.legacy.workspaceSidebar.viewAll',
            'View all {{count}} plans',
            { count: group.totalCount }
          )}
        </button>
      ) : null}

      {group.expanded && pageCount > 1 ? (
        <div className="flex items-center justify-between px-1 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]">
          <button
            aria-label={TEXT.previousPage}
            className="app-no-drag rounded p-1 hover:bg-[var(--ui-neutral-hover)] disabled:opacity-30"
            disabled={group.page <= 1}
            onClick={() => onChangePage(group.id, group.page - 1)}
            type="button"
          >
            <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
          <span>{`${group.page} / ${pageCount}`}</span>
          <button
            aria-label={TEXT.nextPage}
            className="app-no-drag rounded p-1 hover:bg-[var(--ui-neutral-hover)] disabled:opacity-30"
            disabled={group.page >= pageCount}
            onClick={() => onChangePage(group.id, group.page + 1)}
            type="button"
          >
            <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </section>
  );
};
