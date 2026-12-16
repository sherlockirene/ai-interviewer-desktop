// 中文：实验用摘要容器复制正式队列的结构，不改正式组件和业务页面。
import './reviewQueueDurationSummary.css';
import type { EChartsCoreOption } from 'echarts/core';
import { createI18nTextProxy } from 'i18n/proxyText';
import { type ReactNode, useMemo } from 'react';
import type { ReviewQueueItemDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { REVIEW_PLAN_HIGHLIGHT_SURFACE } from 'renderer/features/reviewPlan/ui/reviewPlanVisualStyles';
import type {
  ChartFallbackItem,
  ChartValueItem,
} from 'renderer/shared/ui/primitives/charts/chartTypes';
import {
  ReviewQueueCompactDonut,
  REVIEW_QUEUE_DONUT_SIZE,
  createReviewQueueDonutSeries,
} from './ReviewQueueCompactDonut';
import {
  type DurationChartVariant,
  ReviewQueueDurationCharts,
} from './ReviewQueueDurationCharts';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queuePanel', {
  ahead: '可提前复习',
  cardCountUnit: '张',
  completed: '练习记录',
  durationTitle: '预计作答时间',
  later: '后续排期',
  now: '现在复习',
  statusAria: '今日复习队列构成',
  statusTitle: '队列构成',
});

interface ReviewQueueDurationSummaryProps {
  completedCount: number;
  nowItems: ReviewQueueItemDisplayModel[];
  aheadCount: number;
  laterCount: number;
  workloadLabel: string;
  durationVariant: DurationChartVariant;
  children: ReactNode;
}

/** 同正式摘要同列宽和操作区，仅替换预计时长图。 */
export const ReviewQueueDurationSummary = ({
  completedCount,
  nowItems,
  aheadCount,
  laterCount,
  workloadLabel,
  durationVariant,
  children,
}: ReviewQueueDurationSummaryProps) => {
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
      animationDuration: 180,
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
        formatter: '{b}: {c} 张',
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
      className={`mt-4 flex min-w-0 flex-wrap items-center justify-between gap-4 ${REVIEW_PLAN_HIGHLIGHT_SURFACE} p-3.5`}
      data-review-queue-summary
      data-review-queue-summary-experiment
    >
      <div className="grid min-w-0 gap-4" data-review-queue-summary-metrics>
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
            <div data-review-queue-status-chart>
              <ReviewQueueCompactDonut
                ariaLabel={`${TEXT.statusAria}，共 ${totalCount} 张`}
                centerValue={totalCount}
                centerUnit={TEXT.cardCountUnit}
                fallbackItems={statusFallbackItems}
                kind="status"
                option={statusOption}
              />
            </div>
            <ul
              aria-label={TEXT.statusAria}
              className="m-0 grid min-w-0 list-none p-0"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                columnGap: 12,
                rowGap: 8,
                width: '100%',
                maxWidth: '100%',
              }}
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
          <ReviewQueueDurationCharts
            items={nowItems}
            variant={durationVariant}
          />
        </section>
      </div>

      <div data-review-queue-summary-actions>{children}</div>
    </div>
  );
};
