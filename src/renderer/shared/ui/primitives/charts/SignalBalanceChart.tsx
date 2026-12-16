// 岗位能力主题支持证据与风险证据的双向条形图 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';

/** 双向能力信号图中的一个能力主题。 */
export interface SignalBalanceItem {
  /** 跨图表联动使用的稳定主题 ID。 */
  id: string;
  /** 向用户展示的能力主题名称。 */
  label: string;
  /** 支持当前能力正向判断的有效卡片数。 */
  supporting: number;
  /** 支撑当前能力风险或保留意见的有效卡片数。 */
  concern: number;
}

/** SignalBalanceChart 的通用展示参数。 */
export interface SignalBalanceChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 按产品优先级排列的能力主题。 */
  items: SignalBalanceItem[];
  /** 点击任一方向条后返回稳定主题 ID。 */
  onSelect?: (id: string) => void;
  /** 稳定占位高度；未提供时按主题数量计算。 */
  height?: number;
}

/** 双向条形图悬浮项的最小数据结构。 */
interface SignalBalanceTooltipParam {
  /** 当前系列名称。 */
  seriesName?: string;
  /** 当前主题及其带方向的证据数量。 */
  data?: { name?: string; value?: number };
}

/** 使用零点两侧的条形长度表达可核对证据数量，不伪造置信度。 */
export const SignalBalanceChart: React.FC<SignalBalanceChartProps> = ({
  ariaLabel,
  items,
  onSelect,
  height,
}) => {
  const maximum = Math.max(
    1,
    ...items.flatMap(item => [item.supporting, item.concern])
  );
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true, decal: { show: false } },
      grid: { top: 18, right: 28, bottom: 18, left: 88 },
      xAxis: {
        type: 'value',
        min: -maximum,
        max: maximum,
        interval: 1,
        axisLabel: {
          color: 'var(--ui-text-subtle)',
          fontSize: 9,
          formatter: (value: number) => `${Math.abs(value)}`,
        },
        axisLine: { lineStyle: { color: 'var(--ui-border)' } },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: items.map(item => item.label),
        axisLabel: {
          color: 'var(--ui-text-secondary)',
          fontSize: 10,
          overflow: 'truncate',
          width: 78,
        },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [
        {
          name: '风险证据',
          type: 'bar',
          data: items.map(item => ({
            id: item.id,
            name: item.label,
            value: -item.concern,
          })),
          barMaxWidth: 9,
          itemStyle: { color: 'var(--ui-status-error)', borderRadius: 2 },
        },
        {
          name: '支持证据',
          type: 'bar',
          data: items.map(item => ({
            id: item.id,
            name: item.label,
            value: item.supporting,
          })),
          barMaxWidth: 9,
          itemStyle: { color: 'var(--ui-status-info)', borderRadius: 2 },
        },
      ],
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
        formatter: (params: SignalBalanceTooltipParam[]) => {
          const lines = params.flatMap(param =>
            param.seriesName && typeof param.data?.value === 'number'
              ? [`${param.seriesName}  ${Math.abs(param.data.value)} 题`]
              : []
          );
          return [params[0]?.data?.name ?? '', ...lines]
            .filter(Boolean)
            .join('\n');
        },
      },
    }),
    [items, maximum]
  );

  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      fallbackItems={items.flatMap(item => [
        { label: `${item.label} · 支持证据`, value: item.supporting },
        { label: `${item.label} · 风险证据`, value: item.concern },
      ])}
      height={height ?? Math.max(116, items.length * 30 + 34)}
      onDataSelect={onSelect}
      option={option}
    />
  );
};
