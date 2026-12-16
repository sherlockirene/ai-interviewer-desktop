// 单卡成长专用趋势图：对照入池基线、AI 分数与用户四级自评。
import type { EChartsCoreOption } from 'echarts/core';
import { createI18nTextProxy, translateI18nText } from 'i18n/proxyText';
import { ChartFrame } from 'renderer/shared/ui/primitives/charts/ChartFrame';
import type { CardGrowthTrendPointDisplayModel } from '../../model/reviewPlanDisplayModels';

const SELF_RATING_LEVEL = {
  again: 1,
  hard: 2,
  good: 3,
  easy: 4,
} as const;

const SELF_RATING_LABEL = createI18nTextProxy(
  'reviewPlan',
  'ui.legacy.growth.selfRating',
  {
    1: 'Again',
    2: 'Hard',
    3: 'Good',
    4: 'Easy',
  }
);

const TEXT = createI18nTextProxy('reviewPlan', 'ui.legacy.growth.chart', {
  aiScore: 'AI score',
  baseline: 'Entry baseline',
  explanation:
    'The yellow dashed line is the entry baseline; the blue line is the AI score history; the purple step line is the four-level self-rating, which is not equivalent to the AI score.',
  selfRating: 'Self-rating',
});

/** 单卡成长趋势图参数。 */
export interface CardGrowthTrendChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 卡片进入复习池时已有的 AI 分数；缺失时不绘制基线。 */
  baselineScore?: number;
  /** 按时间正序排列的真实练习数据。 */
  items: CardGrowthTrendPointDisplayModel[];
  /** 图表稳定高度。 */
  height?: number;
}

/** 把四级自评映射到独立右轴，与 AI 百分制保持语义隔离。 */
export const CardGrowthTrendChart = ({
  ariaLabel,
  baselineScore,
  items,
  height = 178,
}: CardGrowthTrendChartProps) => {
  const option: EChartsCoreOption = {
    animationDuration: 260,
    aria: { enabled: true, decal: { show: false } },
    grid: { top: 42, right: 42, bottom: 28, left: 34 },
    legend: {
      top: 4,
      right: 4,
      itemWidth: 14,
      itemHeight: 6,
      textStyle: { color: 'var(--ui-text-secondary)', fontSize: 9 },
      data: [
        ...(baselineScore === undefined ? [] : [TEXT.baseline]),
        TEXT.aiScore,
        TEXT.selfRating,
      ],
    },
    tooltip: {
      trigger: 'axis',
      confine: true,
      formatter: (rawParams: unknown) => {
        const params = Array.isArray(rawParams) ? rawParams : [];
        const first = params[0] as { axisValueLabel?: string } | undefined;
        const rows = params.flatMap(rawParam => {
          if (!rawParam || typeof rawParam !== 'object') return [];
          const param = rawParam as {
            marker?: string;
            seriesName?: string;
            value?: number | null;
          };
          if (param.value === null || param.value === undefined) return [];
          const value =
            param.seriesName === TEXT.selfRating
              ? SELF_RATING_LABEL[param.value as keyof typeof SELF_RATING_LABEL]
              : translateI18nText(
                  'reviewPlan',
                  'ui.legacy.growth.chart.scoreValue',
                  '{{value}} points',
                  { value: param.value }
                );
          return [`${param.marker ?? ''}${param.seriesName ?? ''}: ${value}`];
        });
        return [first?.axisValueLabel ?? '', ...rows].join('<br/>');
      },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: items.map(item => item.label),
      axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9, interval: 0 },
      axisLine: { lineStyle: { color: 'var(--ui-border)' } },
      axisTick: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        min: 0,
        max: 100,
        interval: 25,
        axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9 },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
      },
      {
        type: 'value',
        min: 1,
        max: 4,
        interval: 1,
        axisLabel: {
          color: 'var(--ui-text-subtle)',
          fontSize: 9,
          formatter: (value: number) =>
            SELF_RATING_LABEL[value as keyof typeof SELF_RATING_LABEL] ?? '',
        },
        axisLine: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
      },
    ],
    series: [
      ...(baselineScore === undefined
        ? []
        : [
            {
              name: TEXT.baseline,
              type: 'line',
              symbol: 'none',
              data: items.map(() => baselineScore),
              lineStyle: {
                color: 'var(--chart-4)',
                type: 'dashed',
                width: 1.5,
              },
              emphasis: { disabled: true },
              z: 1,
            },
          ]),
      {
        name: TEXT.aiScore,
        type: 'line',
        smooth: false,
        connectNulls: false,
        symbol: 'circle',
        symbolSize: 8,
        data: items.map(item => ({
          id: item.attemptId,
          value: item.score ?? null,
          itemStyle: {
            color: 'var(--chart-2)',
            borderColor: 'var(--ui-surface-card)',
            borderWidth: 1,
          },
        })),
        lineStyle: { color: 'var(--chart-2)', width: 2.5 },
        areaStyle: { color: 'var(--ui-chart-info-wash)' },
        z: 3,
      },
      {
        name: TEXT.selfRating,
        type: 'line',
        yAxisIndex: 1,
        smooth: false,
        step: 'end',
        connectNulls: false,
        symbol: 'diamond',
        symbolSize: 8,
        data: items.map(item => ({
          id: item.attemptId,
          value: item.selfRating ? SELF_RATING_LEVEL[item.selfRating] : null,
          itemStyle: {
            color: 'var(--chart-3)',
            borderColor: 'var(--ui-surface-card)',
            borderWidth: 1,
          },
        })),
        lineStyle: { color: 'var(--chart-3)', type: 'dotted', width: 2 },
        z: 2,
      },
    ],
  };
  const fallbackItems = items.flatMap(item => [
    ...(item.score === undefined
      ? []
      : [
          {
            label: translateI18nText(
              'reviewPlan',
              'ui.legacy.growth.chart.seriesValue',
              '{{series}} · {{label}}',
              { series: TEXT.aiScore, label: item.label }
            ),
            value: item.score,
          },
        ]),
    ...(item.selfRating === undefined
      ? []
      : [
          {
            label: translateI18nText(
              'reviewPlan',
              'ui.legacy.growth.chart.seriesValue',
              '{{series}} · {{label}}',
              { series: TEXT.selfRating, label: item.label }
            ),
            value: SELF_RATING_LEVEL[item.selfRating],
          },
        ]),
  ]);

  return (
    <div
      className="min-w-0"
      data-card-growth-baseline={baselineScore}
      data-card-growth-trend
    >
      <ChartFrame
        ariaLabel={ariaLabel}
        fallbackItems={fallbackItems}
        height={height}
        option={option}
      />
      <p className="mt-1 text-[length:var(--ui-font-size-9px)] leading-4 text-[var(--ui-text-subtle)]">
        {TEXT.explanation}
      </p>
    </div>
  );
};
