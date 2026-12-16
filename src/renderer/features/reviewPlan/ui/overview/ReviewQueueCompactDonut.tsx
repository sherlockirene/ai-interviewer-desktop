// 中文：统一今日安排两张摘要环图的尺寸、圆角和中心文字。
import type { EChartsCoreOption } from 'echarts/core';
import type { ReactNode } from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { ChartFallbackItem } from 'renderer/shared/ui/primitives/charts/chartTypes';

export const REVIEW_QUEUE_DONUT_SIZE = 84;

interface ReviewQueueCompactDonutProps {
  ariaLabel: string;
  centerValue: ReactNode;
  centerUnit: ReactNode;
  fallbackItems: ChartFallbackItem[];
  kind: 'duration' | 'status';
  option: EChartsCoreOption;
}

interface ReviewQueueDonutDatum {
  id: string;
  name: string;
  value: number;
  itemStyle?: { color: string };
}

/** 两张摘要环图共用的圆角扇区配置。 */
export const createReviewQueueDonutSeries = (
  data: ReviewQueueDonutDatum[]
) => ({
  type: 'pie' as const,
  center: ['50%', '50%'] as [string, string],
  clockwise: true,
  emphasis: { scale: false },
  hoverAnimation: false,
  itemStyle: {
    borderColor: 'var(--ui-surface-card)',
    borderWidth: 2,
    borderRadius: 5,
  },
  label: { show: false },
  labelLine: { show: false },
  radius: ['64%', '88%'] as [string, string],
  startAngle: 90,
  data,
});

/** 固定画布尺寸，并在图表中心显示总数和明确单位。 */
export const ReviewQueueCompactDonut = ({
  ariaLabel,
  centerValue,
  centerUnit,
  fallbackItems,
  kind,
  option,
}: ReviewQueueCompactDonutProps) => (
  <div
    className="relative shrink-0"
    data-review-queue-compact-donut={kind}
    style={{ width: REVIEW_QUEUE_DONUT_SIZE, height: REVIEW_QUEUE_DONUT_SIZE }}
  >
    <ChartFrame
      ariaLabel={ariaLabel}
      className="h-full w-full"
      fallbackItems={fallbackItems}
      height={REVIEW_QUEUE_DONUT_SIZE}
      option={option}
    />
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-tight"
    >
      <strong
        className="text-sm font-semibold tabular-nums text-[var(--ui-text-primary)]"
        data-review-queue-donut-value
      >
        {centerValue}
      </strong>
      <span
        className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]"
        data-review-queue-donut-unit
      >
        {centerUnit}
      </span>
    </span>
  </div>
);
