// 展示需要用户决策的重大计划调整。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { ShieldCheck } from 'lucide-react';
import type { PlanAdjustmentDisplayModel } from '../../model/reviewPlanDisplayModels';
import { PlanAdjustmentSummary } from './PlanAdjustmentSummary';

/** 重大计划调整确认参数。 */
export interface PlanChangeApprovalProps {
  /** 等待确认的计划调整。 */
  model: PlanAdjustmentDisplayModel;
  /** 返回当前调整所属的复习计划总览。 */
  onBackToPlan: () => void;
  /** 用户批准并应用候选版本。 */
  onApprove: () => void;
  /** 用户拒绝调整并保留当前版本。 */
  onReject: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.changeApproval', {
  approve: '批准并应用',
  decisionDescription: '确认前不会改写当前计划；批准后才会创建新的不可变版本。',
  reject: '保留当前计划',
});

const currentVersion = (version: string) =>
  translateI18nText(
    'reviewPlan',
    'ui.legacy.changeApproval.currentVersion',
    '当前 {{version}} 继续生效',
    { version }
  );

/** 将重大调整的最终决策明确交给用户。 */
export const PlanChangeApproval = ({
  model,
  onApprove,
  onBackToPlan,
  onReject,
}: PlanChangeApprovalProps) => (
  <div className="space-y-3" data-plan-change-approval={model.patchId}>
    <PlanAdjustmentSummary model={model} onBackToPlan={onBackToPlan} />
    <section className="flex flex-col gap-3 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
          <ShieldCheck aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="min-w-0">
          <strong className="block text-xs font-medium text-[var(--ui-text-primary)]">
            {currentVersion(model.baseVersionLabel)}
          </strong>
          <span className="mt-0.5 block text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
            {TEXT.decisionDescription}
          </span>
        </span>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">
        <button
          className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)]"
          data-reject-plan-change
          onClick={onReject}
          type="button"
        >
          {TEXT.reject}
        </button>
        <button
          className="rounded-md border border-[var(--ui-selected-border)] bg-[var(--ui-selected-surface)] px-3 py-2 text-[length:var(--ui-font-size-10px)] font-semibold text-[var(--ui-action)] transition-colors hover:bg-[var(--ui-selected-surface)]"
          data-approve-plan-change
          onClick={onApprove}
          type="button"
        >
          {TEXT.approve}
        </button>
      </div>
    </section>
  </div>
);
