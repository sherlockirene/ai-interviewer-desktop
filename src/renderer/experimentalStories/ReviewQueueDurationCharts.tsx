// 中文：多方案实验仅替换预计作答时长图，所有数值来自同一组队列卡片。
import { LineChart, PieChart, TreemapChart } from 'echarts/charts';
import type { EChartsCoreOption } from 'echarts/core';
import { use } from 'echarts/core';
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { type CSSProperties, useMemo } from 'react';
import type { ReviewQueueItemDisplayModel } from 'renderer/features/reviewPlan/model/reviewPlanDisplayModels';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { ChartFallbackItem } from 'renderer/shared/ui/primitives/charts/chartTypes';
import {
  REVIEW_QUEUE_DONUT_SIZE,
  ReviewQueueCompactDonut,
  createReviewQueueDonutSeries,
} from './ReviewQueueCompactDonut';

use([LineChart, PieChart, TreemapChart]);

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queuePanel', {
  durationFlowAria:
    '预计作答时间分配图，共 {{count}} 张卡，预计 {{minutes}} 分钟',
  durationFlowCumulativeTooltip: '累计预计作答：{{minutes}} 分钟',
  durationFlowCenterUnit: '分钟',
  durationFlowEmpty: '当前没有可复习卡片',
  durationFlowItem: '{{index}} · {{minutes}} 分',
  durationFlowItemTooltip:
    '{{title}}<br/>预计作答：{{minutes}} 分钟；占本轮 {{share}}%',
  durationFlowRangeLabel: '{{start}}-{{end}} 张',
  durationFlowRangeTooltip:
    '第 {{start}}-{{end}} 张卡，共 {{count}} 张<br/>预计作答：{{minutes}} 分钟；占本轮 {{share}}%',
  durationFlowRowMinutes: '{{minutes}} 分',
});

type DurationItem = Pick<
  ReviewQueueItemDisplayModel,
  'id' | 'title' | 'estimatedMinutes'
>;

export type DurationChartVariant = 'treemap' | 'donut' | 'cumulative';

