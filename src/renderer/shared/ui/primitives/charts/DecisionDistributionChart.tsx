// 使用类别条形图对比单题建议的数量分布。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import type { ChartValueItem } from './chartTypes';

/** 单题决策分类的数量分布图参数。 */
export interface DecisionDistributionChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 按固定决策顺序排列的标签、数量和语义色。 */
  items: ChartValueItem[];
  /** 固定图表高度。 */
  height?: number;
}

/** 用类别独立的横向条形比较决策计数，并保留零值类别。 */
export const DecisionDistributionChart: React.FC<
  DecisionDistributionChartProps
> = ({ ariaLabel, items, height = 216 }) => {
  const maxValue = Math.max(1, ...items.map(item => item.value));
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true, decal: { show: false } },
      grid: { top: 8, right: 28, bottom: 8, left: 80 },
      xAxis: {
        type: 'value',
        min: 0,
        max: maxValue,
        show: false,
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: items.map(item => item.label),
        axisLabel: {
          color: 'var(--ui-text-secondary)',
          fontSize: 10,
          width: 72,
          overflow: 'truncate',
        },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 18,
          barCategoryGap: '46%',
          showBackground: true,
          backgroundStyle: {
            color: 'var(--ui-surface-base)',
            borderRadius: 4,
          },
          itemStyle: {
            borderRadius: [0, 4, 4, 0],
          },
          label: {
            show: true,
            position: 'right',
            distance: 7,
            color: 'var(--ui-text-primary)',
            fontSize: 10,
            fontWeight: 600,
          },
          emphasis: { disabled: true },
          data: items.map(item => ({
            id: item.id,
            name: item.label,
            value: item.value,
            itemStyle: { color: item.color },
          })),
        },
      ],
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
      },
    }),
    [items, maxValue]
  );

  return (
    <div data-decision-distribution-chart>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={items}
        height={height}
        option={option}
      />
    </div>
  );
};
