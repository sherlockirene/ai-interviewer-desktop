// 当前数值所在稳定档位的紧凑图表 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import type { ScoreBandItem } from './chartTypes';
import { getScoreColor } from './scoreSemantics';

/** ScoreBandChart 的通用展示参数。 */
export interface ScoreBandChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 当前有限数值。 */
  value: number;
  /** 按数值升序排列的档位。 */
  bands: ScoreBandItem[];
  /** 稳定占位高度。 */
  height?: number;
}

/** 展示当前值及其所在的有序区间。 */
export const ScoreBandChart: React.FC<ScoreBandChartProps> = ({
  ariaLabel,
  value,
  bands,
  height = 72,
}) => {
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true },
      grid: { top: 8, right: 8, bottom: 8, left: 8 },
      xAxis: { type: 'value', min: 0, max: 100, show: false },
      yAxis: { type: 'category', data: [''], show: false },
      series: bands.map(band => ({
        type: 'bar',
        stack: 'bands',
        data: [
          {
            value: band.max - band.min + (band.max < 100 ? 1 : 0),
            itemStyle: {
              color: getScoreColor((band.min + band.max) / 2),
              opacity: value >= band.min && value <= band.max ? 1 : 0.28,
            },
          },
        ],
        barWidth: 10,
      })),
      tooltip: { trigger: 'item', confine: true },
    }),
    [bands, value]
  );
  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      fallbackItems={[
        { label: '当前分数', value },
        ...bands.map(band => ({
          label: `${band.label}${band.min}–`,
          value: band.max,
        })),
      ]}
      height={height}
      option={option}
    />
  );
};
