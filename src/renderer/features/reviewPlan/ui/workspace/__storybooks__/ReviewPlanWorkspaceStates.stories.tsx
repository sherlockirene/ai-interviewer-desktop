// 复习工作区空态、错误和批量状态的 Storybook 验收入口。
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { ThemeScope } from 'renderer/shared/ui/theme/ThemeScope';
import { reviewPlanOverviewReadyFixture } from 'renderer/videoStories/review-plan/shared';
import type { ReviewPlanLibraryDisplayModel } from '../../../model/reviewPlanDisplayModels';
import { buildReviewPlanOverviewViewState } from '../../../model/reviewPlanOverviewViewState';
import { ReviewPlanOverview } from '../../overview/ReviewPlanOverview';
import { reviewPlanGenerationFailedFixture } from '../../overview/__storybooks__/reviewPlanOverviewStateFixtures';
import { ReviewPlanWorkspaceShell } from '../ReviewPlanWorkspaceShell';
import { ReviewPlanWorkspaceState } from '../ReviewPlanWorkspaceState';
import { reviewPlanWorkspaceReadyFixture } from './reviewPlanWorkspaceReadyFixture';
import {
  reviewWorkspaceBulkSelectionFixture,
  reviewWorkspaceGenerationFailedFixture,
  reviewWorkspaceNoPlansFixture,
  reviewWorkspaceSearchEmptyFixture,
  reviewWorkspaceSingleGroupExpandedFixture,
} from './reviewPlanWorkspaceStateFixtures';

/** 工作区状态 Story 参数。 */
interface ReviewPlanWorkspaceStatesProps {
  /** 当前侧栏展示数据。 */
  library: ReviewPlanLibraryDisplayModel;
  /** 主内容使用的状态。 */
  contentState:
    | 'no_plan'
    | 'load_failed'
    | 'ready'
    | 'batch_partial_failure'
    | 'generation_failed';
}

const readyOverview = (/** 总览可用状态。 */ generationFailed = false) => (
  <ReviewPlanOverview
    model={
      generationFailed
        ? reviewPlanGenerationFailedFixture
        : reviewPlanOverviewReadyFixture
    }
    viewState={buildReviewPlanOverviewViewState({
      model: generationFailed
        ? reviewPlanGenerationFailedFixture
        : reviewPlanOverviewReadyFixture,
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
    onSelectPlan={() => undefined}
    onStartReinforcement={() => undefined}
    onStartReview={() => undefined}
    showPlanSwitcher={false}
  />
);

const buildContent = (
  /** 当前主内容状态。 */ state: ReviewPlanWorkspaceStatesProps['contentState']
): ReactNode => {
  if (state === 'no_plan') {
    return (
      <ReviewPlanWorkspaceState
        actionLabel="创建第一份计划"
        description="可以从整轮复盘方向创建，也可以让 AI 根据值得复习的卡片提出建议。"
        detail="创建前不会写入计划；卡片、回答和复盘记录保持不变。"
        onAction={() => undefined}
        status="no_plan"
        title="从一份可执行的复习计划开始"
      />
    );
  }
  if (state === 'load_failed') {
    return (
      <ReviewPlanWorkspaceState
        actionLabel="重新加载"
        description="当前计划报告加载失败，侧栏中的其他计划仍可正常切换。"
        detail="本地计划、卡片和历次练习没有被删除。"
        onAction={() => undefined}
        status="load_failed"
        title="暂时无法打开这份计划"
      />
    );
  }
  if (state === 'batch_partial_failure') {
    return (
      <div className="space-y-3">
        <ReviewPlanWorkspaceState
          actionLabel="重试失败项"
          description="成功项已经移动分组，失败项仍保持选中，可安全重试。"
          metrics={[
            { label: '操作成功', value: '3 份' },
            { label: '需要重试', value: '2 份' },
          ]}
          onAction={() => undefined}
          status="batch_partial_failure"
          title="部分计划未完成操作"
          variant="banner"
        />
        {readyOverview()}
      </div>
    );
  }
  return readyOverview(state === 'generation_failed');
};

/** 保持侧栏可用的工作区状态组合。 */
const ReviewPlanWorkspaceStates = ({
  library,
  contentState,
}: ReviewPlanWorkspaceStatesProps) => (
  <ReviewPlanWorkspaceShell
    library={library}
    onArchivePlan={() => undefined}
    onBatchAction={() => undefined}
    onChangeGroupPage={() => undefined}
    onCreatePlan={() => undefined}
    onExpandGroup={() => undefined}
    onOpenSettings={() => undefined}
    onRequestDeletePlans={() => undefined}
    onRestorePlan={() => undefined}
    onRetryPlan={() => undefined}
    onReturnToInterview={() => undefined}
    onSearchChange={() => undefined}
    onSelectGroup={() => undefined}
    onSelectPlan={() => undefined}
    onSidebarWidthChange={() => undefined}
    onToggleBulkMode={() => undefined}
    onTogglePlanSelection={() => undefined}
    onToggleSelectAllMatching={() => undefined}
    onToggleSidebar={() => undefined}
    overview={buildContent(contentState)}
    sidebarWidthPercent={22}
  />
);

const meta = {
  title: 'Renderer/ReviewPlan/Workspace/ReviewPlanWorkspaceStates',
  component: ReviewPlanWorkspaceStates,
  args: { library: reviewPlanWorkspaceReadyFixture, contentState: 'ready' },
  parameters: { layout: 'fullscreen' },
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
} satisfies Meta<typeof ReviewPlanWorkspaceStates>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NoPlans: Story = {
  args: { library: reviewWorkspaceNoPlansFixture, contentState: 'no_plan' },
};
export const LoadFailed: Story = { args: { contentState: 'load_failed' } };
export const SearchNoResults: Story = {
  args: { library: reviewWorkspaceSearchEmptyFixture },
};
export const SingleGroupExpanded: Story = {
  args: { library: reviewWorkspaceSingleGroupExpandedFixture },
};
export const BulkSelection: Story = {
  args: { library: reviewWorkspaceBulkSelectionFixture },
};
export const BatchPartialFailure: Story = {
  args: {
    library: reviewWorkspaceBulkSelectionFixture,
    contentState: 'batch_partial_failure',
  },
};
export const GenerationFailed: Story = {
  args: {
    library: reviewWorkspaceGenerationFailedFixture,
    contentState: 'generation_failed',
  },
};
