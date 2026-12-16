// 题目或维度分数的紧凑横向条形图 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import type { ChartValueItem } from './chartTypes';
import { getScoreColor } from './scoreSemantics';

/** ScoreBarChart 的通用展示参数。 */
export interface ScoreBarChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 按期望展示顺序排列的标签与分数。 */
  items: ChartValueItem[];
  /** 稳定占位高度；未提供时按数据行数计算。 */
  height?: number;
  /** 空间紧凑且需要并列比较时使用纵向柱形图。 */
  orientation?: 'horizontal' | 'vertical';
  /** 点击分值条后返回稳定 ID。 */
  onSelect?: (id: string) => void;
}

/** 将通用分数列表渲染为横向条形图或紧凑纵向柱形图。 */
export const ScoreBarChart: React.FC<ScoreBarChartProps> = ({
  ariaLabel,
  items,
  height,
  orientation = 'horizontal',
  onSelect,
}) => {
  const isVertical = orientation === 'vertical';
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true, decal: { show: false } },
      grid: isVertical
        ? { top: 16, right: 4, bottom: 26, left: 22 }
        : { top: 4, right: 28, bottom: 4, left: 88, containLabel: false },
      xAxis: isVertical
        ? {
            type: 'category',
            data: items.map(item => item.label),
            axisLabel: {
              color: 'var(--ui-text-secondary)',
              fontSize: 9,
              interval: 0,
            },
            axisLine: { lineStyle: { color: 'var(--ui-border)' } },
            axisTick: { show: false },
          }
        : { type: 'value', min: 0, max: 100, show: false },
      yAxis: isVertical
        ? {
            type: 'value',
            min: 0,
            max: 100,
            interval: 50,
            axisLabel: {
              color: 'var(--ui-text-subtle)',
              fontSize: 8,
              formatter: (value: number) =>
                value === 0 || value === 50 || value === 100 ? `${value}` : '',
            },
            axisLine: { show: false },
            axisTick: { show: false },
            splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
          }
        : {
            type: 'category',
            inverse: true,
            data: items.map(item => item.label),
            axisLabel: {
              color: 'var(--ui-text-secondary)',
              fontSize: 10,
              width: 78,
              overflow: 'truncate',
            },
            axisLine: { show: false },
            axisTick: { show: false },
          },
      series: [
        {
          type: 'bar',
          data: items.map(item => ({
            id: item.id,
            value: item.value,
            itemStyle: {
              color: getScoreColor(item.toneValue ?? item.value),
            },
          })),
          ...(isVertical
            ? {
                barMaxWidth: 18,
                itemStyle: { borderRadius: [3, 3, 0, 0] },
              }
            : {
                barMaxWidth: 8,
                showBackground: true,
                backgroundStyle: {
                  color: 'var(--ui-surface-raised)',
                  borderRadius: 2,
                },
                itemStyle: { borderRadius: 2 },
              }),
          label: {
            show: true,
            position: isVertical ? 'top' : 'right',
            color: 'var(--ui-text-primary)',
            fontSize: 10,
          },
        },
      ],
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: 'var(--ui-surface-popover)',
        borderColor: 'var(--ui-border)',
        textStyle: { color: 'var(--ui-text-primary)' },
      },
    }),
    [isVertical, items]
  );

  return (
    <div data-score-bar-orientation={orientation}>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={items}
        height={height ?? Math.max(72, items.length * 24)}
        onDataSelect={onSelect}
        option={option}
      />
    </div>
  );
};
