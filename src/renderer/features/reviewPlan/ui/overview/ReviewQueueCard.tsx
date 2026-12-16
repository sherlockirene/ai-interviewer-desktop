// 复习队列卡片的只读展示与来源标签语义。
import { createI18nTextProxy } from 'i18n/proxyText';
import { ArrowRight, CheckCircle2, Clock3 } from 'lucide-react';
import type { ReviewQueueItemDisplayModel } from '../../model/reviewPlanDisplayModels';
import { REVIEW_PLAN_SUPPORT_SURFACE } from '../reviewPlanVisualStyles';
import { ReviewScheduleCountdown } from './ReviewScheduleCountdown';

const DEFAULT_REASON_CLASS =
  'border-[var(--ui-border)] bg-[var(--ui-surface-card)] text-[var(--ui-text-secondary)]';
const REASON_CLASS_BY_CODE: Record<string, string> = {
  due: 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]',
  overdue:
    'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]',
  near_due:
    'border-[var(--ui-series-3-border)] bg-[var(--ui-series-3-surface)] text-[var(--chart-3)]',
  scheduled:
    'border-[var(--ui-series-3-border)] bg-[var(--ui-series-3-surface)] text-[var(--chart-3)]',
  exam_failed:
    'border-[var(--ui-status-error-border)] bg-[var(--ui-status-error-surface)] text-[var(--ui-status-error)]',
  stage_priority:
    'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]',
  new_card:
    'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]',
};

const getReasonClassName = (code?: string): string =>
  (code && REASON_CLASS_BY_CODE[code]) ?? DEFAULT_REASON_CLASS;

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queueCard', {
  recommendToday: '建议今日完成',
  recommendAhead: '可提前复习',
});

/** 队列卡片中的固定文案，避免组件依赖整个面板的状态。 */
export interface ReviewQueueCardText {
  completed: string;
  completedAt: (value: string) => string;
  currentMemory: (value: string) => string;
  estimatedDuration: (minutes: number) => string;
  selfRating: (value: string) => string;
}

/** 一张紧凑队列卡参数。 */
export interface ReviewQueueCardProps {
  /** 当前展示卡片。 */
  item: ReviewQueueItemDisplayModel;
  /** 当前分组内的展示顺序。 */
  index: number;
  /** 卡片展示文案。 */
  labels: ReviewQueueCardText;
  /** 打开卡片详情且不推进队列。 */
  onOpenCard: (cardId: string) => void;
}

/** 一题一卡展示排期、原因和时间，不充当练习入口。 */
export const ReviewQueueCard = ({
  item,
  index,
  labels,
  onOpenCard,
}: ReviewQueueCardProps) => (
  <button
    className={`group flex h-full min-h-40 w-full flex-col items-stretch ${REVIEW_PLAN_SUPPORT_SURFACE} p-3.5 text-left transition-colors duration-150 hover:bg-[var(--ui-neutral-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ui-action)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--ui-surface-card)]`}
    data-open-review-card={item.cardId}
    data-review-queue-card
    onClick={() => onOpenCard(item.cardId)}
    type="button"
  >
    <span className="flex w-full items-start justify-between gap-3">
      <span className="min-w-0 flex-1">
        <span
          className="block text-[length:var(--ui-font-size-9px)] font-medium tracking-wide text-[var(--ui-text-subtle)]"
          data-review-queue-index
        >
          {String(index + 1).padStart(2, '0')}
          {' · '}
          {item.stageLabel}
        </span>
        <span
          className="mt-1 block line-clamp-2 text-[length:var(--ui-font-size-11px)] font-semibold leading-5 text-[var(--ui-text-primary)]"
          title={item.title}
        >
          {item.title}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        {item.status === 'completed_today' ? (
          <span className="inline-flex items-center gap-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-status-success)]">
            <CheckCircle2 aria-hidden="true" className="h-3 w-3" />
            {labels.completed}
          </span>
        ) : null}
        <ArrowRight
          aria-hidden="true"
          className="h-3.5 w-3.5 text-[var(--ui-text-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ui-action)]"
        />
      </span>
    </span>

    {item.reasonLabels.length > 0 || item.recommendation ? (
      <span className="mt-2 flex flex-wrap gap-1.5" data-review-queue-tags>
        {item.reasonLabels.map((reason, index) => (
          <span
            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[length:var(--ui-font-size-9px)] ${getReasonClassName(item.reasonCodes?.[index])}`}
            data-review-reason={reason}
            key={reason}
          >
            {reason}
          </span>
        ))}
        {item.recommendation ? (
          <span
            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[length:var(--ui-font-size-9px)] ${
              item.recommendation.kind === 'today'
                ? 'border-[var(--ui-status-success-border)] bg-[var(--ui-status-success-surface)] text-[var(--ui-status-success)]'
                : 'border-[var(--ui-status-info-border)] bg-[var(--ui-status-info-surface)] text-[var(--ui-status-info)]'
            }`}
            data-review-recommendation={item.recommendation.kind}
          >
            {item.recommendation.kind === 'today'
              ? TEXT.recommendToday
              : TEXT.recommendAhead}
          </span>
        ) : null}
      </span>
    ) : null}

    <span className="mt-2 block line-clamp-2 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-secondary)]">
      {item.arrangementExplanation}
    </span>

    {item.status === 'completed_today' ? (
      <span className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
        {item.selfRatingLabel ? (
          <span>{labels.selfRating(item.selfRatingLabel)}</span>
        ) : null}
        <span>{labels.currentMemory(item.memoryLabel)}</span>
        {item.completedAtLabel ? (
          <span>{labels.completedAt(item.completedAtLabel)}</span>
        ) : null}
      </span>
    ) : null}

    <span className="mt-auto flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-3 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
      <span className="inline-flex min-w-0 items-center gap-1.5">
        <Clock3 aria-hidden="true" className="h-3 w-3 shrink-0" />
        <ReviewScheduleCountdown
          availability={item.availability}
          scheduleAt={item.scheduleAt}
          status={item.status}
        />
      </span>
      {item.status === 'pending' ? (
        <span className="shrink-0">
          {labels.estimatedDuration(item.estimatedMinutes)}
        </span>
      ) : null}
    </span>
  </button>
);
