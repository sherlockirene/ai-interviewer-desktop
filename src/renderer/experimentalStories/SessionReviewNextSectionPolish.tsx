// 中文：只为整轮复盘实验 Story 增加趋势聚焦与杠杆散点标注。
import { type EChartsCoreOption, getInstanceByDom } from 'echarts/core';
import { useEffect } from 'react';
import type { ReviewDimensionId } from 'renderer/application/domain/replay/scoring';
import {
  CANDIDATE_SESSION_DIMENSION_LABELS,
  CANDIDATE_SESSION_TREND_COLORS,
} from 'renderer/features/interview/ui/reviewInsights/CandidateSessionReviewPresentation';

interface ExperimentChartDatum {
  id?: string;
  name?: string;
  value?: unknown;
  itemStyle?: Record<string, unknown>;
  [key: string]: unknown;
}

interface ExperimentChartSeries {
  name?: string;
  data?: ExperimentChartDatum[];
  lineStyle?: Record<string, unknown>;
  [key: string]: unknown;
}

const getLeverageAxisMaximum = (series: readonly ExperimentChartSeries[]) => {
  const largestGap = series
    .flatMap(item => item.data ?? [])
    .reduce((maximum, item) => {
      const value = item.value;
      const scoreGap =
        Array.isArray(value) && typeof value[0] === 'number' ? value[0] : 0;
      return Math.max(maximum, scoreGap);
    }, 0);

  return Math.min(100, Math.max(50, Math.ceil(largestGap / 10) * 10 + 10));
};

const getLeverageWeightMaximum = (series: readonly ExperimentChartSeries[]) => {
  const largestWeight = series
    .flatMap(item => item.data ?? [])
    .reduce((maximum, item) => {
      const value = item.value;
      const weight =
        Array.isArray(value) && typeof value[1] === 'number' ? value[1] : 0;
      return Math.max(maximum, weight);
    }, 0);

  return Math.min(40, Math.max(20, Math.ceil(largestWeight / 5) * 5 + 5));
};

const LEVERAGE_LABEL_POSITIONS: Record<
  string,
  'top' | 'right' | 'bottom' | 'left'
> = {
  relevance: 'bottom',
  reliability: 'right',
  coverage: 'top',
  substantiation: 'right',
  clarity: 'left',
};

/** 中文：突出选中的趋势线，其他维度降为可比较但不抢视线的背景线。 */
export const buildTrendChartPolishPatch = (
  series: readonly ExperimentChartSeries[],
  activeSeriesName: string,
  totalScoreSeries?: ExperimentChartSeries
) => ({
  ...(totalScoreSeries ? { xAxis: { boundaryGap: true } } : {}),
  series: [
    ...series.map(item => {
      const active = item.name === activeSeriesName;
      return {
        ...item,
        lineStyle: {
          ...item.lineStyle,
          opacity: active ? 1 : 0.18,
          width: active ? 2.6 : 1,
        },
        data: item.data?.map(point => ({
          ...point,
          itemStyle: {
            ...point.itemStyle,
            opacity: active ? 1 : 0.24,
          },
        })),
      };
    }),
    ...(totalScoreSeries
      ? [
          {
            ...totalScoreSeries,
            type: 'bar',
            barGap: '-100%',
            barMaxWidth: 16,
            showBackground: false,
            label: { show: false },
            z: 0,
            data: totalScoreSeries.data?.map(point => ({
              ...point,
              value: Array.isArray(point.value) ? point.value[0] : point.value,
              itemStyle: {
                ...point.itemStyle,
                opacity: 1,
              },
            })),
          },
        ]
      : []),
  ],
});

/** 中文：仅标出当前选择题所在热力图行，不改变矩阵数值与色阶。 */
export const buildQuestionHeatmapPolishPatch = (
  data: readonly unknown[],
  selectedRowIndex: number,
  highlightColor: string,
  baseBorderColor: string
) => ({
  data: data.map(point => {
    const source =
      point && typeof point === 'object' && !Array.isArray(point)
        ? (point as Record<string, unknown>)
        : undefined;
    const value = Array.isArray(point) ? point : source?.value;
    const rowIndex = Array.isArray(value) ? value[1] : undefined;
    const itemStyle =
      source?.itemStyle && typeof source.itemStyle === 'object'
        ? (source.itemStyle as Record<string, unknown>)
        : {};

    return {
      ...(source ?? {}),
      value,
      itemStyle: {
        ...itemStyle,
        borderColor:
          rowIndex === selectedRowIndex ? highlightColor : baseBorderColor,
        borderWidth: rowIndex === selectedRowIndex ? 2.5 : 1,
      },
    };
  }),
});

