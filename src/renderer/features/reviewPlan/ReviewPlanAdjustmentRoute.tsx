import { createI18nTextProxy } from 'i18n/proxyText';
import { Sparkles } from 'lucide-react';
import type { PlanAdjustmentDisplayModel } from './model/reviewPlanDisplayModels';
import { PlanAdjustmentRecovery } from './ui/adjustment/PlanAdjustmentRecovery';
import { PlanAdjustmentSummary } from './ui/adjustment/PlanAdjustmentSummary';
import { PlanChangeApproval } from './ui/adjustment/PlanChangeApproval';

const TEXT = createI18nTextProxy('reviewPlan', 'pageShell', {
  adjustmentTitle: '正在根据完整诊断生成计划调整候选…',
  adjustmentDescription: '当前计划不会在校验完成前被修改。',
});

/** 调整生成期间覆盖总览的安全等待态。 */
export const ReviewPlanAdjustmentGeneratingOverlay = () => (
  <div
    className="fixed inset-0 z-[70] flex items-center justify-center bg-[var(--ui-overlay)] backdrop-blur-sm"
    data-plan-adjustment-generating
  >
    <div className="rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-6 py-5 text-center shadow-2xl">
      <Sparkles
        aria-hidden="true"
        className="mx-auto h-5 w-5 animate-pulse text-[var(--ui-status-info)]"
      />
      <p className="mt-3 text-xs font-medium text-[var(--ui-text-primary)]">
        {TEXT.adjustmentTitle}
      </p>
      <p className="mt-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
        {TEXT.adjustmentDescription}
      </p>
    </div>
  </div>
);

/** 总览中调整计划的审批、结果和恢复态路由。 */
export interface ReviewPlanAdjustmentRouteProps {
  /** 是否正在执行调整 Graph。 */
  adjusting: boolean;
  /** 当前调整展示模型。 */
  model: PlanAdjustmentDisplayModel;
  /** 审批候选版本。 */
  onApprove: () => void | Promise<void>;
  /** 返回计划总览。 */
  onBackToPlan: () => void;
  /** 拒绝候选版本。 */
  onReject: () => void | Promise<void>;
  /** 从失败游标恢复。 */
  onRestore: () => void;
  /** 重新生成调整候选。 */
  onRetry: () => void;
}

export const ReviewPlanAdjustmentRoute = ({
  adjusting,
  model,
  onApprove,
  onBackToPlan,
  onReject,
  onRestore,
  onRetry,
}: ReviewPlanAdjustmentRouteProps) => {
  const content =
    model.status === 'approval_required' ? (
      <PlanChangeApproval
        model={model}
        onApprove={onApprove}
        onBackToPlan={onBackToPlan}
        onReject={onReject}
      />
    ) : model.status === 'applied' ? (
      <PlanAdjustmentSummary model={model} onBackToPlan={onBackToPlan} />
    ) : (
      <PlanAdjustmentRecovery
        model={model as never}
        onBackToPlan={onBackToPlan}
        onRestore={onRestore}
        onRetry={onRetry}
      />
    );

  return (
    <>
      <div className="mx-auto w-full max-w-5xl px-2 sm:px-4">{content}</div>
      {adjusting ? <ReviewPlanAdjustmentGeneratingOverlay /> : null}
    </>
  );
};
