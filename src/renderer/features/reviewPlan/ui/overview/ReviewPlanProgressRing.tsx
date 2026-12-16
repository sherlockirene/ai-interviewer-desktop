// 用环形仪表盘紧凑呈现阶段与晋级条件的真实进度。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';

export type ReviewPlanProgressTone = 'active' | 'completed' | 'pending';

export interface ReviewPlanProgressRingProps {
  ariaLabel: string;
  value: number;
  tone: ReviewPlanProgressTone;
  size: number;
  dataAttribute:
    | 'data-review-plan-stage-progress-chart'
    | 'data-review-plan-criterion-gauge';
}

const TONE_COLOR: Record<ReviewPlanProgressTone, string> = {
  active: 'var(--ui-action)',
  completed: 'var(--ui-status-success)',
  pending: 'var(--ui-text-subtle)',
};

/** 单一量表使用完整圆环，不额外绘制刻度，避免小尺寸下的装饰噪声。 */
export const ReviewPlanProgressRing: React.FC<ReviewPlanProgressRingProps> = ({
  ariaLabel,
  dataAttribute,
  size,
  tone,
  value,
}) => {
  const color = TONE_COLOR[tone];
  const lineWidth = size >= 80 ? 7 : 5;
  const marker = { [dataAttribute]: 'true' };
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 180,
      aria: { enabled: true },
      series: [
        {
          type: 'gauge',
          center: ['50%', '50%'],
          radius: '88%',
          startAngle: 90,
          endAngle: -270,
          min: 0,
          max: 100,
          pointer: { show: false },
          progress: {
            show: value > 0,
            width: lineWidth,
            roundCap: true,
            itemStyle: { color },
          },
          axisLine: {
            lineStyle: {
              width: lineWidth,
              color: [[1, 'var(--ui-border)']],
            },
          },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: { show: false },
          anchor: { show: false },
          title: { show: false },
          detail: {
            show: true,
            offsetCenter: [0, '0%'],
            color: tone === 'pending' ? 'var(--ui-text-subtle)' : color,
            fontSize: size >= 80 ? 15 : 12,
            fontWeight: 600,
            formatter: '{value}%',
          },
          data: [{ value }],
          emphasis: { disabled: true },
        },
      ],
      tooltip: { show: false },
    }),
    [color, lineWidth, size, tone, value]
  );

  return (
    <div className="shrink-0" {...marker} style={{ height: size, width: size }}>
      <ChartFrame
        ariaLabel={ariaLabel}
        className="w-full"
        fallbackItems={[{ label: ariaLabel, value: `${value}%` }]}
        height={size}
        option={option}
      />
    </div>
  );
};
