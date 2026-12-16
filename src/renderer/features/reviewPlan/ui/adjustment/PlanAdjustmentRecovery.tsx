// 计划调整异常与恢复状态的展示边界。
import { createI18nTextProxy } from 'i18n/proxyText';
import {
  CircleAlert,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { PlanAdjustmentDisplayModel } from '../../model/reviewPlanDisplayModels';
import { REVIEW_PLAN_SUPPORT_SURFACE } from '../reviewPlanVisualStyles';
import { PlanAdjustmentSummary } from './PlanAdjustmentSummary';

/** 需要恢复提示的计划调整状态。 */
export type PlanAdjustmentRecoveryStatus = Extract<
  PlanAdjustmentDisplayModel['status'],
  | 'rejected'
  | 'conflict'
  | 'request_timeout'
  | 'recovering'
  | 'checkpoint_error'
  | 'error'
>;

/** 计划调整异常恢复参数。 */
export interface PlanAdjustmentRecoveryProps {
  /** 当前异常或恢复中的调整展示模型。 */
  model: PlanAdjustmentDisplayModel & {
    /** 异常或恢复中的稳定状态。 */
    status: PlanAdjustmentRecoveryStatus;
  };
  /** 返回当前调整所属的复习计划总览。 */
  onBackToPlan: () => void;
  /** 基于当前业务版本恢复调整流程。 */
  onRestore: () => void;
  /** 基于当前业务版本重新生成调整。 */
  onRetry: () => void;
}

interface RecoveryPresentation {
  /** 异常或恢复状态标题。 */
  title: string;
  /** 当前业务版本的安全说明。 */
  safety: string;
  /** 可执行恢复动作的用户可读文案。 */
  actionLabel?: string;
}

const RECOVERY_ACTION: Record<
  PlanAdjustmentRecoveryStatus,
  'retry' | 'restore' | undefined
> = {
  conflict: 'retry',
  rejected: 'retry',
  request_timeout: 'retry',
  recovering: undefined,
  checkpoint_error: 'restore',
  error: 'retry',
};

const PRESENTATION = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.adjustmentRecovery.status',
  {
    conflict: {
      title: 'Plan version updated',
      safety:
        'The current version was not overwritten; the old patch will not be forced through.',
      actionLabel: 'Generate again from the latest version',
    },
    rejected: {
      title: 'Current plan retained',
      safety:
        'The candidate version was not applied; the adjustment record remains available.',
      actionLabel: 'Re-evaluate adjustment',
    },
    request_timeout: {
      title: 'Adjustment generation timed out',
      safety:
        'The current plan remains available; no version was created or overwritten.',
      actionLabel: 'Retry adjustment generation',
    },
    recovering: {
      title: 'Restoring adjustment flow',
      safety:
        'The business plan remains available; operations will not repeat until recovery completes.',
    },
    checkpoint_error: {
      title: 'Adjustment flow needs recovery',
      safety:
        'The business plan is unchanged; the execution cursor will be rebuilt from the current version.',
      actionLabel: 'Restore adjustment flow',
    },
    error: {
      title: 'Adjustment unavailable',
      safety:
        'The current plan remains available; no candidate change was applied.',
      actionLabel: 'Retry adjustment generation',
    },
  } satisfies Record<PlanAdjustmentRecoveryStatus, RecoveryPresentation>
) as Record<PlanAdjustmentRecoveryStatus, RecoveryPresentation>;

/** 在完整差异下方展示不覆盖当前版本的恢复操作。 */
export const PlanAdjustmentRecovery = ({
  model,
  onBackToPlan,
  onRestore,
  onRetry,
}: PlanAdjustmentRecoveryProps) => {
  const presentation = PRESENTATION[model.status];
  const action = RECOVERY_ACTION[model.status];
  const isRecovering = model.status === 'recovering';
  const StatusIcon = isRecovering ? LoaderCircle : CircleAlert;

  return (
    <div className="space-y-3" data-plan-adjustment-recovery={model.status}>
      <PlanAdjustmentSummary model={model} onBackToPlan={onBackToPlan} />
      <section
        className={`flex flex-col gap-3 ${REVIEW_PLAN_SUPPORT_SURFACE} px-4 py-3 sm:flex-row sm:items-center sm:justify-between`}
      >
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]">
            <StatusIcon
              aria-hidden="true"
              className={`h-4 w-4 ${
                isRecovering ? 'animate-spin motion-reduce:animate-none' : ''
              }`}
            />
          </span>
          <span className="min-w-0">
            <strong className="block text-xs font-medium text-[var(--ui-text-primary)]">
              {presentation.title}
            </strong>
            <span className="mt-0.5 block text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
              {model.statusMessage}
            </span>
            <span className="mt-1 inline-flex items-center gap-1 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]">
              <ShieldCheck
                aria-hidden="true"
                className="h-3 w-3 text-[var(--ui-status-info)]"
              />
              {presentation.safety}
            </span>
          </span>
        </div>
        {action && presentation.actionLabel ? (
          <button
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)] transition-colors hover:bg-[var(--ui-neutral-hover)]"
            data-restore-plan-adjustment={
              action === 'restore' ? true : undefined
            }
            data-retry-plan-adjustment={action === 'retry' ? true : undefined}
            onClick={action === 'restore' ? onRestore : onRetry}
            type="button"
          >
            <RotateCcw aria-hidden="true" className="h-3 w-3" />
            {presentation.actionLabel}
          </button>
        ) : null}
      </section>
    </div>
  );
};
