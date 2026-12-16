// 单项晋级条件卡：用环形图搭配当前值、目标和解释。
import { CheckCircle2, Circle } from 'lucide-react';
import type { ReviewPlanStageCriterionDisplayModel } from '../../model/display/reviewPlanStageDisplayModels';
import { ReviewPlanProgressRing } from './ReviewPlanProgressRing';

export interface ReviewPlanStageCriterionCardProps {
  criterion: ReviewPlanStageCriterionDisplayModel;
  completedLabel: string;
  pendingLabel: string;
  progressAriaLabel: string;
}

/** 只在展示模型提供真实百分比时绘制进度环。 */
export const ReviewPlanStageCriterionCard = ({
  completedLabel,
  criterion,
  pendingLabel,
  progressAriaLabel,
}: ReviewPlanStageCriterionCardProps) => {
  const hasProgress = typeof criterion.progressPercent === 'number';

  return (
    <div
      className="min-w-0 rounded-lg bg-[var(--ui-surface-card)] p-3"
      data-review-plan-criterion={criterion.id}
    >
      <div
        className={`flex min-w-0 items-center ${hasProgress ? 'gap-3' : ''}`}
      >
        {hasProgress ? (
          <ReviewPlanProgressRing
            ariaLabel={progressAriaLabel}
            dataAttribute="data-review-plan-criterion-gauge"
            size={68}
            tone={criterion.status === 'satisfied' ? 'completed' : 'active'}
            value={criterion.progressPercent ?? 0}
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[length:var(--ui-font-size-9px)] font-medium text-[var(--ui-text-primary)]">
              {criterion.status === 'satisfied' ? (
                <CheckCircle2
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 text-[var(--ui-status-success)]"
                />
              ) : (
                <Circle
                  aria-hidden="true"
                  className="h-3 w-3 shrink-0 text-[var(--ui-text-subtle)]"
                />
              )}
              <span>{criterion.label}</span>
            </span>
            <span
              className={`shrink-0 text-[length:var(--ui-font-size-8px)] ${
                criterion.status === 'satisfied'
                  ? 'text-[var(--ui-status-success)]'
                  : 'text-[var(--ui-status-warning)]'
              }`}
            >
              {criterion.status === 'satisfied' ? completedLabel : pendingLabel}
            </span>
          </div>
          <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-secondary)]">
            {criterion.currentLabel}
          </p>
          <p className="mt-0.5 text-[length:var(--ui-font-size-8px)] leading-3.5 text-[var(--ui-text-subtle)]">
            {criterion.targetLabel}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[length:var(--ui-font-size-8px)] leading-3.5 text-[var(--ui-text-subtle)]">
        {criterion.explanation}
      </p>
    </div>
  );
};