const CHART_COLORS = [
  'var(--chart-2)',
  'var(--chart-1)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const;

const MAX_DURATION_DONUT_SEGMENTS = 4;

interface DurationSlice {
  id: string;
  label: string;
  minutes: number;
  cardCount: number;
  startIndex: number;
  endIndex: number;
  color: string;
  item?: DurationItem;
}

interface ReviewQueueDurationChartsProps {
  items: DurationItem[];
  variant: DurationChartVariant;
}

const escapeTooltipText = (value: string): string =>
  value.replace(/[&<>"']/g, character => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character] ?? character;
  });

const formatItemLabel = (index: number, minutes: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.queuePanel.durationFlowItem',
    TEXT.durationFlowItem,
    { index: String(index + 1).padStart(2, '0'), minutes }
  );

const formatCumulativeTooltip = (minutes: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.queuePanel.durationFlowCumulativeTooltip',
    TEXT.durationFlowCumulativeTooltip,
    { minutes }
  );

const formatDurationRangeLabel = (startIndex: number, endIndex: number) =>
  translateI18nText(
    'reviewPlan',
    'ui.queuePanel.durationFlowRangeLabel',
    TEXT.durationFlowRangeLabel,
    {
      start: String(startIndex).padStart(2, '0'),
      end: String(endIndex).padStart(2, '0'),
    }
  );

const buildDurationSlices = (items: DurationItem[]): DurationSlice[] => {
  if (items.length <= MAX_DURATION_DONUT_SEGMENTS) {
    return items.map((item, index) => ({
      id: item.id,
      label: item.title,
      minutes: Math.max(0, item.estimatedMinutes),
      cardCount: 1,
      startIndex: index + 1,
      endIndex: index + 1,
      color: CHART_COLORS[index % CHART_COLORS.length],
      item,
    }));
  }

  const groupCount = MAX_DURATION_DONUT_SEGMENTS;
  const baseCount = Math.floor(items.length / groupCount);
  const extraCount = items.length % groupCount;
  let offset = 0;

  return Array.from({ length: groupCount }, (_, index) => {
    const cardCount = baseCount + (index < extraCount ? 1 : 0);
    const groupItems = items.slice(offset, offset + cardCount);
    const startIndex = offset + 1;
    const endIndex = offset + cardCount;
    offset = endIndex;

    return {
      id: `group-${String(startIndex).padStart(2, '0')}-${String(endIndex).padStart(2, '0')}`,
      label: formatDurationRangeLabel(startIndex, endIndex),
      minutes: groupItems.reduce(
        (total, item) => total + Math.max(0, item.estimatedMinutes),
        0
      ),
      cardCount,
      startIndex,
      endIndex,
      color: CHART_COLORS[index % CHART_COLORS.length],
    };
  });
};

const buildDurationSliceTooltip = (
  slice: DurationSlice,
  totalMinutes: number
): string => {
  if (slice.item) {
    return buildTooltip(slice.item, slice.minutes, totalMinutes);
  }

  return translateI18nText(
    'reviewPlan',
    'ui.queuePanel.durationFlowRangeTooltip',
    TEXT.durationFlowRangeTooltip,
    {
      start: String(slice.startIndex).padStart(2, '0'),
      end: String(slice.endIndex).padStart(2, '0'),
      count: slice.cardCount,
      minutes: slice.minutes,
      share:
        totalMinutes > 0 ? Math.round((slice.minutes / totalMinutes) * 100) : 0,
    }
  );
};

const formatDurationSliceMinutes = (minutes: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.queuePanel.durationFlowRowMinutes',
    TEXT.durationFlowRowMinutes,
    { minutes }
  );

const buildAriaLabel = (items: DurationItem[], totalMinutes: number): string =>
  translateI18nText(
    'reviewPlan',
    'ui.queuePanel.durationFlowAria',
    TEXT.durationFlowAria,
    { count: items.length, minutes: totalMinutes }
  );

const buildTooltip = (
  item: DurationItem,
  minutes: number,
  totalMinutes: number
): string =>
  translateI18nText(
    'reviewPlan',
    'ui.queuePanel.durationFlowItemTooltip',
    TEXT.durationFlowItemTooltip,
    {
      title: escapeTooltipText(item.title),
      minutes,
      share: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0,
    }
  );

const useDurationOption = (
  items: DurationItem[],
  variant: DurationChartVariant
): EChartsCoreOption => {
  const normalizedItems = items.map(item => ({
    ...item,
    minutes: Math.max(0, item.estimatedMinutes),
  }));
  const totalMinutes = normalizedItems.reduce(
    (total, item) => total + item.minutes,
    0
  );
  const durationSlices = buildDurationSlices(normalizedItems);

  return useMemo(() => {
    const tooltip = {
      trigger: variant === 'cumulative' ? 'axis' : 'item',
      confine: true,
      formatter: (params: unknown) => {
        const selected = Array.isArray(params) ? params[0] : params;
        if (
          !selected ||
          typeof selected !== 'object' ||
          !('data' in selected)
        ) {
          return '';
        }
        const data = selected.data;
        if (!data || typeof data !== 'object' || !('id' in data)) return '';
        const item = normalizedItems.find(
          candidate => candidate.id === data.id
        );
        if (!item) return '';
        const cumulativeMinutes =
          variant === 'cumulative' && 'cumulativeMinutes' in data
            ? Number(data.cumulativeMinutes)
            : undefined;
        const detail = buildTooltip(item, item.minutes, totalMinutes);
        return cumulativeMinutes === undefined
          ? detail
          : `${detail}<br/>${formatCumulativeTooltip(cumulativeMinutes)}`;
      },
    };
    const tooltipItems = new Map(normalizedItems.map(item => [item.id, item]));

    if (variant === 'treemap') {
      return {
        animationDuration: 220,
        aria: { enabled: true, decal: { show: false } },
        series: [
          {
            type: 'treemap',
            left: 2,
            right: 2,
            top: 4,
            bottom: 4,
            squareRatio: 8,
            layoutAlgorithm: 'dice',
            sort: null,
            roam: false,
            nodeClick: false,
            breadcrumb: { show: false },
            visibleMin: 1,
            itemStyle: {
              color: 'var(--ui-surface-card)',
              borderColor: 'var(--ui-surface-card)',
              borderWidth: 0,
              gapWidth: 0,
            },
            levels: [
              {
                itemStyle: {
                  borderColor: 'var(--ui-surface-card)',
                  borderWidth: 0,
                  gapWidth: 0,
                },
              },
              {
                itemStyle: {
                  borderColor: 'var(--ui-surface-card)',
                  borderWidth: 2,
                  gapWidth: 4,
                  borderRadius: 7,
                },
              },
            ],
            label: {
              show: true,
              position: 'inside',
              formatter: (params: {
                data?: { index?: number; minutes?: number };
              }) =>
                params.data
                  ? formatItemLabel(
                      params.data.index ?? 0,
                      params.data.minutes ?? 0
                    )
                  : '',
              color: 'var(--ui-text-primary)',
              fontSize: 10,
              fontWeight: 600,
              lineHeight: 15,
            },
            data: normalizedItems.map((item, index) => ({
              id: item.id,
              name: String(index + 1).padStart(2, '0'),
              index,
              minutes: item.minutes,
              value: item.minutes,
              itemStyle: {
                color: 'var(--chart-2)',
                borderRadius: 7,
              },
            })),
          },
        ],
        tooltip: {
          ...tooltip,
          formatter: (params: unknown) => {
            const selected = Array.isArray(params) ? params[0] : params;
            if (
              !selected ||
              typeof selected !== 'object' ||
              !('data' in selected)
            ) {
              return '';
            }
            const data = selected.data;
            if (!data || typeof data !== 'object' || !('id' in data)) return '';
            const item = tooltipItems.get(String(data.id));
            return item ? buildTooltip(item, item.minutes, totalMinutes) : '';
          },
        },
      };
    }

    if (variant === 'donut') {
      return {
        animationDuration: 220,
        aria: { enabled: true, decal: { show: false } },
        series: [
          createReviewQueueDonutSeries(
            durationSlices.map(slice => ({
              id: slice.id,
              name: slice.label,
              value: slice.minutes,
              itemStyle: { color: slice.color },
            }))
          ),
        ],
        tooltip: {
          ...tooltip,
          formatter: (params: unknown) => {
            const selected = Array.isArray(params) ? params[0] : params;
            if (
              !selected ||
              typeof selected !== 'object' ||
              !('data' in selected)
            ) {
              return '';
            }
            const data = selected.data;
            if (!data || typeof data !== 'object' || !('id' in data)) return '';
            const slice = durationSlices.find(
              candidate => candidate.id === String(data.id)
            );
            return slice ? buildDurationSliceTooltip(slice, totalMinutes) : '';
          },
        },
      };
    }

    let elapsed = 0;
    const points = normalizedItems.map((item, index) => {
      elapsed += item.minutes;
      return {
        id: item.id,
        name: String(index + 1).padStart(2, '0'),
        value: elapsed,
        cumulativeMinutes: elapsed,
        itemIndex: index,
      };
    });

    return {
      animationDuration: 220,
      aria: { enabled: true, decal: { show: false } },
      grid: { left: 38, right: 10, top: 10, bottom: 19 },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: points.map(point => point.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: 'var(--ui-text-subtle)',
          fontSize: 9,
          margin: 5,
        },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: Math.max(totalMinutes, 1),
        splitNumber: 2,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: 'var(--ui-text-subtle)',
          fontSize: 9,
          formatter: (value: number) => `${value}′`,
        },
        splitLine: {
          show: true,
          lineStyle: { color: 'var(--ui-chart-grid)', opacity: 0.45 },
        },
      },
      series: [
        {
          type: 'line',
          step: 'end',
          data: points,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { color: 'var(--chart-2)', width: 2.5 },
          itemStyle: { color: 'var(--chart-2)', borderWidth: 2 },
          areaStyle: { color: 'var(--chart-2)', opacity: 0.22 },
          emphasis: { focus: 'series', scale: 1.25 },
        },
      ],
      tooltip: {
        ...tooltip,
        formatter: (params: unknown) => {
          const selected = Array.isArray(params) ? params[0] : params;
          if (
            !selected ||
            typeof selected !== 'object' ||
            !('data' in selected)
          ) {
            return '';
          }
          const data = selected.data;
          if (!data || typeof data !== 'object' || !('id' in data)) return '';
          const item = tooltipItems.get(String(data.id));
          if (!item || !('cumulativeMinutes' in data)) return '';
          return `${buildTooltip(item, item.minutes, totalMinutes)}<br/>${formatCumulativeTooltip(Number(data.cumulativeMinutes))}`;
        },
      },
    };
  }, [durationSlices, normalizedItems, totalMinutes, variant]);
};

