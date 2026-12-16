// 以环形构成和精确计数呈现 FSRS 记忆状态。
import type { EChartsCoreOption } from 'echarts/core';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { ReviewMemoryDistributionDisplayModel } from '../../model/reviewPlanDisplayModels';

/** FSRS 状态分布图参数。 */
export interface ReviewPlanMemoryDistributionChartProps {
  /** 由排期器提供的实际状态数量与固定语义色。 */
  items: ReviewMemoryDistributionDisplayModel['items'];
  /** 环心单位文案。 */
  totalLabel: string;
  /** 暂无 FSRS 状态时的说明。 */
  emptyLabel: string;
  /** 图表可访问说明。 */
  ariaLabel: string;
}

/** 使用环图表达比例，右侧保留各状态的实际数量与占比。 */
export const ReviewPlanMemoryDistributionChart = ({
  items,
  totalLabel,
  emptyLabel,
  ariaLabel,
}: ReviewPlanMemoryDistributionChartProps) => {
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const percentages = items.map(item =>
    total > 0 ? Math.round((item.count / total) * 100) : 0
  );
  const option: EChartsCoreOption = {
    animationDuration: 240,
    aria: { enabled: true, decal: { show: false } },
    tooltip: { trigger: 'item', confine: true },
    series: [
      {
        type: 'pie',
        radius: ['66%', '88%'],
        center: ['50%', '50%'],
        startAngle: 90,
        clockwise: true,
        avoidLabelOverlap: false,
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scale: false },
        itemStyle: {
          borderColor: 'var(--ui-surface-raised)',
          borderWidth: 2,
          borderRadius: 3,
        },
        data: items.map(item => ({
          name: item.label,
          value: item.count,
          itemStyle: { color: item.color },
        })),
      },
    ],
  };

  return (
    <div
      className="mt-3 flex min-h-32 items-center gap-3"
      data-review-plan-memory-distribution-chart
    >
      <div className="relative shrink-0" style={{ height: 112, width: 112 }}>
        {total > 0 ? (
          <ChartFrame
            ariaLabel={ariaLabel}
            className="h-full w-full"
            fallbackItems={items.map((item, index) => ({
              label: item.label,
              value: `${item.count} (${percentages[index]}%)`,
            }))}
            height="100%"
            option={option}
          />
        ) : (
          <div
            aria-label={emptyLabel}
            className="grid h-full w-full place-items-center rounded-full border-[10px] border-[var(--ui-control-track)] text-center text-[length:var(--ui-font-size-8px)] text-[var(--ui-text-subtle)]"
            role="img"
          >
            {emptyLabel}
          </div>
        )}
        {total > 0 ? (
          <div
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
            data-review-plan-memory-total
          >
            <strong className="text-base font-semibold tabular-nums text-[var(--ui-text-primary)]">
              {total}
            </strong>
            <span className="text-[length:var(--ui-font-size-8px)] text-[var(--ui-text-subtle)]">
              {totalLabel}
            </span>
          </div>
        ) : null}
      </div>

      <div className="grid min-w-0 flex-1 grid-cols-2 gap-x-3 gap-y-3">
        {items.map((item, index) => (
          <div
            className="min-w-0"
            data-review-plan-memory-state={item.id}
            key={item.id}
          >
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="truncate text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]">
                {item.label}
              </span>
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 pl-3.5">
              <strong className="text-sm font-semibold tabular-nums text-[var(--ui-text-primary)]">
                {item.count}
              </strong>
              <span className="text-[length:var(--ui-font-size-8px)] tabular-nums text-[var(--ui-text-subtle)]">
                {percentages[index]}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
