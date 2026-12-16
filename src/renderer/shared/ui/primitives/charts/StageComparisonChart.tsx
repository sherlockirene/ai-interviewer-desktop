// 同一组指标前后阶段变化的横向哑铃图 Primitive。
import type { CustomSeriesRenderItem, EChartsCoreOption } from 'echarts';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import { getScoreColor } from './scoreSemantics';

/** 哑铃图的一行前后阶段数据。 */
export interface StageComparisonItem {
  /** 跨图表联动使用的稳定维度标识。 */
  id: string;
  /** 向用户展示的维度名称。 */
  label: string;
  /** 前一阶段的 0–100 均分。 */
  before: number;
  /** 后一阶段的 0–100 均分。 */
  after: number;
}

/** StageComparisonChart 的通用展示参数。 */
export interface StageComparisonChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 前一阶段的自然语言图例。 */
  beforeLabel: string;
  /** 后一阶段的自然语言图例。 */
  afterLabel: string;
  /** Tooltip 中的变化值标签。 */
  changeLabel?: string;
  /** 按稳定展示顺序排列的前后阶段数据。 */
  items: StageComparisonItem[];
  /** 点击任一阶段端点后返回稳定维度 ID。 */
  onSelect?: (id: string) => void;
  /** 稳定图表高度。 */
  height?: number;
}

/** 杠铃图 Tooltip 使用的维度业务数据。 */
interface StageComparisonTooltipData {
  /** 维度名称。 */
  name?: string;
  /** 前半段均分。 */
  before?: number;
  /** 后半段均分。 */
  after?: number;
  /** 后半段相对前半段的变化。 */
  change?: number;
}

/** 杠铃图整行 Tooltip 中的单个系列参数。 */
interface StageComparisonTooltipParam {
  /** 当前系列绑定的数据；连接线使用数组，端点使用业务对象。 */
  data?: unknown[] | StageComparisonTooltipData;
}

/** 过滤连接线数组，只保留可生成完整 Tooltip 的维度数据。 */
const isStageComparisonTooltipData = (
  /** ECharts 当前系列绑定的未知数据。 */
  data: unknown
): data is StageComparisonTooltipData =>
  typeof data === 'object' &&
  data !== null &&
  !Array.isArray(data) &&
  'before' in data &&
  'after' in data;

/** 绘制每个维度两个端点之间的变化连线。 */
const renderConnector: CustomSeriesRenderItem = (_params, api) => {
  const before = api.coord([api.value(0), api.value(1)]);
  const after = api.coord([api.value(2), api.value(1)]);
  const change = Number(api.value(2)) - Number(api.value(0));
  return {
    type: 'line',
    shape: { x1: before[0], y1: before[1], x2: after[0], y2: after[1] },
    style: {
      stroke:
        change > 0
          ? 'var(--ui-status-success)'
          : change < 0
            ? 'var(--ui-status-error)'
            : 'var(--ui-text-secondary)',
      lineWidth: 3,
      // 连线保持半透明，端点仍以完整状态色表示前后得分。
      opacity: 0.48,
    },
  };
};

/** 同时展示每个指标的前值、后值、变化方向与精确差值。 */
export const StageComparisonChart: React.FC<StageComparisonChartProps> = ({
  ariaLabel,
  beforeLabel,
  afterLabel,
  changeLabel = '变化',
  items,
  onSelect,
  height = 238,
}) => {
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 220,
      aria: { enabled: true, decal: { show: false } },
      legend: {
        top: 0,
        right: 0,
        data: [beforeLabel, afterLabel],
        itemWidth: 10,
        itemHeight: 6,
        textStyle: { color: 'var(--ui-text-secondary)', fontSize: 9 },
      },
      grid: { top: 30, right: 78, bottom: 24, left: 62 },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        interval: 25,
        axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9 },
        axisLine: { lineStyle: { color: 'var(--ui-border)' } },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
      },
      yAxis: {
        type: 'category',
        inverse: true,
        data: items.map(item => item.label),
        axisLabel: { color: 'var(--ui-text-secondary)', fontSize: 10 },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      series: [
        {
          name: '变化幅度',
          type: 'custom',
          silent: true,
          renderItem: renderConnector,
          data: items.map(item => [item.before, item.label, item.after]),
        },
        {
          name: beforeLabel,
          type: 'scatter',
          symbolSize: 9,
          data: items.map(item => ({
            id: item.id,
            name: item.label,
            value: [item.before, item.label],
            before: item.before,
            after: item.after,
            change: item.after - item.before,
            itemStyle: {
              color: 'var(--ui-text-subtle)',
              borderColor: 'var(--ui-text-primary)',
              borderWidth: 1,
            },
          })),
        },
        {
          name: afterLabel,
          type: 'scatter',
          symbolSize: 11,
          data: items.map(item => ({
            id: item.id,
            name: item.label,
            value: [item.after, item.label],
            before: item.before,
            after: item.after,
            change: item.after - item.before,
            itemStyle: {
              color: getScoreColor(item.after),
              borderColor: 'var(--ui-text-primary)',
              borderWidth: 1,
            },
          })),
          label: {
            show: true,
            position: 'right',
            color: 'var(--ui-text-primary)',
            fontSize: 9,
            formatter: (params: { data?: { change?: number } }) => {
              const change = params.data?.change ?? 0;
              return `${change > 0 ? '+' : ''}${change}`;
            },
          },
        },
      ],
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        confine: true,
        formatter: (params: StageComparisonTooltipParam[]) => {
          const data = params
            .map(param => param.data)
            .find(isStageComparisonTooltipData);
          if (!data || data.before === undefined || data.after === undefined) {
            return '';
          }
          const change = data.change ?? data.after - data.before;
          return `${data.name ?? ''}\n${beforeLabel}  ${data.before}\n${afterLabel}  ${data.after}\n${changeLabel}  ${change > 0 ? '+' : ''}${change}`;
        },
      },
    }),
    [afterLabel, beforeLabel, changeLabel, items]
  );

  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      fallbackItems={items.map(item => {
        const change = item.after - item.before;
        return {
          label: `${item.label}${item.before} → ${item.after}${change > 0 ? '+' : ''}`,
          value: change,
        };
      })}
      height={height}
      onDataSelect={onSelect}
      option={option}
    />
  );
};
