// 当前历次回答的卡片详情与生产单卡复盘组合区域。
import { createI18nTextProxy } from 'i18n/proxyText';
import { RefreshCw, X } from 'lucide-react';
import { ReplayReviewPanel } from 'renderer/features/interview/ui/replayReview/ReplayReviewPanel';
import type { PracticeAttemptDisplayModel } from '../../model/reviewPlanDisplayModels';

/** 历次回答详情参数。 */
export interface PracticeAttemptDetailsProps {
  /** 当前选中的本次或历史 Attempt。 */
  attempt: PracticeAttemptDisplayModel;
  /** 用户为未复盘或失败的 Attempt 补生成单卡复盘。 */
  onRetryReview: (attemptId: string) => void;
  /** 是否允许覆盖当前 Attempt 已有的复盘产物。 */
  allowReviewRegeneration?: boolean;
  /** 取消当前 Attempt 正在进行的 AI 复盘。 */
  onCancelReview?: (attemptId: string) => void;
}

const TEXT = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.practiceAttemptDetails',
  {
    details: 'Practice details',
    generateReview: 'Generate AI review',
    retryReview: 'Regenerate AI review',
    cancelReview: 'Cancel AI review',
    reviewFailedGuide:
      'Regenerate to get a more complete review record and growth analysis; you can also continue with self-rating only.',
  }
);

/** 让卡片详情与单卡复盘随同一 Attempt 整体联动。 */
export const PracticeAttemptDetails = ({
  attempt,
  onRetryReview,
  allowReviewRegeneration = false,
  onCancelReview,
}: PracticeAttemptDetailsProps) => {
  const reviewGenerating = attempt.review?.status === 'generating';
  const canRetryReview =
    !reviewGenerating &&
    (allowReviewRegeneration ||
      !attempt.review ||
      attempt.review.status === 'idle' ||
      attempt.review.status === 'error');
  const reviewFailed = attempt.review?.status === 'error';
  const reviewAction = reviewGenerating ? (
    <button
      className="inline-flex items-center gap-1 rounded-md border border-[var(--ui-status-warning-border)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-status-warning)] hover:bg-[var(--ui-status-warning-surface)] disabled:cursor-not-allowed disabled:opacity-50"
      data-cancel-practice-review
      disabled={!onCancelReview}
      onClick={() => onCancelReview?.(attempt.id)}
      type="button"
    >
      <X aria-hidden="true" className="h-3 w-3" />
      {TEXT.cancelReview}
    </button>
  ) : canRetryReview ? (
    <button
      className="inline-flex items-center gap-1 rounded-md border border-[var(--ui-border)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-primary)] hover:bg-[var(--ui-neutral-hover)]"
      onClick={() => onRetryReview(attempt.id)}
      type="button"
    >
      <RefreshCw aria-hidden="true" className="h-3 w-3" />
      {reviewFailed || allowReviewRegeneration
        ? TEXT.retryReview
        : TEXT.generateReview}
    </button>
  ) : undefined;

  return (
    <section className="space-y-3" data-practice-attempt-details={attempt.id}>
      <div className="rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-medium text-[var(--ui-text-primary)]">
            {TEXT.details}
          </h3>
          <span className="text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]">
            {attempt.contentVersionLabel}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {attempt.detailRows.map(row => (
            <span
              className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-base)] px-2 py-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
              key={row}
            >
              {row}
            </span>
          ))}
        </div>
      </div>
      <div className="min-w-0" data-card-review-card>
        <ReplayReviewPanel
          cardHeaderAction={reviewAction}
          cardReview={attempt.review}
          showCardSection
          showSessionSection={false}
        />
      </div>
      {reviewFailed ? (
        <p
          className="rounded-md border border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] px-3 py-2 text-[length:var(--ui-font-size-10px)] leading-5 text-[var(--ui-status-warning)]"
          data-practice-review-failed-guide
        >
          {TEXT.reviewFailedGuide}
        </p>
      ) : null}
    </section>
  );
};
