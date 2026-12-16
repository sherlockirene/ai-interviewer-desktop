// 中文：实验散点图复用生产渲染器与评分色，绘图区随分配空间更新。
import type { EChartsCoreOption } from 'echarts/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { ImprovementLeverageChartProps } from 'renderer/shared/ui/primitives/charts/ImprovementLeverageChart';

const TEXT = { gap: '分数缺口', weight: '维度权重', space: '理论总分空间' };
const AXIS = {
  axisLabel: { color: 'var(--ui-text-secondary)', fontSize: 14 },
  axisLine: { show: false },
  axisTick: { show: false },
  nameTextStyle: { color: 'var(--ui-text-secondary)', fontSize: 14 },
  splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
};

/** 中文：保留生产散点数据接口，尺寸由实验绘图区决定。 */
interface SingleCardReviewReadingFlowLeverageProps
  extends Omit<ImprovementLeverageChartProps, 'height'> {}

/** 中文：数据和选择回调均来自调用方；仅改变绘制尺寸、文字与标记。 */
export const SingleCardReviewReadingFlowLeverage = ({
  ariaLabel,
  items,
  onSelect,
}: SingleCardReviewReadingFlowLeverageProps) => {
  const plotRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(220);
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return undefined;
    const measure = () => {
      const size = Math.round(plot.getBoundingClientRect().height);
      if (size > 0) setHeight(size);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);

  const option = useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true },
      grid: { top: 36, right: 20, bottom: 44, left: 42 },
      xAxis: {
        ...AXIS,
        type: 'value',
        min: 0,
        max: 100,
        name: TEXT.gap,
        nameLocation: 'middle',
        nameGap: 28,
      },
      yAxis: {
        ...AXIS,
        type: 'value',
        min: 0,
        max: 30,
        name: TEXT.weight,
        splitNumber: 3,
      },
      series: [
        {
          type: 'scatter',
          symbolSize: 16,
          emphasis: { scale: 1.2 },
          data: items.map(item => ({
            id: item.id,
            name: item.label,
            value: [item.scoreGap, item.weight, item.opportunity],
            itemStyle: {
              color: getScoreColor(item.score ?? 100 - item.scoreGap),
            },
          })),
        },
      ],
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: (params: { data?: { name?: string; value?: number[] } }) => {
          const [gap = 0, weight = 0, space = 0] = params.data?.value ?? [];
          return [
            params.data?.name ?? '',
            `${TEXT.gap}  ${Number(gap.toFixed(1))}`,
            `${TEXT.weight}  ${Number(weight.toFixed(1))}%`,
            `${TEXT.space}  ${Number(space.toFixed(1))}`,
          ].join('\n');
        },
      },
    }),
    [items]
  );

  return (
    <div
      className="reading-flow-leverage"
      data-reading-leverage-plot
      ref={plotRef}
    >
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={items.map(item => ({
          label: item.label,
          value: item.opportunity,
        }))}
        height={height}
        onDataSelect={onSelect}
        option={option}
      />
    </div>
  );
};
