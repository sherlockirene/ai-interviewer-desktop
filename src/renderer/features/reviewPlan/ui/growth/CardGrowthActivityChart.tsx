// 日历热力图只呈现真实练习日期与已存在的下次排期。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';

export interface CardGrowthActivityChartProps {
  /** 图表可访问说明。 */
  ariaLabel: string;
  /** 已完成练习的真实开始时间。 */
  attemptTimestamps: number[];
  /** 无练习日期时的说明。 */
  emptyLabel: string;
  /** 用于日期标签的当前界面语言。 */
  locale: string;
  /** 下次 FSRS 排期的图表系列与悬浮提示名称。 */
  nextLabel: string;
  /** 真实的 FSRS 到期时间；缺失时不显示排期标记。 */
  nextReviewAtTimestamp?: number;
  /** 排期的本地化日期文本。 */
  nextReviewValueLabel: string;
  /** 累计练习计数标签。 */
  practiceCountLabel: string;
  /** 日历热力图的图表系列与悬浮提示名称。 */
  practiceDayLabel: string;
  /** 根据展示窗口内练习日期数生成说明。 */
  formatPracticeDaysLabel: (count: number) => string;
  /** 全部已完成练习数。 */
  totalCount: number;
  /** 图表高度。 */
  height?: number;
  /** 累计练习次数。 */
  totalCountValueLabel: string;
}

interface PracticeDay {
  dateKey: string;
  count: number;
}

const ACTIVITY_WINDOW_DAYS = 112;
const DAY_MS = 24 * 60 * 60 * 1000;

const getDateKey = (date: Date): string =>
  [
    date.getFullYear(),
    `${date.getMonth() + 1}`.padStart(2, '0'),
    `${date.getDate()}`.padStart(2, '0'),
  ].join('-');

const getDateFromKey = (dateKey: string): Date => {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const getLocalDateKey = (timestamp: number): string =>
  getDateKey(new Date(timestamp));

const formatShortDate = (dateKey: string, locale: string): string =>
  new Intl.DateTimeFormat(locale, { month: 'numeric', day: 'numeric' }).format(
    getDateFromKey(dateKey)
  );

const getRecentDateRange = (
  practiceDays: PracticeDay[],
  nextReviewDateKey?: string,
  today = new Date()
): string[] => {
  const latestPracticeDate = practiceDays.at(-1)?.dateKey;
  let endDate = latestPracticeDate
    ? getDateFromKey(latestPracticeDate)
    : new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (nextReviewDateKey) {
    const nextReviewDate = getDateFromKey(nextReviewDateKey);
    const daysUntilReview =
      (Date.UTC(
        nextReviewDate.getFullYear(),
        nextReviewDate.getMonth(),
        nextReviewDate.getDate()
      ) -
        Date.UTC(
          endDate.getFullYear(),
          endDate.getMonth(),
          endDate.getDate()
        )) /
      DAY_MS;
    if (daysUntilReview >= 0 && daysUntilReview < 14) {
      endDate = nextReviewDate;
    }
  }

  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - ACTIVITY_WINDOW_DAYS + 1);
  return Array.from({ length: ACTIVITY_WINDOW_DAYS }, (_, index) => {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);
    return getDateKey(date);
  });
};

/** 将累计练习数、近 16 周练习频次与排期压缩在一张卡片中。 */
export const CardGrowthActivityChart: React.FC<
  CardGrowthActivityChartProps
