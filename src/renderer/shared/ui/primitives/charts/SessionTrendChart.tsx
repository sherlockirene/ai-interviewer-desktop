// 整轮复盘按题目顺序展示单一或多维评分序列的趋势折线 Primitive。

import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import type { ChartValueItem } from './chartTypes';
import { getScoreColor } from './scoreSemantics';

/** 逐题趋势图中的一条稳定业务序列。 */
export interface SessionTrendSeries {
  /** 跨图表联动使用的稳定序列 ID。 */
  id: string;
  /** 图例与 Tooltip 使用的序列名称。 */
  label: string;
  /** 区分不同业务序列的固定颜色。 */
  color: string;
  /** 按相同题序排列的序列分值。 */
  items: ChartValueItem[];
}

/** SessionTrendChart 的通用展示参数。 */
export interface SessionTrendChartProps {
  /** 当前联动选中的题目 ID。 */
  activeItemId?: string;
  /** 多序列模式下当前关注的序列 ID。 */
  activeSeriesId?: string;
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 按面试顺序排列的题目标识、标签和分数。 */
  items: ChartValueItem[];
  /** 点击折线点后返回稳定题目 ID。 */
  onSelect?: (id: string) => void;
  /** 点击本地图例后返回稳定序列 ID。 */
  onSeriesSelect?: (id: string) => void;
  /** 可选的多序列数据；提供时替代单序列绘图。 */
  series?: SessionTrendSeries[];
  /** 当前折线代表总分或某个维度的本地化名称。 */
  seriesLabel: string;
  /** 稳定占位高度。 */
  height?: number;
  /** 整轮报告中突出当前维度，其他维度仅作对照。 */
  focusSelectedSeries?: boolean;
  /** 同轴展示的确定性总分柱，不改变维度序列的语义。 */
  totalScoreSeries?: {
    label: string;
    description?: string;
    items: ChartValueItem[];
  };
}

/** 使用不平滑折线忠实呈现逐题变化，不制造不存在的中间趋势。 */
export const SessionTrendChart: React.FC<SessionTrendChartProps> = ({
  activeItemId,
  activeSeriesId,
  ariaLabel,
  items,
  onSelect,
  onSeriesSelect,
  series,
  seriesLabel,
  height = 132,
  focusSelectedSeries = false,
  totalScoreSeries,
}) => {
  const multiSeries = series && series.length > 0 ? series : undefined;
  const displaySeries: SessionTrendSeries[] = multiSeries ?? [
    { id: 'single', label: seriesLabel, color: 'var(--ui-status-info)', items },
  ];
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true, decal: { show: false } },
      grid: { top: 18, right: 12, bottom: 26, left: 32 },
      xAxis: {
        type: 'category',
        boundaryGap: Boolean(totalScoreSeries),
        data: items.map(item => item.label),
        axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9, interval: 0 },
        axisLine: { lineStyle: { color: 'var(--ui-border)' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value',
        min: 0,
        max: 100,
        interval: 25,
        axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9 },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
      },
      series: [
        ...displaySeries.map(trendSeries => {
          const isActive = !multiSeries || trendSeries.id === activeSeriesId;
          return {
            name: trendSeries.label,
            type: 'line',
            smooth: false,
            symbol: 'circle',
            showSymbol: true,
            lineStyle: {
              color: trendSeries.color,
              opacity: isActive ? 1 : focusSelectedSeries ? 0.18 : 0.38,
              width: multiSeries
                ? isActive
                  ? focusSelectedSeries
                    ? 2.6
                    : 3
                  : focusSelectedSeries
                    ? 1
                    : 1.5
                : 2,
            },
            ...(multiSeries
              ? {}
              : { areaStyle: { color: 'var(--ui-chart-info-wash)' } }),
            data: trendSeries.items.map(item => ({
              id: item.id,
              name: item.label,
              value: item.value,
              symbolSize: item.id === activeItemId ? 10 : 7,
              itemStyle: {
                color: multiSeries
                  ? trendSeries.color
                  : getScoreColor(item.toneValue ?? item.value),
                opacity: isActive ? 1 : focusSelectedSeries ? 0.24 : 0.55,
                borderColor:
                  item.id === activeItemId
                    ? 'var(--ui-text-primary)'
                    : 'var(--ui-surface-card)',
                borderWidth: item.id === activeItemId ? 2 : 1,
              },
            })),
            emphasis: { focus: 'series' },
            z: isActive ? 3 : 1,
          };
        }),
        ...(totalScoreSeries
          ? [
              {
                name: totalScoreSeries.label,
                type: 'bar',
                barGap: '-100%',
                barMaxWidth: 16,
                showBackground: false,
                label: { show: false },
                z: 0,
                data: totalScoreSeries.items.map(item => ({
                  id: item.id,
                  name: item.label,
                  value: item.value,
                  itemStyle: {
                    color: getScoreColor(item.toneValue ?? item.value),
                    opacity: 1,
                  },
                })),
              },
            ]
          : []),
      ],
      tooltip: { trigger: 'axis', confine: true },
    }),
    [
      activeItemId,
      activeSeriesId,
      displaySeries,
      items,
      multiSeries,
      focusSelectedSeries,
      totalScoreSeries,
    ]
  );

  const fallbackItems = multiSeries
    ? multiSeries.flatMap(trendSeries =>
        trendSeries.items.map(item => ({
          ...item,
          label: `${trendSeries.label} · ${item.label}`,
        }))
      )
    : items;

  return (
    <div className="min-w-0">
      {multiSeries ? (
        <div className="mb-1.5 flex flex-wrap gap-1.5" data-trend-series-legend>
          {multiSeries.map(trendSeries => (
            <button
              aria-pressed={trendSeries.id === activeSeriesId}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[length:var(--ui-font-size-9px)] transition-colors ${
                trendSeries.id === activeSeriesId
                  ? 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)]'
                  : 'border-[var(--ui-border)] bg-transparent text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]'
              }`}
              data-trend-series-select={trendSeries.id}
              key={trendSeries.id}
              onClick={() => onSeriesSelect?.(trendSeries.id)}
              type="button"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: trendSeries.color }}
              />
              {trendSeries.label}
            </button>
          ))}
          {totalScoreSeries ? (
            <span
              data-session-total-score-legend
              role="img"
              aria-label={
                totalScoreSeries.description ?? totalScoreSeries.label
              }
              title={totalScoreSeries.description}
            >
              <span aria-hidden="true" />
              <span>{totalScoreSeries.label}</span>
            </span>
          ) : null}
        </div>
      ) : null}
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={fallbackItems}
        height={height}
        onDataSelect={onSelect}
        option={option}
      />
    </div>
  );
};
