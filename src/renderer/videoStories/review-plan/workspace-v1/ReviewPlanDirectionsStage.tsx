// E02 方向页共享舞台：把复习方向建议嵌入真实复盘页（单卡复盘 + 整场复盘 + 方向区），
// 并在需要时叠加「创建计划」对话框（含卡片增删与训练设置），还原完整程序页面形态。
// 供 Baseline 定格与 Interactive 交互复用，两者各自决定对话框开合与回调去向。
import { ReplayReviewPanel } from 'renderer/features/interview/ui/replayReview/ReplayReviewPanel';
import { PlanDestinationDialog } from 'renderer/features/reviewPlan/ui/directions/PlanDestinationDialog';
import { ReviewDirectionSection } from 'renderer/features/reviewPlan/ui/directions/ReviewDirectionSection';
import type { ReviewPlanCreationDraft } from 'shared/review-plan/types';
import {
  reviewPlanReplayCardReviewFixture,
  reviewPlanReplaySessionReviewFixture,
  reviewPlanWorkspaceCreationDraftFixture,
  reviewPlanWorkspaceDirectionFixture,
  reviewPlanWorkspaceExistingPlans,
  reviewPlanWorkspacePrimaryDirection,
} from './fixtures';

const noop = () => undefined;

/** 方向页共享舞台参数：由调用方决定对话框开合与各回调去向。 */
export interface ReviewPlanDirectionsStageProps {
  /** 是否叠加「创建计划」对话框。 */
  isDialogOpen: boolean;
  /** 用户在方向区点击「选择这个方向」，参数为方向标识。 */
  onSelectDirection: (directionId: string) => void;
  /** 用户取消创建计划对话框。 */
  onDialogClose: () => void;
  /** 用户确认创建计划去向。 */
  onDialogConfirm: () => void;
  /** 用户在对话框内增删本轮候选卡片。 */
  onCardSelectionChange?: (cardId: string, selected: boolean) => void;
  /** 用户在对话框内更新目标、周期、每日时长或训练强度。 */
  onUserOverridesChange?: (
    userOverrides: ReviewPlanCreationDraft['userOverrides']
  ) => void;
}

/** 复盘页 + 方向建议 + 创建计划对话框的组合舞台。 */
export const ReviewPlanDirectionsStage = ({
  isDialogOpen,
  onSelectDirection,
  onDialogClose,
  onDialogConfirm,
  onCardSelectionChange,
  onUserOverridesChange,
}: ReviewPlanDirectionsStageProps) => (
  <div className="space-y-4">
    <ReplayReviewPanel
      cardReview={reviewPlanReplayCardReviewFixture}
      sessionReview={reviewPlanReplaySessionReviewFixture}
    />
    <ReviewDirectionSection
      model={reviewPlanWorkspaceDirectionFixture}
      onRegenerate={noop}
      onRequestCardPoolDirections={noop}
      onSelectDirection={onSelectDirection}
    />
    {isDialogOpen ? (
      <PlanDestinationDialog
        direction={reviewPlanWorkspacePrimaryDirection}
        draft={reviewPlanWorkspaceCreationDraftFixture}
        existingPlans={reviewPlanWorkspaceExistingPlans}
        isOpen
        onCardSelectionChange={onCardSelectionChange}
        onClose={onDialogClose}
        onConfirm={onDialogConfirm}
        onUserOverridesChange={onUserOverridesChange}
      />
    ) : null}
  </div>
);