/** 中文：保留二维杠杆含义，以直接标签、维度色和本轮范围减少解读成本。 */
export const buildLeverageChartPolishPatch = (
  series: readonly ExperimentChartSeries[],
  dimensionColors: Readonly<Record<string, string>>,
  labelColor: string
) => ({
  grid: { right: 76 },
  xAxis: { max: getLeverageAxisMaximum(series), interval: 10 },
  yAxis: { max: getLeverageWeightMaximum(series), interval: 5 },
  series: series.map(item => ({
    ...item,
    label: {
      show: true,
      position: 'right',
      formatter: '{b}',
      color: labelColor,
      fontSize: 11,
      distance: 6,
    },
    labelLayout: { hideOverlap: true, moveOverlap: 'shiftY' },
    data: item.data?.map(point => ({
      ...point,
      label: {
        position: point.id
          ? (LEVERAGE_LABEL_POSITIONS[point.id] ?? 'right')
          : 'right',
        distance: 6,
      },
      itemStyle: {
        ...point.itemStyle,
        color: point.id
          ? (dimensionColors[point.id] ?? point.itemStyle?.color)
          : point.itemStyle?.color,
      },
    })),
  })),
});

/** 中文：仅在新实验 Story 中通过 ECharts 实例局部增强，不改共享图表默认值。 */
export const SessionReviewNextSectionPolishEnhancer = () => {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(
      '[data-session-review-next-section-polished]'
    );
    const overview = root?.querySelector<HTMLElement>(
      '[data-session-report-overview]'
    );
    if (!root || !overview) return undefined;

    const chartPanels = Array.from(overview.children).filter(child =>
      child.hasAttribute('data-session-report-chart')
    );
    const trendFrame = chartPanels
      .at(-2)
      ?.querySelector<HTMLElement>('[data-chart-frame]');
    const leverageFrame = chartPanels
      .at(-1)
      ?.querySelector<HTMLElement>('[data-chart-frame]');
    const questionReport = root.querySelector<HTMLElement>(
      '[data-session-question-report]'
    );
    const questionChartFrames = Array.from(
      questionReport?.querySelectorAll<HTMLElement>(
        '[data-session-report-chart] [data-chart-frame]'
      ) ?? []
    );
    const totalScoreFrame = questionChartFrames[0];
    const heatmapFrame = questionChartFrames[1];
    if (
      !trendFrame ||
      !leverageFrame ||
      !questionReport ||
      !totalScoreFrame ||
      !heatmapFrame
    ) {
      return undefined;
    }

    const totalScorePanel = totalScoreFrame.closest<HTMLElement>(
      '[data-session-report-chart]'
    );
    const scoreTitle = totalScorePanel
      ?.querySelector('h4')
      ?.textContent?.trim();
    const scoreDescription = totalScorePanel
      ?.querySelector('[data-chart-description]')
      ?.textContent?.trim();
    const trendLegend = root.querySelector<HTMLElement>(
      '[data-trend-series-legend]'
    );
    let totalScoreLegend = trendLegend?.querySelector<HTMLElement>(
      '[data-session-total-score-legend]'
    );
    if (trendLegend && scoreTitle && !totalScoreLegend) {
      totalScoreLegend = document.createElement('span');
      totalScoreLegend.dataset.sessionTotalScoreLegend = '';
      totalScoreLegend.setAttribute('role', 'img');
      totalScoreLegend.setAttribute(
        'aria-label',
        [scoreTitle, scoreDescription].filter(Boolean).join('。')
      );
      totalScoreLegend.title = scoreDescription ?? scoreTitle;
      const swatch = document.createElement('span');
      swatch.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = scoreTitle;
      totalScoreLegend.append(swatch, label);
      trendLegend.append(totalScoreLegend);
    }

    const getDimensionColors = () => {
      const styles = window.getComputedStyle(root);
      return Object.fromEntries(
        Object.entries(CANDIDATE_SESSION_TREND_COLORS).map(([id, color]) => {
          const variableName = color.match(/^var\((--[^,)]+)/)?.[1];
          return [
            id,
            variableName
              ? styles.getPropertyValue(variableName).trim() || color
              : color,
          ];
        })
      );
    };

    const applyEnhancements = () => {
      const trendChart = getInstanceByDom(trendFrame);
      const totalScoreChart = getInstanceByDom(totalScoreFrame);
      const heatmapChart = getInstanceByDom(heatmapFrame);
      const selectedCardId = questionReport.querySelector<HTMLElement>(
        '[data-session-card-select][aria-pressed="true"]'
      )?.dataset.sessionCardSelect;

      if (trendChart) {
        const trendSeries =
          (
            trendChart.getOption() as unknown as {
              series?: ExperimentChartSeries[];
            }
          ).series?.filter(item => item.type !== 'bar') ?? [];
        const scoreChartSeries =
          (
            totalScoreChart?.getOption() as unknown as {
              series?: ExperimentChartSeries[];
            }
          )?.series ?? [];
        const totalScoreSource = scoreChartSeries.find(
          item => item.type === 'bar'
        );
        const trendLabels = new Map(
          (trendSeries[0]?.data ?? [])
            .filter(point => point.id && point.name)
            .map(point => [point.id as string, point.name as string])
        );
        const totalScoreSeries = totalScoreSource
          ? {
              ...totalScoreSource,
              name: scoreTitle ?? totalScoreSource.name,
              data: totalScoreSource.data?.map(point => ({
                ...point,
                name: point.id
                  ? (trendLabels.get(point.id) ?? point.name)
                  : point.name,
              })),
            }
          : undefined;
        const selectedId = root.querySelector<HTMLButtonElement>(
          '[data-trend-series-select][aria-pressed="true"]'
        )?.dataset.trendSeriesSelect as ReviewDimensionId | undefined;
        const selectedName = selectedId
          ? CANDIDATE_SESSION_DIMENSION_LABELS[selectedId]
          : '';
        trendChart.setOption(
          buildTrendChartPolishPatch(
            trendSeries,
            selectedName,
            totalScoreSeries
          ) as EChartsCoreOption
        );
      }

      if (heatmapChart) {
        const heatmapOption = heatmapChart.getOption() as unknown as {
          series?: ExperimentChartSeries[];
          yAxis?: Array<{ data?: string[] }>;
        };
        const heatmapSeries = heatmapOption.series ?? [];
        const heatmapRows = heatmapOption.yAxis?.[0]?.data?.length ?? 0;
        const questionTabs = Array.from(
          questionReport.querySelectorAll<HTMLButtonElement>(
            '[data-session-card-select]'
          )
        );
        const selectedRowIndex = questionTabs.findIndex(
          button => button.dataset.sessionCardSelect === selectedCardId
        );
        const palette = window.getComputedStyle(root);
        const highlightColor =
          palette.getPropertyValue('--ui-action').trim() || palette.color;
        const baseBorderColor =
          palette.getPropertyValue('--ui-surface-card').trim() || 'transparent';
        const desiredHeight = Math.max(218, Math.ceil(heatmapRows * 24 + 26));
        const frameContainer = heatmapFrame.parentElement;
        if (
          frameContainer &&
          frameContainer.style.height !== `${desiredHeight}px`
        ) {
          frameContainer.style.height = `${desiredHeight}px`;
          heatmapChart.resize();
        }

        if (heatmapSeries[0] && selectedRowIndex >= 0) {
          heatmapChart.setOption({
            series: [
              {
                ...heatmapSeries[0],
                data: buildQuestionHeatmapPolishPatch(
                  heatmapSeries[0].data ?? [],
                  selectedRowIndex,
                  highlightColor,
                  baseBorderColor
                ).data,
              },
            ],
          } as EChartsCoreOption);
        }

        const selectedTab = questionTabs[selectedRowIndex];
        const selector = selectedTab?.parentElement;
        if (selectedTab && selector) {
          const selectedBounds = selectedTab.getBoundingClientRect();
          const selectorBounds = selector.getBoundingClientRect();
          if (
            selectedBounds.left < selectorBounds.left ||
            selectedBounds.right > selectorBounds.right
          ) {
            selectedTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          }
        }
      }

      const leverageChart = getInstanceByDom(leverageFrame);
      if (leverageChart) {
        const leverageSeries =
          (
            leverageChart.getOption() as unknown as {
              series?: ExperimentChartSeries[];
            }
          ).series ?? [];
        const labelColor =
          window
            .getComputedStyle(root)
            .getPropertyValue('--ui-text-secondary')
            .trim() || window.getComputedStyle(root).color;
        leverageChart.setOption(
          buildLeverageChartPolishPatch(
            leverageSeries,
            getDimensionColors(),
            labelColor
          ) as EChartsCoreOption
        );
      }
    };

    let scheduledFrame = 0;
    const scheduleEnhancements = () => {
      window.cancelAnimationFrame(scheduledFrame);
      scheduledFrame = window.requestAnimationFrame(applyEnhancements);
    };
    applyEnhancements();

    const observer = new MutationObserver(scheduleEnhancements);
    const observed = new Set<HTMLElement>();
    for (const frame of [
      trendFrame,
      leverageFrame,
      totalScoreFrame,
      heatmapFrame,
    ]) {
      for (
        let ancestor: HTMLElement | null = frame;
        ancestor;
        ancestor = ancestor.parentElement
      ) {
        if (observed.has(ancestor)) continue;
        observed.add(ancestor);
        observer.observe(ancestor, {
          attributes: true,
          attributeFilter: [
            'class',
            'style',
            'data-theme-mode',
            'data-theme-accent',
            'data-ui-theme',
          ],
        });
      }
    }
    const legend = root.querySelector('[data-trend-series-legend]');
    if (legend) {
      observer.observe(legend, {
        attributes: true,
        attributeFilter: ['aria-pressed'],
        subtree: true,
      });
    }
    const questionSelector = questionReport.querySelector(
      '[data-session-card-select]'
    )?.parentElement;
    if (questionSelector) {
      observer.observe(questionSelector, {
        attributes: true,
        attributeFilter: ['aria-pressed'],
        subtree: true,
      });
    }

    return () => {
      window.cancelAnimationFrame(scheduledFrame);
      observer.disconnect();
    };
  }, []);

  return null;
};
