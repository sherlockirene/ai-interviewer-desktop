// 紧凑五维或多维评分雷达图 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { ChartFrame } from './ChartFrame';
import type { RadarScoreItem, RadarScoreRangeItem } from './chartTypes';
import { getScoreColor, getScoreTone } from './scoreSemantics';

/** RadarScoreChart 的通用展示参数。 */
export interface RadarScoreChartProps {
  /** 当前由外部联动状态选中的稳定维度 ID。 */
  activeItemId?: string;
  /** 紧凑雷达半径百分比，用于窄卡片为轴标签预留空间。 */
  compactRadius?: number;
  /** 自定义雷达轴标签字号；默认沿用共享图表字号。 */
  axisLabelFontSize?: number;
  /** 只将最外层网格线切换为复盘卡片边界色。 */
  emphasizeOuterBoundary?: boolean;
  /** 适配紧凑卡片的绘图区与交互轴标签布局。 */
  layout?: 'default' | 'compact';
  /** 调整分布图例位置，让雷达主体保持视觉居中。 */
  legendPosition?: 'top-right' | 'bottom';
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 按展示顺序排列的完整雷达轴数据。 */
  items: RadarScoreItem[];
  /** 稳定占位高度，默认适合单卡紧凑布局。 */
  height?: number;
  /** 点击雷达轴名称后返回稳定 ID。 */
  onSelect?: (id: string) => void;
  /** 单个维度缺少分值时显示的本地化标签。 */
  missingValueLabel?: string;
  /** 所有维度都缺少分值时显示的本地化提示。 */
  emptyMessage?: string;
  /** 主轮廓的图例名称。 */
  primarySeriesLabel?: string;
  /** 雷达中心展示的关键分数与档位。 */
  centerMetric?: {
    /** 分数上方的简短名称。 */
    label: string;
    /** 中心展示的关键分数。 */
    value: number;
    /** 分数下方的可选档位说明。 */
    detail?: string;
    /** 用于中心分数语义着色的 0–100 分数。 */
    toneValue?: number;
  };
  /** 可选的稳健分布上下界；只绘制两条边界，不伪装成置信区间。 */
  rangeItems?: RadarScoreRangeItem[];
  /** 上下边界的自然语言图例；默认保留统计缩写。 */
  rangeLabels?: { lower: string; upper: string };
  /** 可选的第二组同维度轮廓，用于前后阶段等直接比较。 */
  comparisonSeries?: {
    /** 第二组轮廓的图例名称。 */
    label: string;
    /** 按稳定维度 ID 关联的比较分值。 */
    items: Array<{ id: string; value: number }>;
  };
}

/** 桌面紧凑雷达标签按网格顶点对称环绕，外框外保留等距阅读空间。 */
const COMPACT_RADAR_AXIS_POSITIONS = [
  { left: 50, top: 4.75 },
  { left: 85.7, top: 38.9 },
  { left: 65, top: 88.4 },
  { left: 35, top: 88.4 },
  { left: 14.3, top: 38.9 },
];

