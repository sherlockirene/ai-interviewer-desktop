// 复习工作区展开与折叠正常态的 Storybook 验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useMemo, useState } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
import type {
  ReviewPlanLibraryDisplayModel,
  ReviewPlanLibraryGroupId,
} from '../../../model/reviewPlanDisplayModels';
import { buildReviewPlanLibrarySelection } from '../../../model/reviewPlanLibrarySelection';
import { buildReviewPlanOverviewViewState } from '../../../model/reviewPlanOverviewViewState';
import { ReviewPlanDeleteDialog } from '../../overview/ReviewPlanDeleteDialog';
import { ReviewPlanOverview } from '../../overview/ReviewPlanOverview';
import { ReviewPlanWorkspaceShell } from '../ReviewPlanWorkspaceShell';
import {
  reviewPlanWorkspaceReadyCatalog,
  reviewPlanWorkspaceReadyFixture,
} from './reviewPlanWorkspaceReadyFixture';

/** 工作区 Story 参数。 */
interface ReviewPlanWorkspaceStoryProps {
  /** Story 初始是否收起侧栏。 */
  initiallyCollapsed: boolean;
}

/** 在生产形状展示模型上演示侧栏切换、搜索和批量选择。 */
const ReviewPlanWorkspaceStory = (
  /** 当前视觉入口参数。 */ {
    initiallyCollapsed,
  }: ReviewPlanWorkspaceStoryProps
) => {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [bulkMode, setBulkMode] = useState(false);
  const [sidebarWidthPercent, setSidebarWidthPercent] = useState(22);
  const [query, setQuery] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState('plan-backend');
  const [selectedPlanIds, setSelectedPlanIds] = useState<string[]>([]);
  const [pendingDeletePlanIds, setPendingDeletePlanIds] = useState<string[]>(
    []
  );
  const [expandedGroupId, setExpandedGroupId] =
    useState<ReviewPlanLibraryGroupId>();

  const library = useMemo<ReviewPlanLibraryDisplayModel>(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const matchingPlans = reviewPlanWorkspaceReadyCatalog.filter(plan =>
      normalizedQuery
        ? plan.title.toLocaleLowerCase().includes(normalizedQuery)
        : true
    );
    return {
      ...reviewPlanWorkspaceReadyFixture,
      searchQuery: query,
      sidebarCollapsed: collapsed,
      bulkMode,
      selectedPlanId,
      selection: buildReviewPlanLibrarySelection({
        matchingPlans,
        selectedPlanIds,
      }),
      groups: reviewPlanWorkspaceReadyFixture.groups
        .map(group => ({
          ...group,
          expanded: group.id === expandedGroupId,
          items: group.items
            .filter(item =>
              normalizedQuery
                ? item.title.toLocaleLowerCase().includes(normalizedQuery)
                : true
            )
            .map(item => ({ ...item, selected: item.id === selectedPlanId })),
        }))
        .filter(group => group.items.length > 0),
      searchResultLabel: normalizedQuery ? '按计划标题匹配' : undefined,
    };
  }, [
    bulkMode,
    collapsed,
    expandedGroupId,
    query,
    selectedPlanId,
    selectedPlanIds,
  ]);

  return (
    <>
      <ReviewPlanWorkspaceShell
        library={library}
        onArchivePlan={() => undefined}
        onBatchAction={() => undefined}
        onChangeGroupPage={() => undefined}
        onCreatePlan={() => undefined}
        onExpandGroup={groupId =>
          setExpandedGroupId(current =>
            current === groupId ? undefined : groupId
          )
        }
        onOpenSettings={() => undefined}
        onRequestDeletePlans={setPendingDeletePlanIds}
        onRestorePlan={() => undefined}
        onRetryPlan={() => undefined}
        onReturnToInterview={() => undefined}
        onSearchChange={setQuery}
        onSelectGroup={groupId => {
          const group = library.selection.groupOptions.find(
            option => option.groupId === groupId
          );
          setSelectedPlanIds(group?.planIds ?? []);
        }}
        onSelectPlan={setSelectedPlanId}
        onTogglePlanSelection={planId =>
          setSelectedPlanIds(current =>
            current.includes(planId)
              ? current.filter(id => id !== planId)
              : [...current, planId]
          )
        }
        onToggleSelectAllMatching={() =>
          setSelectedPlanIds(
            library.selection.allMatchingSelected
              ? []
              : library.selection.matchingPlanIds
          )
        }
        onToggleBulkMode={() => {
          setBulkMode(current => !current);
          setSelectedPlanIds([]);
        }}
        onToggleSidebar={() => setCollapsed(current => !current)}
        onSidebarWidthChange={setSidebarWidthPercent}
        sidebarWidthPercent={sidebarWidthPercent}
        overview={
          <ReviewPlanOverview
            model={reviewPlanOverviewReadyFixture}
            viewState={buildReviewPlanOverviewViewState({
              model: reviewPlanOverviewReadyFixture,
            })}
            onArchivePlan={() => undefined}
            onCreatePlan={() => undefined}
            onDeletePlan={() => undefined}
            onOpenAdjustment={() => undefined}
            onOpenCard={() => undefined}
            onPausePlan={() => undefined}
            onRegeneratePlan={() => undefined}
            onResumePlan={() => undefined}
            onRestorePlan={() => undefined}
            onRetryEvaluation={() => undefined}
            onSelectPlan={setSelectedPlanId}
            onStartReinforcement={() => undefined}
            onStartReview={() => undefined}
            showPlanSwitcher={false}
          />
        }
      />
      <ReviewPlanDeleteDialog
        isDeleting={false}
        isOpen={pendingDeletePlanIds.length > 0}
        onCancel={() => setPendingDeletePlanIds([])}
        onConfirm={() => setPendingDeletePlanIds([])}
        planTitle={
          pendingDeletePlanIds.length === 1
            ? (reviewPlanWorkspaceReadyCatalog.find(
                plan => plan.id === pendingDeletePlanIds[0]
              )?.title ?? '当前复习计划')
            : `选中的 ${pendingDeletePlanIds.length} 份复习计划`
        }
      />
    </>
  );
};

const meta = {
  title: 'Renderer/ReviewPlan/Workspace/ReviewPlanWorkspaceShell',
  component: ReviewPlanWorkspaceStory,
  args: { initiallyCollapsed: false },
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story, context) => (
      <ThemeScope
        preferences={{
          mode: context.globals.darkMode === 'light' ? 'light' : 'dark',
          accent:
            context.globals.accent === 'blue' ||
            context.globals.accent === 'violet'
              ? context.globals.accent
              : 'mint',
        }}
        className="relative h-screen w-screen overflow-hidden bg-[var(--ui-surface-base)] text-[var(--ui-text-primary)]"
      >
        <div
          className="pointer-events-none absolute left-3 top-[17px] z-50 flex gap-2"
          data-native-window-controls
        >
          <span className="h-3 w-3 rounded-full bg-red-400/90" />
          <span className="h-3 w-3 rounded-full bg-amber-300/90" />
          <span className="h-3 w-3 rounded-full bg-emerald-400/90" />
        </div>
        <Story />
      </ThemeScope>
    ),
  ],
} satisfies Meta<typeof ReviewPlanWorkspaceStory>;

export default meta;
type Story = StoryObj<typeof meta>;

/** 计划管理工作区默认展开状态。 */
export const Expanded: Story = {};

/** 为主报告释放更多横向空间的折叠状态。 */
export const Collapsed: Story = { args: { initiallyCollapsed: true } };
