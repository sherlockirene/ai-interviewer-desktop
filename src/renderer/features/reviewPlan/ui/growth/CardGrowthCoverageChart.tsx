// 用 ECharts 环图呈现已有 AI 复盘覆盖数，不扩展评分或复盘数据。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';

export interface CardGrowthCoverageChartProps {
  /** 图表可访问说明。 */
  ariaLabel: string;
  /** 已成功生成有效 AI 复盘的练习数。 */
  coveredCount: number;
  /** 已复盘图例。 */
  coveredLabel: string;
  /** 无练习记录时的中心提示。 */
  emptyLabel: string;
  /** 待复盘图例。 */
  pendingLabel: string;
  /** 有效练习总数。 */
  totalCount: number;
  /** 图表高度。 */
  height?: number;
}

/** 放大并居中环图，底部图例补充已覆盖与待覆盖的真实数量。 */
export const CardGrowthCoverageChart: React.FC<
  CardGrowthCoverageChartProps
> = ({
  ariaLabel,
  coveredCount,
  coveredLabel,
  emptyLabel,
  height = 144,
  pendingLabel,
  totalCount,
}) => {
  const safeTotal = Math.max(0, totalCount);
  const safeCovered = Math.min(safeTotal, Math.max(0, coveredCount));
  const pendingCount = Math.max(0, safeTotal - safeCovered);
  const percent =
    safeTotal === 0 ? undefined : Math.round((safeCovered / safeTotal) * 100);
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 180,
      aria: { enabled: true },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: 'center',
          style: {
            fill: 'var(--ui-text-primary)',
            font: '700 20px sans-serif',
            text: percent === undefined ? emptyLabel : `${percent}%`,
            textAlign: 'center',
            textVerticalAlign: 'middle',
          },
        },
      ],
      series: [
        {
          id: 'ai-review-coverage',
          type: 'pie',
          radius: ['70%', '84%'],
          center: ['50%', '50%'],
          startAngle: 90,
          clockwise: true,
          itemStyle: { borderRadius: 8 },
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: false },
          data:
            safeTotal === 0
              ? []
              : [
                  {
                    name: coveredLabel,
                    value: safeCovered,
                    itemStyle: { color: 'var(--ui-status-info)' },
                  },
                  {
                    name: pendingLabel,
                    value: pendingCount,
                    itemStyle: { color: 'var(--ui-border)' },
                  },
                ],
        },
      ],
      tooltip: {
        trigger: 'item',
        formatter: (params: { name?: string; value?: number }) =>
          `${params.name ?? ''} · ${params.value ?? 0}`,
      },
    }),
    [
      coveredLabel,
      emptyLabel,
      pendingCount,
      pendingLabel,
      safeCovered,
      safeTotal,
      percent,
    ]
  );

  const fallbackItems =
    safeTotal === 0
      ? [{ label: emptyLabel, value: '0 / 0' }]
      : [
          { label: coveredLabel, value: `${safeCovered}` },
          { label: pendingLabel, value: `${pendingCount}` },
        ];

  return (
    <div
      className="min-w-0"
      data-growth-ai-coverage-chart
      data-covered-count={safeCovered}
      data-attempt-count={safeTotal}
    >
      <div
        className="flex min-w-0 flex-col items-center"
        data-growth-coverage-layout
      >
        <div className="w-36 shrink-0" data-growth-coverage-chart-plot>
          <ChartFrame
            ariaLabel={ariaLabel}
            fallbackItems={fallbackItems}
            height={height}
            option={option}
          />
        </div>
        <div
          className="mt-1 flex w-full min-w-0 items-center justify-center gap-3 text-xs"
          data-growth-coverage-legend
        >
          <span className="inline-flex min-w-0 items-center gap-1 text-[var(--ui-text-secondary)]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--ui-status-info)]" />
            <span className="truncate">{coveredLabel}</span>
            <strong className="font-semibold tabular-nums text-[var(--ui-text-primary)]">
              {safeCovered}
            </strong>
          </span>
          <span className="inline-flex min-w-0 items-center gap-1 text-[var(--ui-text-secondary)]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--ui-border)]" />
            <span className="truncate">{pendingLabel}</span>
            <strong className="font-semibold tabular-nums text-[var(--ui-text-primary)]">
              {pendingCount}
            </strong>
          </span>
        </div>
      </div>
    </div>
  );
};