/** 将通用多维数据渲染为紧凑雷达图。 */
export const RadarScoreChart: React.FC<RadarScoreChartProps> = ({
  activeItemId,
  ariaLabel,
  axisLabelFontSize = 10,
  compactRadius = 72,
  emphasizeOuterBoundary = false,
  layout = 'default',
  legendPosition = 'top-right',
  items,
  height,
  onSelect,
  missingValueLabel = '',
  emptyMessage,
  primarySeriesLabel = '当前分值',
  centerMetric,
  rangeItems,
  rangeLabels = { lower: 'P25', upper: 'P75' },
  comparisonSeries,
}) => {
  const scoredItems = React.useMemo(
    () =>
      items.filter(
        (item): item is RadarScoreItem & { value: number } =>
          typeof item.value === 'number'
      ),
    [items]
  );
  const hasCompleteScores =
    items.length > 0 && scoredItems.length === items.length;
  const labels = React.useMemo(
    () =>
      Object.fromEntries(
        items.map(item => [
          item.id,
          {
            label: item.label,
            score: item.value,
            suffix: item.suffix,
            tone:
              typeof item.value === 'number'
                ? getScoreTone(item.value)
                : 'missing',
          },
        ])
      ),
    [items]
  );
  const averageScore =
    scoredItems.length > 0
      ? scoredItems.reduce((sum, item) => sum + item.value, 0) /
        scoredItems.length
      : 0;
  const scoreColor = getScoreColor(averageScore);
  const splitLineColor = emphasizeOuterBoundary
    ? [
        'var(--ui-chart-grid)',
        'var(--ui-chart-grid)',
        'var(--ui-chart-grid)',
        'var(--ui-chart-grid)',
        'var(--ui-review-area-single-border)',
      ]
    : 'var(--ui-chart-grid)';
  const comparisonValues = comparisonSeries
    ? items.flatMap(item => {
        const match = comparisonSeries.items.find(
          candidate => candidate.id === item.id
        );
        return match ? [match.value] : [];
      })
    : undefined;
  const hasCompleteComparison =
    comparisonValues !== undefined && comparisonValues.length === items.length;
  const lowerRangeValues = rangeItems
    ? items.flatMap(item => {
        const match = rangeItems.find(candidate => candidate.id === item.id);
        return match ? [match.lower] : [];
      })
    : undefined;
  const upperRangeValues = rangeItems
    ? items.flatMap(item => {
        const match = rangeItems.find(candidate => candidate.id === item.id);
        return match ? [match.upper] : [];
      })
    : undefined;
  const hasCompleteRange =
    lowerRangeValues !== undefined &&
    upperRangeValues !== undefined &&
    lowerRangeValues.length === items.length &&
    upperRangeValues.length === items.length;
  const hasAxisControls = onSelect !== undefined && activeItemId !== undefined;
  const isCompactLayout = layout === 'compact';
  const handleSelect = React.useCallback(
    (value: string) => {
      const selected = items.find(
        item =>
          value === item.id ||
          value === item.label ||
          value.includes(`|${item.label}`)
      );
      if (selected) onSelect?.(selected.id);
    },
    [items, onSelect]
  );
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 220,
      aria: { enabled: true, decal: { show: false } },
      legend:
        hasCompleteRange || hasCompleteComparison
          ? {
              ...(legendPosition === 'bottom'
                ? { bottom: 0, left: 'center', orient: 'horizontal' as const }
                : { top: 4, right: 4, orient: 'vertical' as const }),
              selectedMode: false,
              textStyle: { color: 'var(--ui-text-subtle)', fontSize: 9 },
              itemWidth: 12,
              itemHeight: 4,
              itemGap: legendPosition === 'bottom' ? 8 : 12,
              data:
                hasCompleteComparison && comparisonSeries
                  ? [comparisonSeries.label, primarySeriesLabel]
                  : [rangeLabels.lower, rangeLabels.upper, primarySeriesLabel],
            }
          : undefined,
      radar: {
        center: ['50%', isCompactLayout ? '50%' : '52%'],
        radius: isCompactLayout ? `${compactRadius}%` : '72%',
        splitNumber: 5,
        indicator: items.map(item => ({ name: item.id, max: item.max })),
        triggerEvent: true,
        axisName: {
          show: !hasAxisControls,
          align: 'center',
          color: 'var(--ui-text-secondary)',
          fontSize: axisLabelFontSize,
          formatter: (id: string) => {
            const item = labels[id];
            if (!item) return id;
            const score =
              typeof item.score === 'number' ? item.score : missingValueLabel;
            const suffix = item.suffix ? `\n{suffix|${item.suffix}}` : '';
            return `{label|${item.label}} {${item.tone}|${score}}${suffix}`;
          },
          rich: {
            label: {
              color: 'var(--ui-text-secondary)',
              fontSize: axisLabelFontSize,
            },
            gap: {
              color: 'var(--ui-status-error)',
              fontSize: axisLabelFontSize,
              fontWeight: 600,
            },
            partial: {
              color: 'var(--ui-status-warning)',
              fontSize: axisLabelFontSize,
              fontWeight: 600,
            },
            good: {
              color: 'var(--ui-status-info)',
              fontSize: axisLabelFontSize,
              fontWeight: 600,
            },
            strong: {
              color: 'var(--ui-status-success)',
              fontSize: axisLabelFontSize,
              fontWeight: 600,
            },
            missing: {
              color: 'var(--ui-status-warning)',
              fontSize: axisLabelFontSize,
              fontWeight: 600,
            },
            suffix: {
              align: 'center',
              color: 'var(--ui-text-subtle)',
              fontSize: 9,
              lineHeight: 14,
            },
          },
        },
        axisLine: { lineStyle: { color: 'var(--ui-border)' } },
        splitArea: {
          areaStyle: {
            color: ['var(--ui-chart-wash)', 'var(--ui-chart-wash)'],
          },
        },
        splitLine: { lineStyle: { color: splitLineColor } },
      },
      graphic: centerMetric
        ? [
            {
              type: 'text',
              left: '50%',
              top: '43%',
              style: {
                fill: 'var(--ui-text-subtle)',
                font: '9px sans-serif',
                text: centerMetric.label,
                textAlign: 'center',
              },
            },
            {
              type: 'text',
              left: '50%',
              top: '49%',
              style: {
                fill: getScoreColor(
                  centerMetric.toneValue ?? centerMetric.value
                ),
                font: '600 20px sans-serif',
                text: `${centerMetric.value}`,
                textAlign: 'center',
              },
            },
            ...(centerMetric.detail
              ? [
                  {
                    type: 'text',
                    left: '50%',
                    top: '58%',
                    style: {
                      fill: 'var(--ui-text-secondary)',
                      font: '9px sans-serif',
                      text: centerMetric.detail,
                      textAlign: 'center',
                    },
                  },
                ]
              : []),
          ]
        : undefined,
      series: hasCompleteScores
        ? [
            ...(hasCompleteComparison && comparisonSeries && comparisonValues
              ? [
                  {
                    name: comparisonSeries.label,
                    type: 'radar',
                    symbol: 'circle',
                    symbolSize: 3,
                    lineStyle: {
                      color: 'var(--ui-text-subtle)',
                      type: 'dashed',
                      width: 1.5,
                    },
                    itemStyle: { color: 'var(--ui-text-secondary)' },
                    areaStyle: {
                      color: 'var(--ui-text-secondary)',
                      opacity: 0.035,
                    },
                    data: [
                      {
                        name: comparisonSeries.label,
                        value: comparisonValues,
                      },
                    ],
                  },
                ]
              : hasCompleteRange &&
                  rangeItems &&
                  lowerRangeValues &&
                  upperRangeValues
                ? [
                    {
                      name: rangeLabels.lower,
                      type: 'radar',
                      symbol: 'none',
                      lineStyle: {
                        color: 'var(--ui-text-subtle)',
                        type: 'dotted',
                        width: 1,
                      },
                      itemStyle: { color: 'var(--ui-text-subtle)' },
                      areaStyle: { opacity: 0 },
                      data: [
                        {
                          name: rangeLabels.lower,
                          value: lowerRangeValues,
                        },
                      ],
                    },
                    {
                      name: rangeLabels.upper,
                      type: 'radar',
                      symbol: 'none',
                      lineStyle: {
                        color: 'var(--chart-3)',
                        type: 'dashed',
                        width: 1.25,
                      },
                      itemStyle: { color: 'var(--chart-3)' },
                      areaStyle: { color: 'var(--chart-3)', opacity: 0.025 },
                      data: [
                        {
                          name: rangeLabels.upper,
                          value: upperRangeValues,
                        },
                      ],
                    },
                  ]
                : []),
            {
              name: primarySeriesLabel,
              type: 'radar',
              symbol: 'circle',
              symbolSize: 3,
              lineStyle: {
                color: scoreColor,
                shadowBlur: 7,
                shadowColor: scoreColor,
                width: 2,
              },
              itemStyle: { color: scoreColor },
              areaStyle: { color: scoreColor, opacity: 0.16 },
              emphasis: { scale: 1.08 },
              data: [
                {
                  name: primarySeriesLabel,
                  value: scoredItems.map(item => item.value),
                },
              ],
            },
          ]
        : [],
      tooltip: {
        trigger: 'item',
        confine: true,
        renderMode: 'richText',
        formatter: () =>
          scoredItems.length > 0
            ? scoredItems
                .map(
                  item =>
                    `${item.label}  ${item.value}${item.suffix ? ` · ${item.suffix}` : ''}`
                )
                .join('\n')
            : (emptyMessage ?? ''),
      },
    }),
    [
      emptyMessage,
      axisLabelFontSize,
      compactRadius,
      emphasizeOuterBoundary,
      isCompactLayout,
      hasCompleteScores,
      hasCompleteComparison,
      hasCompleteRange,
      hasAxisControls,
      items,
      labels,
      missingValueLabel,
      primarySeriesLabel,
      rangeItems,
      rangeLabels,
      legendPosition,
      comparisonSeries,
      centerMetric,
      comparisonValues,
      lowerRangeValues,
      upperRangeValues,
      scoreColor,
      scoredItems,
    ]
  );

  return (
    <div
      className="relative"
      data-radar-boundary={emphasizeOuterBoundary ? 'subtle' : undefined}
    >
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={scoredItems}
        height={height}
        onDataSelect={onSelect && !hasAxisControls ? handleSelect : undefined}
        option={option}
      />
      {hasAxisControls ? (
        <div
          className={`pointer-events-none absolute ${isCompactLayout ? 'inset-0' : 'inset-y-0 left-1/2 aspect-square -translate-x-1/2'}`}
          data-radar-axis-controls
        >
          {items.map((item, index) => {
            const angle = -Math.PI / 2 + (index * Math.PI * 2) / items.length;
            const compactPosition = COMPACT_RADAR_AXIS_POSITIONS[index];
            const left = isCompactLayout
              ? (compactPosition?.left ?? 50)
              : 50 + Math.cos(angle) * 43;
            const top = isCompactLayout
              ? (compactPosition?.top ?? 50)
              : 52 + Math.sin(angle) * 43;
            const isActive = item.id === activeItemId;
            return (
              <button
                aria-pressed={isActive}
                className={`pointer-events-auto absolute flex min-w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center gap-1 whitespace-nowrap rounded px-1.5 py-1 text-[length:var(--ui-font-size-10px)] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ui-status-info)] ${
                  isActive
                    ? 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-primary)] ring-1 ring-[var(--ui-border)]'
                    : 'bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)] hover:text-[var(--ui-text-primary)]'
                }`}
                data-radar-axis-select={item.id}
                key={item.id}
                onClick={() => onSelect?.(item.id)}
                style={{ left: `${left}%`, top: `${top}%` }}
                type="button"
              >
                <span>{item.label}</span>
                <strong
                  className="font-semibold tabular-nums"
                  style={{
                    color:
                      typeof item.value === 'number'
                        ? getScoreColor(item.value)
                        : undefined,
                  }}
                >
                  {typeof item.value === 'number'
                    ? item.value
                    : missingValueLabel}
                </strong>
              </button>
            );
          })}
        </div>
      ) : null}
      {scoredItems.length === 0 && emptyMessage ? (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium text-[var(--ui-status-warning)]"
          data-radar-empty
        >
          {emptyMessage}
        </div>
      ) : null}
    </div>
  );
};
