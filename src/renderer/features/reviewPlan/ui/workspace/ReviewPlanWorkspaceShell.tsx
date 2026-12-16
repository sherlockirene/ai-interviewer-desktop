// 复习计划管理工作区的页面壳。
import { createI18nTextProxy } from 'i18n/proxyText';
import { ArrowLeft, PanelLeft } from 'lucide-react';
import { type ReactNode, useRef } from 'react';
import { ResizableSplitter } from 'renderer/shared/ui/ResizableSplitter';
import type {
  ReviewPlanLibraryBatchActionId,
  ReviewPlanLibraryDisplayModel,
  ReviewPlanLibraryGroupId,
} from '../../model/reviewPlanDisplayModels';
import { ReviewPlanSidebar } from './ReviewPlanSidebar';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.workspaceShell', {
  expandSidebar: 'Expand plan sidebar',
  collapseSidebar: 'Collapse plan sidebar',
  returnToInterview: 'Back to interviews',
});

/** 复习计划管理工作区参数。 */
export interface ReviewPlanWorkspaceShellProps {
  /** 已完成分组、搜索与分页的计划库展示数据。 */
  library: ReviewPlanLibraryDisplayModel;
  /** 当前计划的现有总览内容。 */
  overview: ReactNode;
  /** 当前展开侧栏占工作区宽度的百分比。 */
  sidebarWidthPercent?: number;
  /** 用户展开或收起侧栏时触发。 */
  onToggleSidebar: () => void;
  /** 用户进入或退出批量选择模式时触发。 */
  onToggleBulkMode: () => void;
  /** 用户拖动分隔线改变侧栏宽度时触发。 */
  onSidebarWidthChange: (widthPercent: number) => void;
  /** 用户修改计划搜索条件时触发。 */
  onSearchChange: (query: string) => void;
  /** 用户创建计划时触发。 */
  onCreatePlan: () => void;
  /** 用户打开计划时触发。 */
  onSelectPlan: (planId: string) => void;
  /** 用户改变计划批量选择时触发。 */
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
  /** 用户请求永久删除计划时触发；调用方必须先二次确认。 */
  onRequestDeletePlans: (planIds: string[]) => void;
  /** 用户展开或收起一个计划分组时触发。 */
  onExpandGroup: (groupId: ReviewPlanLibraryGroupId) => void;
  /** 用户切换分组页码时触发。 */
  onChangeGroupPage: (groupId: ReviewPlanLibraryGroupId, page: number) => void;
  /** 用户执行批量计划动作时触发。 */
  onBatchAction: (actionId: ReviewPlanLibraryBatchActionId) => void;
  /** 用户打开复习设置时触发。 */
  onOpenSettings: () => void;
  /** 用户从总览返回面试时触发。 */
  onReturnToInterview: () => void;
}

/** 组合可折叠计划库、拖拽安全区和现有计划总览。 */
export const ReviewPlanWorkspaceShell = (
  /** 工作区展示数据和导航回调。 */ {
    library,
    overview,
    sidebarWidthPercent = 22,
    onToggleSidebar,
    onToggleBulkMode,
    onSidebarWidthChange,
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
    onReturnToInterview,
  }: ReviewPlanWorkspaceShellProps
) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const isWindowsWindow =
    typeof window !== 'undefined' && window.App?.runtime?.platform === 'win32';

  return (
    <div
      className={`app-drag flex ${isWindowsWindow ? 'h-full w-full' : 'h-screen w-screen'} flex-col overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]`}
      data-review-plan-workspace
    >
      <header
        className={`flex h-11 shrink-0 items-center ${isWindowsWindow ? 'pl-3' : 'pl-[78px]'} pr-3`}
        data-review-workspace-titlebar
      >
        <button
          aria-label={
            library.sidebarCollapsed ? TEXT.expandSidebar : TEXT.collapseSidebar
          }
          className="app-no-drag inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
          data-toggle-review-sidebar
          onClick={onToggleSidebar}
          type="button"
        >
          <PanelLeft aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
        <button
          className="app-no-drag ml-auto inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)]"
          data-return-to-interview
          data-product-tour="return-to-interview"
          onClick={onReturnToInterview}
          type="button"
        >
          <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
          {TEXT.returnToInterview}
        </button>
      </header>

      <div
        ref={frameRef}
        className="app-no-drag flex min-h-0 flex-1 px-3 pb-3"
        data-review-workspace-frame
      >
        {!library.sidebarCollapsed ? (
          <>
            <div
              className="h-full shrink-0"
              data-review-workspace-sidebar
              style={{ width: `${sidebarWidthPercent}%` }}
            >
              <ReviewPlanSidebar
                model={library}
                onArchivePlan={onArchivePlan}
                onBatchAction={onBatchAction}
                onChangeGroupPage={onChangeGroupPage}
                onCreatePlan={onCreatePlan}
                onExpandGroup={onExpandGroup}
                onOpenSettings={onOpenSettings}
                onSearchChange={onSearchChange}
                onSelectGroup={onSelectGroup}
                onSelectPlan={onSelectPlan}
                onRequestDeletePlans={onRequestDeletePlans}
                onRestorePlan={onRestorePlan}
                onRetryPlan={onRetryPlan}
                onToggleBulkMode={onToggleBulkMode}
                onTogglePlanSelection={onTogglePlanSelection}
                onToggleSelectAllMatching={onToggleSelectAllMatching}
              />
            </div>
            <ResizableSplitter
              className="mx-2"
              leftWidthPercent={sidebarWidthPercent}
              maxLeftPercent={40}
              measurementRootRef={frameRef}
              minLeftPercent={15}
              onResize={onSidebarWidthChange}
            />
          </>
        ) : null}
        <div
          className="min-w-0 flex-1 overflow-y-auto bg-transparent px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          data-review-workspace-main
        >
          {overview}
        </div>
      </div>
    </div>
  );
};
