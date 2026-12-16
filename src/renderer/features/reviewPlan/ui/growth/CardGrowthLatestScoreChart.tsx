// 用环图呈现最近有效 AI 评分，并与复盘覆盖率保持一致的视觉比例。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts/scoreSemantics';

export interface CardGrowthLatestScoreChartProps {
  /** 图表可访问说明。 */
  ariaLabel: string;
  /** 图表所属指标标题。 */
  label: string;
  /** 环图剩余部分的可访问名称。 */
  remainingLabel: string;
  /** 最新有效 AI 评分。 */
  value: number;
  /** 图表高度。 */
  height?: number;
}

/** 分数与满分标记在统一的环图中心对齐。 */
export const CardGrowthLatestScoreChart: React.FC<
  CardGrowthLatestScoreChartProps
> = ({ ariaLabel, label, remainingLabel, value, height = 144 }) => {
  const score = Math.max(0, Math.min(100, value));
  const color = getScoreColor(score);
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 180,
      aria: { enabled: true },
      graphic: [
        {
          type: 'text',
          left: 'center',
          top: 'center',
          style: {
            text: `{score|${score}}\n{unit|/100}`,
            textAlign: 'center',
            textVerticalAlign: 'middle',
            rich: {
              score: {
                fill: 'var(--ui-text-primary)',
                fontSize: 20,
                fontWeight: 700,
                lineHeight: 24,
              },
              unit: {
                fill: 'var(--ui-text-subtle)',
                fontSize: 10,
                lineHeight: 12,
              },
            },
          },
        },
      ],
      series: [
        {
          id: 'latest-effective-score',
          type: 'pie',
          radius: ['70%', '84%'],
          center: ['50%', '50%'],
          startAngle: 90,
          clockwise: true,
          itemStyle: { borderRadius: 8 },
          avoidLabelOverlap: false,
          label: { show: false },
          labelLine: { show: false },
          emphasis: { scale: false },
          data: [
            {
              name: label,
              value: score,
              itemStyle: { color },
            },
            {
              name: remainingLabel,
              value: 100 - score,
              itemStyle: { color: 'var(--ui-border)' },
            },
          ],
        },
      ],
      tooltip: {
        trigger: 'item',
        formatter: `${label}：${score} 分`,
      },
    }),
    [color, label, remainingLabel, score]
  );

  return (
    <div
      className="mx-auto w-36 max-w-full"
      data-growth-latest-score-ring
      data-value={score}
    >
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={[{ label, value: `${score} / 100` }]}
        height={height}
        option={option}
      />
    </div>
  );
};
