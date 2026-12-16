// 用明确的环形刻度和前后事件卡片展示 FSRS 下一次复习信息。
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { useTranslation } from 'react-i18next';
import {
  IntervalGaugeChart,
  ReviewDateCalendarChart,
} from 'renderer/shared/ui/primitives/charts';

export interface ReviewPlanReviewIntervalChartProps {
  intervalDays?: number;
}

export interface ReviewPlanScheduleCalendarProps {
  completedAtLabel: string;
  completedAtTimestamp: number;
  intervalDays?: number;
  nextReviewAtTimestamp?: number;
  nextReviewLabel: string;
}

const TEXT = createI18nTextProxy('reviewPlan', 'ui.actionCenter', {
  current: '本次完成',
  next: '下次复习',
  reviewInterval: '间隔 {{days}} {{unit}}',
  intervalRange: '0—{{days}} {{unit}}',
  dayUnit: '天',
  daysUnit: '天',
  missing: '暂缺',
});

const formatInterval = (days: number): string =>
  new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(days);

/** 以可读端点标注的环形刻度呈现真实间隔，不使用无刻度装饰线。 */
export const ReviewPlanReviewIntervalChart = ({
  intervalDays,
}: ReviewPlanReviewIntervalChartProps) => {
  if (typeof intervalDays !== 'number') {
    return (
      <div
        className="flex min-h-20 flex-1 flex-col justify-center pt-2 text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]"
        data-recent-review-interval-chart
      >
        {TEXT.missing}
      </div>
    );
  }

  const unit = intervalDays === 1 ? TEXT.dayUnit : TEXT.daysUnit;
  const maxValue = Math.max(7, Math.ceil(intervalDays / 7) * 7);
  const ariaLabel = translateI18nText(
    'reviewPlan',
    'ui.actionCenter.reviewInterval',
    TEXT.reviewInterval,
    { days: intervalDays, unit }
  );
  const scaleLabel = translateI18nText(
    'reviewPlan',
    'ui.actionCenter.reviewIntervalScale',
    TEXT.intervalRange,
    { days: maxValue, unit }
  );

  return (
    <div
      className="grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto] justify-items-center pt-1"
      data-recent-review-interval-chart
    >
      <div className="flex min-h-0 w-full items-center justify-center">
        <IntervalGaugeChart
          ariaLabel={`${ariaLabel}，${scaleLabel}`}
          height={126}
          maxValue={maxValue}
          unitLabel={unit}
          value={intervalDays}
        />
      </div>
      <div
        className="flex w-full items-center justify-between px-2 text-[length:var(--ui-font-size-10px)] tabular-nums text-[var(--ui-text-subtle)]"
        data-recent-review-interval-scale
      >
        <span>0 {unit}</span>
        <span>
          {formatInterval(maxValue)} {unit}
        </span>
      </div>
      <span className="sr-only" data-recent-review-interval-summary>
        {ariaLabel}
      </span>
    </div>
  );
};

/** 用月历标记两次真实事件日期，并保留精确的复习时间。 */
export const ReviewPlanScheduleCalendar = ({
  completedAtLabel,
  completedAtTimestamp,
  intervalDays,
  nextReviewAtTimestamp,
  nextReviewLabel,
}: ReviewPlanScheduleCalendarProps) => {
  const { i18n } = useTranslation('reviewPlan');
  const weekdayFormatter = new Intl.DateTimeFormat(
    i18n.resolvedLanguage ?? i18n.language,
    { timeZone: 'UTC', weekday: 'narrow' }
  );
  const dayNameMap = Array.from({ length: 7 }, (_, day) =>
    weekdayFormatter.format(new Date(Date.UTC(2023, 0, day + 1)))
  );
  const intervalLabel =
    typeof intervalDays === 'number'
      ? translateI18nText(
          'reviewPlan',
          'ui.actionCenter.reviewInterval',
          TEXT.reviewInterval,
          {
            days: formatInterval(intervalDays),
            unit: intervalDays === 1 ? TEXT.dayUnit : TEXT.daysUnit,
          }
        )
      : TEXT.missing;

  const hasChronologicalTimes =
    Number.isFinite(completedAtTimestamp) &&
    typeof nextReviewAtTimestamp === 'number' &&
    Number.isFinite(nextReviewAtTimestamp) &&
    nextReviewAtTimestamp > completedAtTimestamp;

  return (
    <div className="min-h-20 flex-1 pt-1" data-recent-next-review-calendar>
      {hasChronologicalTimes ? (
        <ReviewDateCalendarChart
          ariaLabel={`${completedAtLabel}，${intervalLabel}，${nextReviewLabel}`}
          completedAtLabel={completedAtLabel}
          completedAtTimestamp={completedAtTimestamp}
          completedLabel={TEXT.current}
          dayNameMap={dayNameMap}
          nextLabel={TEXT.next}
          nextReviewAtTimestamp={nextReviewAtTimestamp}
          nextReviewLabel={nextReviewLabel}
          height={132}
        />
      ) : (
        <span
          className="text-[length:var(--ui-font-size-11px)] text-[var(--ui-text-subtle)]"
          data-recent-next-review-unavailable
        >
          {nextReviewLabel}
        </span>
      )}
    </div>
  );
};
