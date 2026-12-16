// 中文：实验摘要共用紧凑环图尺寸、圆角和中心数字样式。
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

interface CompactDonutDatum {
  id: string;
  name: string;
  value: number;
  itemStyle?: { color: string };
}

/** 统一两张摘要环图的扇区几何与材质。 */
export const createReviewQueueDonutSeries = (data: CompactDonutDatum[]) => ({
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

/** 统一显示为 72px 环图、中心数值和单位。 */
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
      <strong className="text-sm font-semibold tabular-nums text-[var(--ui-text-primary)]">
        {centerValue}
      </strong>
      <span className="text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-subtle)]">
        {centerUnit}
      </span>
    </span>
  </div>
);
