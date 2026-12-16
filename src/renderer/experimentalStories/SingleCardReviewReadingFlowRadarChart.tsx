// 中文：隔离的实验图表，包含 Semrush 基准及 Apple HIG 原则启发的柔和变体。
import type { EChartsCoreOption } from 'echarts/core';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { RadarScoreItem } from 'renderer/shared/ui/primitives/charts/chartTypes';

export type ReadingFlowRadarStyle = 'semrush' | 'apple-soft';

const SEMRUSH_SERIES_COLOR = 'var(--chart-3)';
const RADAR_GRID_COLOR = 'var(--ui-chart-grid)';
const RADAR_POINT_BORDER_COLOR = 'var(--ui-border)';
const RADAR_SOFT_SPLIT_LINE_COLORS = [
  RADAR_GRID_COLOR,
  RADAR_GRID_COLOR,
  RADAR_GRID_COLOR,
  RADAR_GRID_COLOR,
  'var(--ui-review-area-single-border)',
];

/** 创建只用于阅读流实验的雷达图配置，不修改生产图表。 */
export const createReadingFlowRadarChartOption = (
  items: RadarScoreItem[],
  emptyMessage: string,
  radarStyle: ReadingFlowRadarStyle = 'semrush'
): EChartsCoreOption => {
  const scoredItems = items.filter(
    (item): item is RadarScoreItem & { value: number } =>
      typeof item.value === 'number'
  );
  const hasCompleteScores =
    items.length > 0 && scoredItems.length === items.length;
  const isSoftStyle = radarStyle === 'apple-soft';
  const averageScore =
    scoredItems.length > 0
      ? scoredItems.reduce((sum, item) => sum + item.value, 0) /
        scoredItems.length
      : 0;
  const seriesColor = isSoftStyle
    ? getScoreColor(averageScore)
    : SEMRUSH_SERIES_COLOR;
  const gridLineStyle = {
    color: RADAR_GRID_COLOR,
    opacity: isSoftStyle ? 0.7 : 1,
    type: isSoftStyle ? 'solid' : 'dashed',
    width: 1,
  } as const;
  const splitLineStyle = {
    ...gridLineStyle,
    opacity: isSoftStyle ? 0.82 : 1,
    color: isSoftStyle ? RADAR_SOFT_SPLIT_LINE_COLORS : RADAR_GRID_COLOR,
  } as const;

  return {
    animationDuration: 220,
    aria: { enabled: true, decal: { show: false } },
    radar: {
      center: ['50%', '52%'],
      radius: '72%',
      splitNumber: isSoftStyle ? 4 : 5,
      indicator: items.map(item => ({ name: item.id, max: item.max })),
      triggerEvent: true,
      axisName: { show: false },
      axisLine: { lineStyle: gridLineStyle },
      splitArea: { show: false },
      splitLine: { lineStyle: splitLineStyle },
    },
    series: hasCompleteScores
      ? [
          {
            name: '当前分值',
            type: 'radar',
            symbol: isSoftStyle ? 'none' : 'circle',
            symbolSize: isSoftStyle ? 0 : 8,
            lineStyle: {
              color: seriesColor,
              width: isSoftStyle ? 2 : 3,
              ...(isSoftStyle
                ? {
                    cap: 'round' as const,
                    join: 'round' as const,
                    shadowBlur: 7,
                    shadowColor: seriesColor,
                  }
                : {}),
            },
            ...(!isSoftStyle
              ? {
                  itemStyle: {
                    color: seriesColor,
                    borderColor: RADAR_POINT_BORDER_COLOR,
                    borderWidth: 2,
                  },
                }
              : {}),
            areaStyle: {
              color: seriesColor,
              opacity: isSoftStyle ? 0.08 : 0.2,
            },
            ...(!isSoftStyle ? { emphasis: { scale: 1.5 } } : {}),
            data: [
              {
                name: '当前分值',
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
          : emptyMessage,
    },
  };
};

/** 仅承载实验绘图；维度标签和总分摘要仍由阅读流包装器排版。 */
export interface SingleCardReviewReadingFlowRadarChartProps {
  ariaLabel: string;
  emptyMessage: string;
  height: number;
  items: RadarScoreItem[];
  radarStyle?: ReadingFlowRadarStyle;
}

export const SingleCardReviewReadingFlowRadarChart = ({
  ariaLabel,
  emptyMessage,
  height,
  items,
  radarStyle = 'semrush',
}: SingleCardReviewReadingFlowRadarChartProps) => {
  const scoredItems = items.filter(
    (item): item is RadarScoreItem & { value: number } =>
      typeof item.value === 'number'
  );
  const option = createReadingFlowRadarChartOption(
    items,
    emptyMessage,
    radarStyle
  );

  return (
    <div
      className="relative"
      data-radar-reference={
        radarStyle === 'apple-soft'
          ? 'apple-hig-inspired-experiment'
          : 'semrush-intergalactic'
      }
    >
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={scoredItems.map(item => ({
          label: item.label,
          value: item.value,
        }))}
        height={height}
        option={option}
      />
      {scoredItems.length === 0 ? (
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
