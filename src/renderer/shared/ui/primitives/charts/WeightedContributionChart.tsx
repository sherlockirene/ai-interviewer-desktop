// 多个分段对整体贡献的紧凑图表 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import { getScoreColor } from './scoreSemantics';

/** 加权贡献子弹图的单个维度数据。 */
export interface WeightedContributionItem {
  /** 跨图表选择保持稳定的维度标识。 */
  id: string;
  /** 向用户展示的维度名称。 */
  label: string;
  /** 当前维度实际贡献分；模型未返回分值时为空。 */
  value?: number;
  /** 当前贡献值对应的维度权重上限。 */
  maxValue?: number;
  /** 0–100 原始维度分，用于统一语义着色。 */
  toneValue?: number;
}

/** WeightedContributionChart 的通用展示参数。 */
export interface WeightedContributionChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 按展示顺序排列的构成分段。 */
  items: WeightedContributionItem[];
  /** 点击分段后返回其稳定 ID。 */
  onSelect?: (id: string) => void;
  /** 当前维度未计入总分的理论提升空间标签。 */
  opportunityTooltipLabel?: string;
  /** 固定占位高度，或 100% 填满父级分配的画布。 */
  height?: number | string;
}

const WEIGHTED_CONTRIBUTION_TEXT = { missing: '缺失' };

/** 加权贡献悬浮项的最小数据结构。 */
interface WeightedContributionTooltipParam {
  /** 当前维度的贡献明细。 */
  data?: {
    /** 维度名称。 */
    name?: string;
    /** 实际贡献分。 */
    actualValue?: number;
    /** 权重上限。 */
    maxValue?: number;
  };
}

/** 使用固定轨道和贡献点对比各维度的权重利用率。 */
export const WeightedContributionChart: React.FC<
  WeightedContributionChartProps
> = ({ ariaLabel, items, onSelect, opportunityTooltipLabel, height = 144 }) => {
  const validItems = React.useMemo(
    () =>
      items.filter(
        (item): item is WeightedContributionItem & { value: number } =>
          typeof item.value === 'number'
      ),
    [items]
  );
  const missingItems = React.useMemo(
    () => items.filter(item => typeof item.value !== 'number'),
    [items]
  );
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true },
      grid: { top: 4, right: 64, bottom: 4, left: 88 },
      xAxis: { type: 'value', min: 0, max: 100, show: false },
      yAxis: {
        type: 'category',
        inverse: true,
        data: items.map(item => item.label),
        axisLabel: {
          color: (value: string) =>
            missingItems.some(item => item.label === value)
              ? 'var(--ui-status-warning)'
              : 'var(--ui-text-secondary)',
          fontSize: 10,
          overflow: 'truncate',
          width: 78,
        },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [
        {
          type: 'bar',
          data: items.map(item => ({
            value: 100,
            itemStyle: {
              color:
                typeof item.value === 'number'
                  ? 'var(--ui-chart-grid)'
                  : 'var(--ui-chart-wash)',
            },
          })),
          silent: true,
          barWidth: 2,
        },
        {
          type: 'scatter',
          symbolSize: 9,
          data: validItems.map(item => ({
            id: item.id,
            actualValue: item.value,
            maxValue: item.maxValue ?? item.value,
            name: item.label,
            value: [
              (item.maxValue ?? item.value) > 0
                ? (item.value / (item.maxValue ?? item.value)) * 100
                : 0,
              item.label,
            ],
            itemStyle: {
              color: getScoreColor(item.toneValue ?? item.value),
            },
          })),
          label: {
            show: true,
            position: 'right',
            color: 'var(--ui-text-secondary)',
            fontSize: 10,
            formatter: (params: {
              data?: { actualValue?: number; maxValue?: number };
            }) => {
              const value = params.data?.actualValue ?? 0;
              const maximum = params.data?.maxValue ?? 0;
              return `${Number(value.toFixed(1))} / ${maximum}`;
            },
          },
        },
      ],
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
        formatter: (params: WeightedContributionTooltipParam[]) => {
          const data = params
            .map(param => param.data)
            .find(item => item?.actualValue !== undefined);
          if (!data) return '';
          const value = data.actualValue ?? 0;
          const maximum = data.maxValue ?? 0;
          const utilization =
            maximum > 0 ? Math.round((value / maximum) * 100) : 0;
          return [
            data.name ?? '',
            `实际贡献  ${Number(value.toFixed(1))}`,
            `权重上限  ${Number(maximum.toFixed(1))}`,
            `权重利用率  ${utilization}%`,
            opportunityTooltipLabel
              ? `${opportunityTooltipLabel}  ${Number(
                  Math.max(0, maximum - value).toFixed(1)
                )}`
              : '',
          ]
            .filter(Boolean)
            .join('\n');
        },
      },
    }),
    [items, missingItems, opportunityTooltipLabel, validItems]
  );
  const fillsParent = height === '100%';
  return (
    <div className={fillsParent ? 'relative h-full min-h-0' : 'relative'}>
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={validItems}
        height={height}
        className={fillsParent ? 'h-full min-h-0' : ''}
        onDataSelect={onSelect}
        option={option}
      />
      {missingItems.map(item => (
        <span className="sr-only" key={item.id}>
          {item.label}
          {WEIGHTED_CONTRIBUTION_TEXT.missing}
        </span>
      ))}
    </div>
  );
};
