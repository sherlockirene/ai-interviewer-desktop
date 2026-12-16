// 复习总览的全局弹层编排，集中处理生成、强化、提醒和删除边界。
import type { ReinforcementCandidate } from 'renderer/application/domain/reviewPlan/ReinforcementCandidateService';
import type { ReviewPlanGenerationJob } from 'shared/review-plan/types';
import { ReviewPlanAdjustmentGeneratingOverlay } from './ReviewPlanAdjustmentRoute';
import { ReviewPlanGenerationOverlay } from './ui/directions/ReviewPlanGenerationOverlay';
import { ReinforcementCardSelectionDialog } from './ui/overview/ReinforcementCardSelectionDialog';
import type { ReviewActionReminderDialogProps } from './ui/overview/ReviewActionReminderDialog';
import { ReviewActionReminderDialog } from './ui/overview/ReviewActionReminderDialog';
import type { ReviewPlanDeleteDialogProps } from './ui/overview/ReviewPlanDeleteDialog';
import { ReviewPlanDeleteDialog } from './ui/overview/ReviewPlanDeleteDialog';

/** 复习总览全局弹层参数。 */
export interface ReviewPlanOverviewOverlaysProps {
  /** 当前持久化生成任务。 */
  activeGenerationJob?: ReviewPlanGenerationJob;
  /** 生成任务取消是否正在落盘。 */
  isCancellingGeneration: boolean;
  /** 请求取消当前生成任务。 */
  onCancelGeneration?: () => void;
  /** 调整计划请求是否正在生成候选。 */
  adjusting: boolean;
  /** 自主强化候选卡片。 */
  reinforcementCandidates: ReinforcementCandidate[];
  /** 是否打开自主强化选卡弹框。 */
  reinforcementSelectionOpen: boolean;
  /** 当前自主强化选中的卡片。 */
  selectedReinforcementCardIds: string[];
  /** 关闭自主强化选卡弹框。 */
  onCloseReinforcementSelection: () => void;
  /** 确认自主强化选卡。 */
  onConfirmReinforcement: () => void;
  /** 切换自主强化卡片选择。 */
  onReinforcementSelectionChange: (cardId: string, selected: boolean) => void;
  /** 全局复习行动提醒参数。 */
  reminderProps: ReviewActionReminderDialogProps;
  /** 删除计划确认弹框参数。 */
  deleteDialogProps: ReviewPlanDeleteDialogProps;
}

/** 统一渲染总览页面的全局弹层，保持各入口共用同一状态来源。 */
export const ReviewPlanOverviewOverlays = ({
  activeGenerationJob,
  isCancellingGeneration,
  onCancelGeneration,
  adjusting,
  reinforcementCandidates,
  reinforcementSelectionOpen,
  selectedReinforcementCardIds,
  onCloseReinforcementSelection,
  onConfirmReinforcement,
  onReinforcementSelectionChange,
  reminderProps,
  deleteDialogProps,
}: ReviewPlanOverviewOverlaysProps) => (
  <>
    {activeGenerationJob ? (
      <ReviewPlanGenerationOverlay
        job={activeGenerationJob}
        isCancelling={isCancellingGeneration}
        onCancel={onCancelGeneration}
      />
    ) : null}
    {adjusting ? <ReviewPlanAdjustmentGeneratingOverlay /> : null}
    <ReinforcementCardSelectionDialog
      candidates={reinforcementCandidates}
      isOpen={reinforcementSelectionOpen}
      onClose={onCloseReinforcementSelection}
      onConfirm={onConfirmReinforcement}
      onSelectionChange={onReinforcementSelectionChange}
      selectedCardIds={selectedReinforcementCardIds}
    />
    <ReviewActionReminderDialog {...reminderProps} />
    <ReviewPlanDeleteDialog {...deleteDialogProps} />
  </>
);
