// 使用明确范围的环形仪表表达复习间隔天数。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';

/** 有明确起点、终点的天数间隔环。 */
export interface IntervalGaugeChartProps {
  ariaLabel: string;
  value: number;
  maxValue: number;
  unitLabel?: string;
  height?: number;
}

/** 在中心显示精确天数，环弧始终按显式 0—maxValue 刻度计算。 */
export const IntervalGaugeChart: React.FC<IntervalGaugeChartProps> = ({
  ariaLabel,
  height = 126,
  maxValue,
  unitLabel = '天',
  value,
}) => {
  const safeMax = Math.max(1, maxValue);
  const safeValue = Math.max(0, Math.min(value, safeMax));
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 180,
      aria: { enabled: true },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: '40%',
          style: {
            fill: 'var(--ui-text-primary)',
            font: '650 23px sans-serif',
            text: `${safeValue}`,
            textAlign: 'center',
          },
        },
        {
          type: 'text',
          left: 'center',
          top: '56%',
          style: {
            fill: 'var(--ui-text-secondary)',
            font: '500 10px sans-serif',
            text: unitLabel,
            textAlign: 'center',
          },
        },
      ],
      series: [
        {
          type: 'pie',
          center: ['50%', '50%'],
          radius: ['61%', '76%'],
          startAngle: 90,
          clockwise: true,
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          silent: true,
          emphasis: { scale: false, disabled: true },
          data: [
            {
              id: 'interval',
              name: unitLabel,
              value: safeValue,
              itemStyle: { color: 'var(--ui-action)', borderRadius: 5 },
            },
            {
              id: 'remaining',
              name: 'remaining',
              value: Math.max(0, safeMax - safeValue),
              itemStyle: { color: 'var(--ui-border)' },
              tooltip: { show: false },
            },
          ],
        },
      ],
      tooltip: { show: false },
    }),
    [safeMax, safeValue, unitLabel]
  );

  return (
    <div className="w-full" data-interval-gauge-chart>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={[
          { label: unitLabel, value: safeValue },
          { label: `0–${safeMax} ${unitLabel}`, value: safeMax },
        ]}
        height={height}
        option={option}
      />
    </div>
  );
};