/** 三种不同语义：面积占比、环形构成、按题目顺序的累计用时。 */
export const ReviewQueueDurationCharts = ({
  items,
  variant,
}: ReviewQueueDurationChartsProps) => {
  const normalizedItems = items.map(item => ({
    ...item,
    estimatedMinutes: Math.max(0, item.estimatedMinutes),
  }));
  const totalMinutes = normalizedItems.reduce(
    (total, item) => total + item.estimatedMinutes,
    0
  );
  const ariaLabel = buildAriaLabel(normalizedItems, totalMinutes);
  const option = useDurationOption(normalizedItems, variant);
  const durationSlices = buildDurationSlices(normalizedItems);
  const legendColumnCount = Math.max(1, durationSlices.length);
  const fallbackItems: ChartFallbackItem[] =
    variant === 'donut'
      ? durationSlices.map(slice => ({
          label: slice.label,
          value: `${slice.minutes} 分钟`,
        }))
      : normalizedItems.map(item => ({
          label: item.title,
          value: `${item.estimatedMinutes} 分钟`,
        }));

  if (normalizedItems.length === 0 || totalMinutes <= 0) {
    return (
      <p
        className="flex h-[6.75rem] items-center justify-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
        data-duration-chart-empty
      >
        {TEXT.durationFlowEmpty}
      </p>
    );
  }

  const isDonut = variant === 'donut';

  return (
    <div
      aria-label={ariaLabel}
      className="mt-1 min-w-0"
      style={
        isDonut
          ? {
              display: 'grid',
              gridTemplateColumns: `${REVIEW_QUEUE_DONUT_SIZE}px minmax(0, 1fr)`,
              columnGap: 16,
              alignItems: 'center',
              width: '100%',
              maxWidth: 'none',
              marginTop: 4,
            }
          : undefined
      }
      data-duration-chart-variant={variant}
      data-review-queue-duration-chart
    >
      {isDonut ? (
        <>
          <ReviewQueueCompactDonut
            ariaLabel={ariaLabel}
            centerValue={totalMinutes}
            centerUnit={TEXT.durationFlowCenterUnit}
            fallbackItems={fallbackItems}
            kind="duration"
            option={option}
          />
          <ul
            className="m-0 grid min-w-0 list-none p-0 text-[length:var(--ui-font-size-10px)]"
            data-duration-share-legend
            style={
              {
                '--review-queue-duration-columns': legendColumnCount,
              } as CSSProperties
            }
          >
            {durationSlices.map(slice => (
              <li
                className="grid min-w-0 content-center gap-1 text-[length:var(--ui-font-size-9px)]"
                data-duration-share-item={slice.id}
                title={slice.item?.title}
                key={slice.id}
              >
                <span data-duration-share-content>
                  <span data-duration-share-label>
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span
                      className="truncate text-[var(--ui-text-secondary)]"
                      data-duration-share-label-text
                    >
                      {slice.label}
                    </span>
                  </span>
                  <span data-duration-share-values>
                    <strong
                      className="font-medium tabular-nums text-[var(--ui-text-primary)]"
                      data-duration-share-minutes
                    >
                      {formatDurationSliceMinutes(slice.minutes)}
                    </strong>
                    <span
                      className="tabular-nums text-[var(--ui-text-subtle)]"
                      data-duration-share-percent
                    >
                      {Math.round((slice.minutes / totalMinutes) * 100)}%
                    </span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <ChartFrame
          ariaLabel={ariaLabel}
          className="h-[6.75rem] w-full"
          fallbackItems={fallbackItems}
          height={108}
          option={option}
        />
      )}
    </div>
  );
};
