// 双变量改进机会散点图 Primitive。
import type { EChartsCoreOption } from 'echarts/core';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ChartFrame } from './ChartFrame';
import type { LeverageChartItem } from './chartTypes';
import { getScoreColor } from './scoreSemantics';

const LEVERAGE_AXIS_STYLE = {
  axisLabel: { color: 'var(--ui-text-subtle)', fontSize: 9 },
  axisLine: { lineStyle: { color: 'var(--ui-border)' } },
  axisTick: { show: false },
  nameTextStyle: { color: 'var(--ui-text-subtle)', fontSize: 9 },
  splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
};

/** ImprovementLeverageChart 的通用展示参数。 */
export interface ImprovementLeverageChartProps {
  /** 图表的可访问说明。 */
  ariaLabel: string;
  /** 已由业务侧计算机会值的散点。 */
  items: LeverageChartItem[];
  /** 点击散点后返回其稳定 ID。 */
  onSelect?: (id: string) => void;
  /** 固定占位高度，或 100% 填满父级分配的画布。 */
  height?: number | string;
  /** 直接标注名称并按现有数据收紧坐标。 */
  presentation?: 'default' | 'labeled';
  /** 与报告其他图表保持一致的维度颜色。 */
  itemColors?: Record<string, string>;
  /** 悬浮提示中机会值的语义标签；面试官评分使用“加权差值”。 */
  opportunityTooltipLabel?: string;
}

/** 改进杠杆散点悬浮项的最小数据结构。 */
interface ImprovementLeverageTooltipParam {
  /** 当前维度名称及缺口、权重、理论空间。 */
  data?: { name?: string; value?: [number, number, number] };
}

/** 展示分数缺口与维度权重的关系。 */
export const ImprovementLeverageChart: React.FC<
  ImprovementLeverageChartProps
> = ({
  ariaLabel,
  items,
  onSelect,
  height = 112,
  presentation = 'default',
  itemColors,
  opportunityTooltipLabel,
}) => {
  const { t } = useTranslation('interview');
  const scoreGapLabel = t('reviewInsights.singleCard.overview.scoreGapAxis');
  const dimensionWeightLabel = t(
    'reviewInsights.singleCard.overview.dimensionWeightAxis'
  );
  const resolvedOpportunityTooltipLabel =
    opportunityTooltipLabel ??
    t('reviewInsights.singleCard.overview.candidateOpportunityTooltip');
  const labeled = presentation === 'labeled';
  const labelPositions: Record<string, 'top' | 'bottom' | 'left' | 'right'> = {
    relevance: 'bottom',
    reliability: 'right',
    coverage: 'top',
    substantiation: 'right',
    clarity: 'left',
  };
  const option = React.useMemo<EChartsCoreOption>(
    () => ({
      animationDuration: 200,
      aria: { enabled: true },
      grid: { top: 12, right: labeled ? 76 : 12, bottom: 24, left: 32 },
      xAxis: {
        ...LEVERAGE_AXIS_STYLE,
        type: 'value',
        name: scoreGapLabel,
        min: 0,
        max: labeled
          ? Math.min(
              100,
              Math.max(
                50,
                Math.ceil(
                  Math.max(0, ...items.map(item => item.scoreGap)) / 10
                ) *
                  10 +
                  10
              )
            )
          : 100,
        ...(labeled ? { interval: 10 } : {}),
      },
      yAxis: {
        ...LEVERAGE_AXIS_STYLE,
        type: 'value',
        name: dimensionWeightLabel,
        min: 0,
        max: labeled
          ? Math.min(
              40,
              Math.max(
                20,
                Math.ceil(Math.max(0, ...items.map(item => item.weight)) / 5) *
                  5 +
                  5
              )
            )
          : 30,
        ...(labeled ? { interval: 5 } : {}),
      },
      series: [
        {
          type: 'scatter',
          ...(labeled
            ? {
                label: {
                  show: true,
                  position: 'right',
                  formatter: '{b}',
                  color: 'var(--ui-text-secondary)',
                  fontSize: 11,
                  distance: 6,
                },
                labelLayout: { hideOverlap: true, moveOverlap: 'shiftY' },
              }
            : {}),
          data: items.map(item => ({
            id: item.id,
            name: item.label,
            value: [item.scoreGap, item.weight, item.opportunity],
            ...(labeled
              ? { label: { position: labelPositions[item.id] ?? 'right' } }
              : {}),
            itemStyle: {
              color:
                itemColors?.[item.id] ??
                getScoreColor(item.score ?? 100 - item.scoreGap),
            },
          })),
          symbolSize: 12,
          emphasis: { scale: 1.2 },
        },
      ],
      tooltip: {
        trigger: 'item',
        confine: true,
        formatter: (params: ImprovementLeverageTooltipParam) => {
          const [scoreGap = 0, weight = 0, opportunity = 0] =
            params.data?.value ?? [];
          return [
            params.data?.name ?? '',
            `${scoreGapLabel}  ${Number(scoreGap.toFixed(1))}`,
            `${dimensionWeightLabel}  ${Number(weight.toFixed(1))}%`,
            `${resolvedOpportunityTooltipLabel}  ${Number(
              opportunity.toFixed(1)
            )}`,
          ]
            .filter(Boolean)
            .join('\n');
        },
      },
    }),
    [
      items,
      labeled,
      itemColors,
      scoreGapLabel,
      dimensionWeightLabel,
      resolvedOpportunityTooltipLabel,
    ]
  );
  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      fallbackItems={items.map(item => ({
        label: item.label,
        value: item.opportunity,
      }))}
      height={height}
      className={height === '100%' ? 'h-full min-h-0' : ''}
      onDataSelect={onSelect}
      option={option}
    />
  );
};
