// 中文：将本轮逐卡预计分钟数汇总为紧凑环图和有限长度图例。
import type { EChartsCoreOption } from 'echarts/core';
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { type CSSProperties, useMemo } from 'react';
import type { ChartFallbackItem } from 'renderer/shared/ui/primitives/charts/chartTypes';
import type { ReviewQueueItemDisplayModel } from '../../model/reviewPlanDisplayModels';
import {
  REVIEW_QUEUE_DONUT_SIZE,
  ReviewQueueCompactDonut,
  createReviewQueueDonutSeries,
} from './ReviewQueueCompactDonut';

const TEXT = createI18nTextProxy('reviewPlan', 'ui.queuePanel', {
  durationFlowAria:
    '预计作答时间分配图，共 {{count}} 张卡，预计 {{minutes}} 分钟',
  durationFlowCenterUnit: '分钟',
  durationFlowEmpty: '当前没有可复习卡片',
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

interface ReviewQueueDurationDonutProps {
  items: DurationItem[];
}

const CHART_COLORS = [
  'var(--chart-2)',
  'var(--chart-1)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const;

const MAX_DURATION_DONUT_SEGMENTS = 4;

const translate = (
  key: string,
  fallback: string,
  options: Record<string, unknown>
): string =>
  translateI18nText('reviewPlan', `ui.queuePanel.${key}`, fallback, options);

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

  const baseCount = Math.floor(items.length / MAX_DURATION_DONUT_SEGMENTS);
  const extraCount = items.length % MAX_DURATION_DONUT_SEGMENTS;
  let offset = 0;

  return Array.from({ length: MAX_DURATION_DONUT_SEGMENTS }, (_, index) => {
    const cardCount = baseCount + (index < extraCount ? 1 : 0);
    const groupItems = items.slice(offset, offset + cardCount);
    const startIndex = offset + 1;
    const endIndex = offset + cardCount;
    offset = endIndex;

    return {
      id: `group-${String(startIndex).padStart(2, '0')}-${String(endIndex).padStart(2, '0')}`,
      label: translate('durationFlowRangeLabel', TEXT.durationFlowRangeLabel, {
        start: String(startIndex).padStart(2, '0'),
        end: String(endIndex).padStart(2, '0'),
      }),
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

const readDatumId = (params: unknown): string | undefined => {
  const selected = Array.isArray(params) ? params[0] : params;
  if (!selected || typeof selected !== 'object' || !('data' in selected)) {
    return undefined;
  }
  const data = selected.data;
  if (!data || typeof data !== 'object' || !('id' in data)) return undefined;
  return String(data.id);
};

const formatSliceTooltip = (
  slice: DurationSlice,
  totalMinutes: number
): string => {
  const share =
    totalMinutes > 0 ? Math.round((slice.minutes / totalMinutes) * 100) : 0;
  const key = slice.item
    ? 'durationFlowItemTooltip'
    : 'durationFlowRangeTooltip';
  const fallback = slice.item
    ? TEXT.durationFlowItemTooltip
    : TEXT.durationFlowRangeTooltip;
  return translate(key, fallback, {
    title: escapeTooltipText(slice.item?.title ?? slice.label),
    start: String(slice.startIndex).padStart(2, '0'),
    end: String(slice.endIndex).padStart(2, '0'),
    count: slice.cardCount,
    minutes: slice.minutes,
    share,
  });
};

const formatSliceMinutes = (minutes: number): string =>
  translate('durationFlowRowMinutes', TEXT.durationFlowRowMinutes, { minutes });

/** 用同一组复习卡数据呈现预计时长构成，并限制长队列的图例数量。 */
export const ReviewQueueDurationDonut = ({
  items,
}: ReviewQueueDurationDonutProps) => {
  const totalMinutes = items.reduce(
    (total, item) => total + Math.max(0, item.estimatedMinutes),
    0
  );
  const slices = useMemo(() => buildDurationSlices(items), [items]);
  const ariaLabel = translate('durationFlowAria', TEXT.durationFlowAria, {
    count: items.length,
    minutes: totalMinutes,
  });
  const option = useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 220,
      aria: { enabled: true, decal: { show: false } },
      series: [
        createReviewQueueDonutSeries(
          slices.map(slice => ({
            id: slice.id,
            name: slice.label,
            value: slice.minutes,
            itemStyle: { color: slice.color },
          }))
        ),
      ],
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: (params: unknown) => {
          const id = readDatumId(params);
          const slice = slices.find(candidate => candidate.id === id);
          return slice ? formatSliceTooltip(slice, totalMinutes) : '';
        },
      },
    }),
    [slices, totalMinutes]
  );
  const fallbackItems: ChartFallbackItem[] = slices.map(slice => ({
    label: slice.label,
    value: formatSliceMinutes(slice.minutes),
  }));

  if (items.length === 0 || totalMinutes <= 0) {
    return (
      <p
        className="flex h-[6.75rem] items-center justify-center text-[length:var(--ui-font-size-10px)] text-[var(--ui-text-subtle)]"
        data-duration-chart-empty
      >
        {TEXT.durationFlowEmpty}
      </p>
    );
  }

  return (
    <div
      aria-label={ariaLabel}
      className="mt-1 min-w-0"
      data-duration-chart-variant="donut"
      data-review-queue-duration-chart
      style={{
        alignItems: 'center',
        columnGap: 16,
        display: 'grid',
        gridTemplateColumns: `${REVIEW_QUEUE_DONUT_SIZE}px minmax(0, 1fr)`,
        marginTop: 4,
        maxWidth: 'none',
        width: '100%',
      }}
    >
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
            '--review-queue-duration-columns': slices.length,
          } as CSSProperties
        }
      >
        {slices.map(slice => (
          <li
            className="grid min-w-0 content-center gap-1 text-[length:var(--ui-font-size-9px)]"
            data-duration-share-item={slice.id}
            key={slice.id}
            title={slice.item?.title}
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
                  {formatSliceMinutes(slice.minutes)}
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
    </div>
  );
};
