// 复习计划总览顶部的状态说明与恢复入口。
import { createI18nTextProxy } from 'i18n/proxyText';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { ReviewPlanDisplayStatus } from '../../model/reviewPlanDisplayModels';

/** 总览状态说明参数。 */
export interface ReviewPlanOverviewStatusProps {
  /** 总览数据准备状态。 */
  status: ReviewPlanDisplayStatus;
  /** 当前状态的用户可读解释。 */
  message?: string;
  /** AI 评估缺失或失败时重新请求。 */
  onRetryEvaluation?: () => void;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.overviewStatus', {
  partial: '部分数据仍可使用',
  retry: '重新生成 AI 洞察',
  unavailable: '当前数据暂不可用',
});

/** 保留现有报告并在其上方解释缺失或恢复操作。 */
export const ReviewPlanOverviewStatus = (
  /** 展示状态和无副作用恢复回调。 */ {
    status,
    message,
    onRetryEvaluation,
  }: ReviewPlanOverviewStatusProps
) => {
  if (status === 'ready') return null;
  const isPartial = status === 'partial';
  const canRetry =
    ['partial', 'error', 'stale'].includes(status) && onRetryEvaluation;

  return (
    <aside
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2.5"
      data-review-plan-status={status}
    >
      <div className="flex min-w-0 items-start gap-2">
        <AlertTriangle
          aria-hidden="true"
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ui-status-warning)]"
        />
        <div>
          <p className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]">
            {isPartial ? TEXT.partial : TEXT.unavailable}
          </p>
          {message ? (
            <p className="mt-0.5 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
              {message}
            </p>
          ) : null}
        </div>
      </div>
      {canRetry ? (
        <button
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-primary)]"
          data-retry-plan-evaluation
          onClick={onRetryEvaluation}
          type="button"
        >
          <RefreshCw aria-hidden="true" className="h-3 w-3" />
          {TEXT.retry}
        </button>
      ) : null}
    </aside>
  );
};
