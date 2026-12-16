// 使用半圆仪表盘紧凑展示单个 0–100 分值。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import { getScoreColor } from './scoreSemantics';

/** 单分数仪表盘参数。 */
export interface ScoreGaugeChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 分数含义的简短标签。 */
  label: string;
  /** 0–100 分值；缺失时展示明确占位。 */
  value?: number;
  /** 稳定占位高度。 */
  height?: number;
}

/** 以不溢出容器的半圆仪表盘展示单个分数。 */
export const ScoreGaugeChart: React.FC<ScoreGaugeChartProps> = ({
  ariaLabel,
  label,
  value,
  height = 128,
}) => {
  const hasValue = typeof value === 'number';
  const score = hasValue ? Math.max(0, Math.min(100, value)) : 0;
  const color = hasValue ? getScoreColor(score) : 'var(--ui-text-subtle)';
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 240,
      aria: { enabled: true },
      series: [
        {
          type: 'gauge',
          center: ['50%', '70%'],
          radius: '92%',
          startAngle: 200,
          endAngle: -20,
          min: 0,
          max: 100,
          splitNumber: 5,
          pointer: {
            show: false,
          },
          progress: {
            show: hasValue,
            width: 8,
            roundCap: true,
            itemStyle: { color },
          },
          axisLine: {
            lineStyle: {
              width: 8,
              color: [[1, 'var(--ui-surface-raised)']],
            },
          },
          axisTick: { show: false },
          splitLine: {
            distance: -11,
            length: 4,
            lineStyle: { color: 'var(--ui-border)', width: 1 },
          },
          axisLabel: {
            distance: -24,
            color: 'var(--ui-text-subtle)',
            fontSize: 8,
            formatter: (tick: number) =>
              tick === 0 || tick === 50 || tick === 100 ? `${tick}` : '',
          },
          anchor: {
            show: false,
          },
          title: {
            offsetCenter: [0, '34%'],
            color: 'var(--ui-text-secondary)',
            fontSize: 9,
          },
          detail: {
            offsetCenter: [0, '2%'],
            color,
            fontSize: 20,
            fontWeight: 600,
            formatter: hasValue ? '{value}' : '暂缺',
          },
          data: [{ id: 'score', name: label, value: score }],
        },
      ],
      tooltip: {
        trigger: 'item',
        backgroundColor: 'var(--ui-surface-popover)',
        borderColor: 'var(--ui-border)',
        textStyle: { color: 'var(--ui-text-primary)' },
        formatter: hasValue ? `${label}：${score} 分` : `${label}：暂缺`,
      },
    }),
    [color, hasValue, label, score]
  );

  return (
    <div data-score-gauge>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={[
          {
            label: hasValue ? label : `${label}（暂缺）`,
            value: score,
          },
        ]}
        height={height}
        option={option}
      />
    </div>
  );
};
