// 用无权重的 ECharts 关系图表达记忆阶段迁移。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';

export interface MemoryTransitionGraphChartProps {
  ariaLabel: string;
  beforeLabel: string;
  beforeState: string;
  afterLabel: string;
  afterState: string;
  height?: number;
}

/** 阶段属于分类状态，只用节点和方向边表达迁移，不伪造分值或频数。 */
export const MemoryTransitionGraphChart: React.FC<
  MemoryTransitionGraphChartProps
> = ({
  afterLabel,
  afterState,
  ariaLabel,
  beforeLabel,
  beforeState,
  height = 112,
}) => {
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 160,
      aria: { enabled: true },
      series: [
        {
          id: 'fsrs-state-transition',
          type: 'graph',
          layout: 'none',
          left: 52,
          right: 52,
          roam: false,
          draggable: false,
          edgeSymbol: ['none', 'none'],
          edgeSymbolSize: [0, 0],
          edgeLabel: {
            show: true,
            formatter: '›',
            position: 'middle',
            color: 'var(--ui-status-info)',
            fontSize: 20,
            fontWeight: 700,
            backgroundColor: 'var(--ui-surface-raised)',
            padding: [0, 3],
          },
          lineStyle: {
            color: 'var(--ui-status-info)',
            width: 2,
            opacity: 0.76,
          },
          data: [
            {
              id: 'before',
              name: `${beforeLabel}\n${beforeState}`,
              x: 69,
              y: 56,
              symbol: 'roundRect',
              symbolSize: [104, 52],
              itemStyle: {
                color: 'var(--ui-surface-raised)',
                borderColor: 'var(--ui-border)',
                borderWidth: 1,
              },
              label: {
                show: true,
                formatter: `{meta|${beforeLabel}}\n{stage|${beforeState}}`,
                rich: {
                  meta: {
                    color: 'var(--ui-text-subtle)',
                    fontSize: 9,
                    fontWeight: 500,
                    lineHeight: 14,
                  },
                  stage: {
                    color: 'var(--ui-text-primary)',
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 18,
                  },
                },
                align: 'center',
                verticalAlign: 'middle',
              },
            },
            {
              id: 'after',
              name: `${afterLabel}\n${afterState}`,
              x: 179,
              y: 56,
              symbol: 'roundRect',
              symbolSize: [104, 52],
              itemStyle: {
                color: 'var(--ui-status-info-surface)',
                borderColor: 'var(--ui-status-info-border)',
                borderWidth: 1,
              },
              label: {
                show: true,
                formatter: `{meta|${afterLabel}}\n{stage|${afterState}}`,
                rich: {
                  meta: {
                    color: 'var(--ui-text-subtle)',
                    fontSize: 9,
                    fontWeight: 500,
                    lineHeight: 14,
                  },
                  stage: {
                    color: 'var(--ui-status-info)',
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 18,
                  },
                },
                align: 'center',
                verticalAlign: 'middle',
              },
            },
          ],
          links: [
            {
              source: 'before',
              target: 'after',
              symbol: ['none', 'none'],
              symbolSize: [0, 0],
            },
          ],
          emphasis: { disabled: true },
        },
      ],
      tooltip: { show: false },
    }),
    [afterLabel, afterState, beforeLabel, beforeState]
  );

  return (
    <div data-memory-transition-graph-chart>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={[
          { label: beforeLabel, value: beforeState },
          { label: afterLabel, value: afterState },
        ]}
        height={height}
        option={option}
      />
    </div>
  );
};
