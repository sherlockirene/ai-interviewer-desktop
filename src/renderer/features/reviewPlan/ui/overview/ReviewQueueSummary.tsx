// 中文：今日队列摘要以状态环图、预计时长占比和独立复习入口组成。
import type { EChartsCoreOption } from 'echarts/core';
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { type ReactNode, useMemo } from 'react';
import type {
  ChartFallbackItem,
  ChartValueItem,
} from 'renderer/shared/ui/primitives/charts/chartTypes';
import type { ReviewQueueItemDisplayModel } from '../../model/reviewPlanDisplayModels';
import { REVIEW_PLAN_HIGHLIGHT_SURFACE } from '../reviewPlanVisualStyles';
import {
  REVIEW_QUEUE_DONUT_SIZE,
  ReviewQueueCompactDonut,
  createReviewQueueDonutSeries,
} from './ReviewQueueCompactDonut';
import { ReviewQueueDurationDonut } from './ReviewQueueDurationDonut';
import './reviewQueueSummary.css';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queuePanel', {
  ahead: '可提前复习',
  cardCountUnit: '张',
  completed: '练习记录',
  durationTitle: '预计作答时间',
  emptyReady: '当前没有可复习卡片',
  later: '后续排期',
  now: '现在复习',
  statusAria: '今日复习队列构成',
  statusTitle: '队列构成',
});

/** 队列摘要图表和唯一复习入口。 */
export interface ReviewQueueSummaryProps {
  completedCount: number;
  nowItems: ReviewQueueItemDisplayModel[];
  aheadCount: number;
  laterCount: number;
  workloadLabel: string;
  children: ReactNode;
}

/** 以真实队列状态和预计时长占比快速呈现今日复习重点。 */
export const ReviewQueueSummary = ({
  completedCount,
  nowItems,
  aheadCount,
  laterCount,
  workloadLabel,
  children,
}: ReviewQueueSummaryProps) => {
  const statusItems = useMemo<ChartValueItem[]>(
    () => [
      {
        id: 'completed',
        label: TEXT.completed,
        value: completedCount,
        color: 'var(--ui-status-success)',
      },
      {
        id: 'now',
        label: TEXT.now,
        value: nowItems.length,
        color: 'var(--chart-2)',
      },
      {
        id: 'ahead',
        label: TEXT.ahead,
        value: aheadCount,
        color: 'var(--chart-4)',
      },
      {
        id: 'later',
        label: TEXT.later,
        value: laterCount,
        color: 'var(--chart-3)',
      },
    ],
    [aheadCount, completedCount, laterCount, nowItems.length]
  );
  const totalCount = statusItems.reduce((total, item) => total + item.value, 0);
  const statusOption = useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 220,
      aria: { enabled: true, decal: { show: false } },
      series: [
        createReviewQueueDonutSeries(
          statusItems.map(item => ({
            id: item.id,
            name: item.label,
            value: item.value,
            itemStyle: { color: item.color ?? 'var(--chart-2)' },
          }))
        ),
      ],
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: `{b}: {c} ${TEXT.cardCountUnit}`,
      },
    }),
    [statusItems]
  );
  const statusFallbackItems: ChartFallbackItem[] = statusItems.map(item => ({
    label: item.label,
    value: item.value,
  }));

  return (
    <div
      className={`mt-4 min-w-0 ${REVIEW_PLAN_HIGHLIGHT_SURFACE} p-3.5`}
      data-review-queue-summary
      data-review-queue-summary-layout="production"
    >
      <div className="min-w-0" data-review-queue-summary-metrics>
        <section className="min-w-0" data-review-queue-status>
          <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
            {TEXT.statusTitle}
          </h4>
          <div
            className="mt-1 grid items-center gap-3"
            style={{
              gridTemplateColumns: `${REVIEW_QUEUE_DONUT_SIZE}px minmax(0, 1fr)`,
            }}
          >
            <div
              aria-label={translateI18nText(
                'reviewPlan',
                'ui.queuePanel.statusAriaCount',
                '{{label}}, {{count}} cards total',
                { label: TEXT.statusAria, count: totalCount }
              )}
              data-review-queue-status-chart
            >
              <ReviewQueueCompactDonut
                ariaLabel={TEXT.statusAria}
                centerValue={totalCount}
                centerUnit={TEXT.cardCountUnit}
                fallbackItems={statusFallbackItems}
                kind="status"
                option={statusOption}
              />
            </div>
            <ul
              aria-label={TEXT.statusAria}
              className="m-0 grid min-w-0 list-none grid-cols-2 gap-x-3 gap-y-2 p-0"
            >
              {statusItems.map(item => (
                <li
                  className="flex min-w-0 items-center gap-1 text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-secondary)]"
                  data-review-queue-status-item={item.id}
                  key={item.id}
                >
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.label}</span>
                  <strong className="ml-auto font-medium tabular-nums text-[var(--ui-text-primary)]">
                    {item.value}
                  </strong>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="min-w-0" data-review-queue-duration>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h4 className="text-[length:var(--ui-font-size-10px)] font-medium text-[var(--ui-text-secondary)]">
              {TEXT.durationTitle}
            </h4>
            <p
              className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]"
              data-formal-queue-workload
            >
              {workloadLabel}
            </p>
          </div>
          <ReviewQueueDurationDonut items={nowItems} />
        </section>
      </div>

      <div data-review-queue-summary-actions>{children}</div>
    </div>
  );
};
