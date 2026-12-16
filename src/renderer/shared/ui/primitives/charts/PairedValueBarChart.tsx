// 以共用 ECharts 容器呈现两个同单位数值的前后对照。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';

/** 两个同单位值的简洁柱状对比图。 */
export interface PairedValueBarChartProps {
  ariaLabel: string;
  beforeLabel: string;
  beforeValue: number;
  beforeValueLabel: string;
  afterLabel: string;
  afterValue: number;
  afterValueLabel: string;
  maxValue: number;
  afterColor?: string;
  height?: number;
}

/** 以前后两根竖柱对照同一指标，精确值直接标在柱顶。 */
export const PairedValueBarChart: React.FC<PairedValueBarChartProps> = ({
  afterColor = 'var(--ui-action)',
  afterLabel,
  afterValue,
  afterValueLabel,
  ariaLabel,
  beforeLabel,
  beforeValue,
  beforeValueLabel,
  height = 104,
  maxValue,
}) => {
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 180,
      aria: { enabled: true },
      grid: { top: 22, right: 5, bottom: 22, left: 5, containLabel: false },
      xAxis: {
        type: 'category',
        data: [beforeLabel, afterLabel],
        axisLine: { show: true, lineStyle: { color: 'var(--ui-border)' } },
        axisTick: { show: false },
        axisLabel: {
          color: 'var(--ui-text-subtle)',
          fontSize: 9,
          margin: 7,
        },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: Math.max(maxValue, 1),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { show: false },
        splitNumber: 2,
        splitLine: {
          show: true,
          lineStyle: { color: 'var(--ui-border)', opacity: 0.55 },
        },
      },
      series: [
        {
          type: 'bar',
          barWidth: 28,
          barCategoryGap: '44%',
          itemStyle: { borderRadius: [5, 5, 1, 1] },
          label: {
            show: true,
            position: 'top',
            distance: 4,
            color: 'var(--ui-text-primary)',
            fontSize: 10,
            fontWeight: 600,
            formatter: (params: { data: { display: string } }) =>
              params.data.display,
          },
          emphasis: { disabled: true },
          data: [
            {
              value: beforeValue,
              display: beforeValueLabel,
              itemStyle: { color: 'var(--ui-text-subtle)', opacity: 0.78 },
            },
            {
              value: afterValue,
              display: afterValueLabel,
              itemStyle: { color: afterColor },
            },
          ],
        },
      ],
      tooltip: { show: false },
    }),
    [
      afterColor,
      afterLabel,
      afterValue,
      afterValueLabel,
      beforeLabel,
      beforeValue,
      beforeValueLabel,
      maxValue,
    ]
  );

  return (
    <div data-paired-value-bar-chart>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={[
          { label: beforeLabel, value: beforeValue },
          { label: afterLabel, value: afterValue },
        ]}
        height={height}
        option={option}
      />
    </div>
  );
};
