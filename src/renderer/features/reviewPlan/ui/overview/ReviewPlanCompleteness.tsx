// 复习计划标题旁的结构完整度圆环与安全重新生成入口。

import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { AlertCircle, RefreshCw } from 'lucide-react';
import type { ReviewPlanCompletenessDisplayModel } from '../../model/reviewPlanDisplayModels';

/** 计划完整度展示参数。 */
export interface ReviewPlanCompletenessProps {
  /** 当前计划结构的完整度状态。 */
  completeness: ReviewPlanCompletenessDisplayModel;
  /** 重新生成候选计划版本时触发。 */
  onRegeneratePlan?: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.completeness', {
  blocked: '存在关键缺口，补全前不能开始复习。',
  complete: '计划结构完整，可以按当前阶段和排期执行。',
  regenerate: '重新生成计划',
  usable: '计划可以执行，但部分内容仍可补全。',
});

const formatCompletenessTitle = (
  percentage: number,
  level: 'complete' | 'usable' | 'blocked'
): string =>
  translateI18nText(
    'reviewPlan',
    level === 'blocked'
      ? 'ui.completeness.blockedTitle'
      : 'ui.completeness.title',
    level === 'blocked'
      ? '结构字段完整度 {{percentage}}% · 当前不可执行'
      : '结构字段完整度 {{percentage}}%',
    { percentage }
  );

const formatMissingLabels = (labels: readonly string[]): string =>
  translateI18nText(
    'reviewPlan',
    'ui.completeness.missing',
    '缺少：{{labels}}',
    {
      labels: labels.join('、'),
    }
  );

/** 展示客户端计算结果，不接受 AI 自报百分比。 */
export const ReviewPlanCompleteness = (
  /** 完整度数据与无副作用操作回调。 */ {
    completeness,
    onRegeneratePlan,
  }: ReviewPlanCompletenessProps
) => {
  if (completeness.status !== 'available') {
    return (
      <span
        className="inline-flex min-w-0 max-w-64 items-center gap-1.5 rounded-md bg-[var(--ui-status-warning-surface)] px-2 py-1 align-middle text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-warning)]"
        data-plan-completeness-status={completeness.status}
        title={completeness.message}
      >
        <AlertCircle aria-hidden="true" className="h-3 w-3 shrink-0" />
        <span className="truncate">{completeness.message}</span>
        {completeness.status === 'unavailable' && onRegeneratePlan ? (
          <button
            aria-label={TEXT.regenerate}
            className="ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 font-medium text-[var(--ui-text-secondary)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-action)]"
            data-regenerate-review-plan
            onClick={onRegeneratePlan}
            title={TEXT.regenerate}
            type="button"
          >
            <RefreshCw aria-hidden="true" className="h-3 w-3" />
            {TEXT.regenerate}
          </button>
        ) : null}
      </span>
    );
  }

  const safePercentage = Math.max(0, Math.min(100, completeness.percentage));
  const description =
    completeness.level === 'complete'
      ? TEXT.complete
      : completeness.level === 'usable'
        ? TEXT.usable
        : TEXT.blocked;
  const missing =
    completeness.missingLabels.length > 0
      ? formatMissingLabels(completeness.missingLabels)
      : '';
  const tooltipText = [
    formatCompletenessTitle(safePercentage, completeness.level),
    description,
    missing,
    completeness.generationNotice?.message,
    completeness.generationNotice?.secondaryMessage,
  ]
    .filter(Boolean)
    .join(' · ');
  const ringColor =
    completeness.level === 'blocked'
      ? 'var(--ui-status-error)'
      : completeness.level === 'usable'
        ? 'var(--ui-status-warning)'
        : 'var(--ui-status-success)';

  return (
    <>
      <span className="group relative inline-flex shrink-0 align-middle">
        <span
          aria-describedby="review-plan-completeness-tooltip"
          aria-label={tooltipText}
          className="inline-flex h-8 w-8 cursor-help items-center justify-center rounded-full p-[3px]"
          data-plan-completeness={safePercentage}
          data-plan-completeness-level={completeness.level}
          data-plan-completeness-ring
          role="img"
          style={{
            background: `conic-gradient(${ringColor} ${safePercentage}%, var(--ui-border) 0)`,
          }}
          title={tooltipText}
        >
          <span className="inline-flex h-full w-full items-center justify-center rounded-full bg-[var(--ui-surface-card)] text-[length:var(--ui-font-size-8px)] font-semibold tabular-nums text-[var(--ui-text-primary)]">
            {safePercentage}%
          </span>
        </span>
        <span
          className="invisible absolute left-1/2 top-full z-30 mt-2 w-64 -translate-x-1/2 rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-3 py-2 text-left text-[length:var(--ui-font-size-9px)] font-normal leading-4 text-[var(--ui-text-primary)] opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100"
          data-plan-completeness-tooltip
          id="review-plan-completeness-tooltip"
          role="tooltip"
        >
          <span className="block font-medium">
            {formatCompletenessTitle(safePercentage, completeness.level)}
          </span>
          <span className="mt-1 block">{description}</span>
          {missing ? <span className="mt-1 block">{missing}</span> : null}
          {completeness.generationNotice ? (
            <span
              className="mt-1 block text-[var(--ui-status-warning)]"
              data-review-plan-generation-notice={
                completeness.generationNotice.kind
              }
            >
              {completeness.generationNotice.message}
              {completeness.generationNotice.secondaryMessage ? (
                <span className="mt-0.5 block">
                  {completeness.generationNotice.secondaryMessage}
                </span>
              ) : null}
            </span>
          ) : null}
        </span>
      </span>
      {onRegeneratePlan ? (
        <button
          aria-label={TEXT.regenerate}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[length:var(--ui-font-size-8px)] font-medium text-[var(--ui-text-subtle)] transition-colors hover:bg-[var(--ui-neutral-hover)] hover:text-[var(--ui-text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-action)]"
          data-regenerate-review-plan
          onClick={onRegeneratePlan}
          title={TEXT.regenerate}
          type="button"
        >
          <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" />
          {TEXT.regenerate}
        </button>
      ) : null}
      {completeness.generationNotice ? (
        <span
          className="basis-full text-[length:var(--ui-font-size-9px)] font-normal leading-4 text-[var(--ui-status-warning)]"
          data-review-plan-generation-notice={
            completeness.generationNotice.kind
          }
        >
          {completeness.generationNotice.message}
          {completeness.generationNotice.secondaryMessage ? (
            <span className="ml-1">
              {completeness.generationNotice.secondaryMessage}
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  );
};