> = ({
  ariaLabel,
  attemptTimestamps,
  emptyLabel,
  formatPracticeDaysLabel,
  height = 112,
  locale,
  nextLabel,
  nextReviewAtTimestamp,
  nextReviewValueLabel,
  practiceCountLabel,
  practiceDayLabel,
  totalCount,
  totalCountValueLabel,
}) => {
  const practiceDays = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const timestamp of attemptTimestamps) {
      const dateKey = getLocalDateKey(timestamp);
      counts.set(dateKey, (counts.get(dateKey) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([dateKey, count]) => ({ dateKey, count }))
      .sort((left, right) => left.dateKey.localeCompare(right.dateKey));
  }, [attemptTimestamps]);
  const nextReviewDateKey =
    nextReviewAtTimestamp === undefined
      ? undefined
      : getLocalDateKey(nextReviewAtTimestamp);
  const dateKeys = getRecentDateRange(practiceDays, nextReviewDateKey);
  const countsByDate = new Map(
    practiceDays.map(day => [day.dateKey, day.count])
  );
  const dailyCounts = dateKeys.map(dateKey => ({
    dateKey,
    count: countsByDate.get(dateKey) ?? 0,
  }));
  const visiblePracticeDays = dailyCounts.filter(day => day.count > 0).length;
  const nextReviewIsVisible =
    nextReviewDateKey !== undefined && dateKeys.includes(nextReviewDateKey);
  const weekdayNames = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(
      new Date(Date.UTC(2023, 0, 1 + index))
    )
  );
  const monthNames = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { month: 'short' }).format(
      new Date(Date.UTC(2023, index, 1))
    )
  );

  const option = React.useMemo<EChartsCoreOption>(() => {
    const range = [dateKeys[0] ?? '', dateKeys.at(-1) ?? ''];
    return {
      animationDuration: 180,
      aria: { enabled: true },
      calendar: {
        range,
        orient: 'horizontal',
        left: 24,
        right: 2,
        top: 8,
        bottom: 4,
        cellSize: 'auto',
        dayLabel: {
          show: true,
          firstDay: 1,
          nameMap: weekdayNames,
          color: 'var(--ui-text-subtle)',
          fontSize: 9,
          margin: 4,
        },
        monthLabel: {
          show: true,
          nameMap: monthNames,
          color: 'var(--ui-text-secondary)',
          fontSize: 10,
          margin: 3,
        },
        yearLabel: { show: false },
        splitLine: { show: false },
        itemStyle: {
          color: 'var(--ui-surface-card)',
          borderColor: 'var(--ui-surface-card)',
          borderWidth: 1.5,
        },
      },
      visualMap: {
        type: 'piecewise',
        show: false,
        seriesIndex: 0,
        dimension: 1,
        pieces: [
          { value: 0, color: 'var(--ui-surface-raised)' },
          { value: 1, color: 'var(--ui-chart-heat-mid)' },
          { value: 2, color: 'var(--ui-chart-heat-high)' },
          { gt: 2, color: 'var(--ui-status-info)' },
        ],
      },
      series: [
        {
          id: 'practice-activity-calendar',
          name: practiceDayLabel,
          type: 'heatmap',
          coordinateSystem: 'calendar',
          data: dailyCounts.map(({ dateKey, count }) => ({
            name: formatShortDate(dateKey, locale),
            value: [dateKey, count],
          })),
          itemStyle: {
            borderColor: 'var(--ui-surface-card)',
            borderWidth: 1.5,
            borderRadius: 3,
          },
          emphasis: { disabled: true },
        },
        {
          id: 'next-review-calendar-marker',
          name: nextLabel,
          type: 'scatter',
          coordinateSystem: 'calendar',
          symbol: 'diamond',
          symbolSize: 10,
          data: nextReviewIsVisible
            ? [
                {
                  name: nextReviewValueLabel,
                  value: [nextReviewDateKey, 1],
                  itemStyle: {
                    color: 'var(--ui-status-success)',
                    borderColor: 'var(--ui-surface-card)',
                    borderWidth: 2,
                  },
                },
              ]
            : [],
          emphasis: { disabled: true },
          z: 3,
        },
      ],
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: (rawParam: unknown) => {
          if (!rawParam || typeof rawParam !== 'object') return '';
          const param = rawParam as {
            seriesId?: string;
            value?: [string, number];
          };
          if (param.seriesId === 'next-review-calendar-marker') {
            return `${nextLabel} · ${nextReviewValueLabel}`;
          }
          const [dateKey, count] = param.value ?? [];
          if (!dateKey) return '';
          return `${formatShortDate(dateKey, locale)} · ${count ?? 0}`;
        },
      },
    };
  }, [
    dateKeys,
    dailyCounts,
    locale,
    monthNames,
    nextLabel,
    nextReviewIsVisible,
    nextReviewValueLabel,
    practiceDayLabel,
    weekdayNames,
  ]);

  const fallbackItems =
    visiblePracticeDays === 0
      ? [{ label: emptyLabel, value: formatPracticeDaysLabel(0) }]
      : dailyCounts.flatMap(({ dateKey, count }) =>
          count > 0
            ? [
                {
                  label: formatShortDate(dateKey, locale),
                  value: count,
                },
              ]
            : []
        );

  return (
    <div
      className="grid min-w-0 grid-cols-[minmax(5.5rem,0.72fr)_minmax(0,1.8fr)] items-center gap-x-3"
      data-growth-activity-chart
      data-practice-count={totalCount}
      data-next-review-at={nextReviewAtTimestamp}
      data-visible-practice-days={visiblePracticeDays}
      data-growth-activity-calendar
    >
      <div className="min-w-0" data-growth-activity-metric>
        <p className="text-xs text-[var(--ui-text-secondary)]">
          {practiceCountLabel}
        </p>
        <p className="mt-1 text-2xl font-semibold leading-none tabular-nums text-[var(--ui-text-primary)]">
          {totalCountValueLabel}
        </p>
        <p className="mt-2 text-[length:var(--ui-font-size-10px)] leading-4 text-[var(--ui-text-subtle)]">
          {formatPracticeDaysLabel(visiblePracticeDays)}
        </p>
      </div>
      <div className="min-w-0" data-growth-activity-chart-plot>
        <ChartFrame
          ariaLabel={ariaLabel}
          fallbackItems={fallbackItems}
          height={height}
          option={option}
        />
      </div>
    </div>
  );
};
