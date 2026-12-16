// 岗位能力信号数量的紧凑堆叠分布图 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import type { ChartValueItem } from './chartTypes';

/** SignalDistributionChart 的通用展示参数。 */
export interface SignalDistributionChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 各信号类别的非负数量；零值不会生成无意义图段。 */
  items: ChartValueItem[];
  /** 稳定占位高度，默认使用紧凑单行布局。 */
  height?: number;
}

/** 将分类数量渲染为单行堆叠分布图。 */
export const SignalDistributionChart: React.FC<
  SignalDistributionChartProps
> = ({ ariaLabel, items, height = 54 }) => {
  const colors = [
    'var(--ui-status-info)',
    'var(--ui-text-secondary)',
    'var(--ui-status-error)',
    'var(--ui-text-subtle)',
  ];
  const displayItems = React.useMemo(
    () =>
      items.map((item, index) => ({
        ...item,
        color: item.color ?? colors[index % colors.length],
      })),
    [items]
  );
  const visibleItems = React.useMemo(
    () => displayItems.filter(item => item.value > 0),
    [displayItems]
  );
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true, decal: { show: false } },
      grid: { top: 8, right: 4, bottom: 8, left: 4 },
      xAxis: { type: 'value', show: false },
      yAxis: { type: 'category', data: [''], show: false },
      series: visibleItems.map(item => ({
        name: item.label,
        type: 'bar',
        stack: 'signals',
        data: [item.value],
        barWidth: 10,
        itemStyle: {
          color: item.color,
          borderRadius: 2,
        },
      })),
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
      },
    }),
    [visibleItems]
  );

  return (
    <div>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={visibleItems}
        height={height}
        option={option}
      />
      <div
        className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[length:var(--ui-font-size-9px)] text-[var(--ui-text-secondary)]"
        data-signal-distribution-legend
      >
        {displayItems.map(item => (
          <span
            className="inline-flex items-center gap-1"
            data-signal-distribution-item={item.id}
            key={item.id}
          >
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rounded-full"
              data-signal-color
              style={{ backgroundColor: item.color }}
            />
            <span>{item.label}</span>
            <strong className="font-medium tabular-nums text-[var(--ui-text-primary)]">
              {item.value}
            </strong>
          </span>
        ))}
      </div>
    </div>
  );
};
