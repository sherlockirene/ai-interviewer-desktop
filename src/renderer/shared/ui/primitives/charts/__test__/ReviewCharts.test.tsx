// 通用复盘图表的数据映射与降级文本测试。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import i18n from 'i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const chartInstance = {
  dispose: vi.fn(),
  off: vi.fn(),
  on: vi.fn(),
  resize: vi.fn(),
  setOption: vi.fn(),
};

vi.mock('echarts/core', () => ({
  init: vi.fn(() => chartInstance),
  use: vi.fn(),
}));

import {
  DecisionDistributionChart,
  DimensionHeatmap,
  ImprovementLeverageChart,
  IntervalGaugeChart,
  PairedValueBarChart,
  RadarScoreChart,
  ScoreBarChart,
  ScoreBandChart,
  ScoreGaugeChart,
  ScoreRingChart,
  SignalBalanceChart,
  SignalDistributionChart,
  WeightedContributionChart,
} from '../index';
import * as reviewCharts from '../index';

const roots: ReturnType<typeof createRoot>[] = [];
beforeEach(() => {
  // 此文件验证图形配置；视口逐帧行为在 ChartFrame.viewport 中验证。
  vi.stubGlobal('requestAnimationFrame', undefined);
});

/** 挂载任意共享图表，返回可断言的 DOM 容器。 */
const renderChart = (element: React.ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
  chartInstance.setOption.mockReset();
  chartInstance.off.mockReset();
  chartInstance.on.mockReset();
  vi.unstubAllGlobals();
});

describe('review chart primitives', () => {
  it('贡献数据未变时复用配置，不因无关父级更新而重绘', () => {
    const items = [{ id: 'relevance', label: '切题度', value: 12, maxValue: 15 }];
    renderChart(<WeightedContributionChart ariaLabel="贡献" items={items} />);
    chartInstance.setOption.mockClear();
    act(() => roots.at(-1)?.render(<WeightedContributionChart ariaLabel="贡献新标题" items={items} />));
    expect(chartInstance.setOption).not.toHaveBeenCalled();
  });
  it('FSRS 阶段迁移使用无权重的关系图，并保留文字降级内容', () => {
    const MemoryTransitionGraphChart = (
      reviewCharts as typeof reviewCharts & {
        MemoryTransitionGraphChart?: React.ComponentType<{
          ariaLabel: string;
          beforeLabel: string;
          beforeState: string;
          afterLabel: string;
          afterState: string;
        }>;
      }
    ).MemoryTransitionGraphChart;
    expect(MemoryTransitionGraphChart).toBeTypeOf('function');
    if (!MemoryTransitionGraphChart) return;

    const container = renderChart(
      <MemoryTransitionGraphChart
        ariaLabel="FSRS 阶段变化：学习阶段到复习阶段"
        beforeLabel="复习前"
        beforeState="学习阶段"
        afterLabel="复习后"
        afterState="复习阶段"
      />
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    const series = option.series[0];

    expect(container.textContent).toContain('学习阶段');
    expect(container.textContent).toContain('复习阶段');
    expect(series).toMatchObject({
      type: 'graph',
      layout: 'none',
      left: 52,
      right: 52,
      edgeSymbol: ['none', 'none'],
      edgeLabel: expect.objectContaining({
        show: true,
        formatter: '›',
        position: 'middle',
      }),
      data: [
        expect.objectContaining({
          id: 'before',
          name: '复习前\n学习阶段',
          x: 69,
          symbolSize: [104, 52],
          label: expect.objectContaining({
            formatter: '{meta|复习前}\n{stage|学习阶段}',
            rich: expect.objectContaining({
              meta: expect.objectContaining({ fontSize: 9 }),
              stage: expect.objectContaining({ fontSize: 12, fontWeight: 700 }),
            }),
          }),
        }),
        expect.objectContaining({
          id: 'after',
          name: '复习后\n复习阶段',
          x: 179,
          symbolSize: [104, 52],
          label: expect.objectContaining({
            formatter: '{meta|复习后}\n{stage|复习阶段}',
            rich: expect.objectContaining({
              meta: expect.objectContaining({ fontSize: 9 }),
              stage: expect.objectContaining({ fontSize: 12, fontWeight: 700 }),
            }),
          }),
        }),
      ],
      links: [
        {
          source: 'before',
          target: 'after',
          symbol: ['none', 'none'],
        },
      ],
    });
    expect(series.data.every((node: { value?: unknown }) => node.value === undefined))
      .toBe(true);
  });

  it('复习日期在真实月份日历中标记完成日和下次复习日', () => {
    const ReviewDateCalendarChart = (
      reviewCharts as typeof reviewCharts & {
        ReviewDateCalendarChart?: React.ComponentType<{
          ariaLabel: string;
          completedAtLabel: string;
          completedAtTimestamp: number;
          completedLabel: string;
          nextReviewLabel: string;
          nextReviewAtTimestamp: number;
          nextLabel: string;
        }>;
      }
    ).ReviewDateCalendarChart;
    expect(ReviewDateCalendarChart).toBeTypeOf('function');
    if (!ReviewDateCalendarChart) return;

    const completedAtTimestamp = Date.UTC(2025, 6, 23, 10, 20);
    const nextReviewAtTimestamp = Date.UTC(2025, 6, 25, 10, 20);
    const container = renderChart(
      <ReviewDateCalendarChart
        ariaLabel="本次复习 7 月 23 日 10:20；下次复习 7 月 25 日 10:20"
        completedAtLabel="7 月 23 日 10:20"
        completedAtTimestamp={completedAtTimestamp}
        completedLabel="本次完成"
        nextLabel="下次复习"
        nextReviewAtTimestamp={nextReviewAtTimestamp}
        nextReviewLabel="7 月 25 日 10:20"
      />
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];

    expect(container.querySelector('[data-review-date-calendar-chart]')).toBeTruthy();
    expect(option.calendar).toHaveLength(1);
    expect(option.calendar[0]).toMatchObject({
      range: '2025-07',
      orient: 'vertical',
      cellSize: [32, 20],
      dayLabel: { show: true, firstDay: 1 },
      monthLabel: { show: false },
    });
    expect(container.querySelector('[data-calendar-month-labels]')?.textContent)
      .toContain('2025.07');
    expect(option.series).toHaveLength(2);
    expect(option.series[0]).toMatchObject({
      id: 'calendar-day-labels-0',
      type: 'scatter',
      coordinateSystem: 'calendar',
      data: expect.arrayContaining([
        expect.objectContaining({
          name: '1',
          value: ['2025-07-01', 0],
          label: expect.objectContaining({ show: true, formatter: '1' }),
        }),
        expect.objectContaining({
          name: '31',
          value: ['2025-07-31', 0],
          label: expect.objectContaining({ show: true, formatter: '31' }),
        }),
      ]),
    });
    expect(option.series[0].data).toHaveLength(31);
    expect(option.series[0].label.fontSize).toBe(10);
    expect(option.series[1]).toMatchObject({
      id: 'calendar-events-0',
      type: 'scatter',
      coordinateSystem: 'calendar',
      data: [
        expect.objectContaining({
          name: '本次完成',
          value: ['2025-07-23', 1],
        }),
        expect.objectContaining({
          name: '下次复习',
          value: ['2025-07-25', 1],
        }),
      ],
    });
    expect(option.series[1].symbol).toBe('circle');
    expect(option.series[1].symbolSize).toBe(17);
    expect(option.series[1].data[0].itemStyle.color).toBe('var(--ui-status-info)');
    expect(option.series[1].data[1].itemStyle.color).toBe(
      'var(--ui-status-success)'
    );
    expect(container.textContent).toContain('7 月 23 日 10:20');
    expect(container.textContent).toContain('7 月 25 日 10:20');
  });

  it('跨月排期分别标记两个真实月份，不展开整段空白日期', () => {
    const ReviewDateCalendarChart = (
      reviewCharts as typeof reviewCharts & {
        ReviewDateCalendarChart?: React.ComponentType<{
          ariaLabel: string;
          completedAtLabel: string;
          completedAtTimestamp: number;
          completedLabel: string;
          nextReviewLabel: string;
          nextReviewAtTimestamp: number;
          nextLabel: string;
        }>;
      }
    ).ReviewDateCalendarChart;
    expect(ReviewDateCalendarChart).toBeTypeOf('function');
    if (!ReviewDateCalendarChart) return;

    renderChart(
      <ReviewDateCalendarChart
        ariaLabel="本次复习 7 月 30 日 10:20；下次复习 8 月 2 日 10:20"
        completedAtLabel="7 月 30 日 10:20"
        completedAtTimestamp={Date.UTC(2025, 6, 30, 10, 20)}
        completedLabel="本次完成"
        nextLabel="下次复习"
        nextReviewAtTimestamp={Date.UTC(2025, 7, 2, 10, 20)}
        nextReviewLabel="8 月 2 日 10:20"
      />
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];

    expect(option.calendar.map((calendar: { range: string }) => calendar.range))
      .toEqual(['2025-07', '2025-08']);
    expect(option.calendar.map((calendar: { orient: string }) => calendar.orient))
      .toEqual(['vertical', 'vertical']);
    expect(option.series.map((series: { calendarIndex: number }) => series.calendarIndex))
      .toEqual([0, 0, 1, 1]);
  });

  it('同一天的复习和排期共用一个日期标记', () => {
    const ReviewDateCalendarChart = (
      reviewCharts as typeof reviewCharts & {
        ReviewDateCalendarChart?: React.ComponentType<{
          ariaLabel: string;
          completedAtLabel: string;
          completedAtTimestamp: number;
          completedLabel: string;
          nextReviewLabel: string;
          nextReviewAtTimestamp: number;
          nextLabel: string;
        }>;
      }
    ).ReviewDateCalendarChart;
    expect(ReviewDateCalendarChart).toBeTypeOf('function');
    if (!ReviewDateCalendarChart) return;

    renderChart(
      <ReviewDateCalendarChart
        ariaLabel="本次复习和下次复习在同一天"
        completedAtLabel="7 月 23 日 09:00"
        completedAtTimestamp={Date.UTC(2025, 6, 23, 9)}
        completedLabel="本次完成"
        nextLabel="下次复习"
        nextReviewAtTimestamp={Date.UTC(2025, 6, 23, 10)}
        nextReviewLabel="7 月 23 日 16:00"
      />
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    const eventSeries = option.series.find(
      (series: { id: string }) => series.id === 'calendar-events-0'
    );

    expect(eventSeries.data).toHaveLength(1);
    expect(eventSeries.data[0]).toMatchObject({
      name: '本次完成 / 下次复习',
      value: ['2025-07-23', 1],
    });
  });

  it('前后对比柱图保留两个原始值和各自标签', () => {
    const container = renderChart(
      <PairedValueBarChart
        afterLabel="复习后"
        afterValue={2.5}
        afterValueLabel="2.5 天"
        ariaLabel="稳定性前后对比"
        beforeLabel="复习前"
        beforeValue={1.5}
        beforeValueLabel="1.5 天"
        maxValue={5}
      />
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];

    expect(container.querySelector('[data-paired-value-bar-chart]')).toBeTruthy();
    expect(option.series[0]).toMatchObject({
      type: 'bar',
      barWidth: 28,
      data: [
        { value: 1.5, display: '1.5 天' },
        { value: 2.5, display: '2.5 天' },
      ],
    });
    expect(option.xAxis.data).toEqual(['复习前', '复习后']);
    expect(option.yAxis.max).toBe(5);
  });

  it('间隔环使用真实天数，并显式给出可读的数值范围', () => {
    const container = renderChart(
      <IntervalGaugeChart ariaLabel="下次复习间隔 2 天" maxValue={7} value={2} />
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];

    expect(container.querySelector('[data-interval-gauge-chart]')).toBeTruthy();
    expect(option.series[0]).toMatchObject({
      type: 'pie',
      radius: ['61%', '76%'],
      data: [
        { id: 'interval', value: 2 },
        { id: 'remaining', value: 5 },
      ],
    });
  });

  it('单分数使用紧凑半圆仪表盘而不是嵌套得分环', () => {
    const container = renderChart(
      <ScoreGaugeChart
        ariaLabel="最近一次 AI 评分"
        label="AI 评分"
        value={78}
      />
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];

    expect(container.querySelector('[data-score-gauge]')).toBeTruthy();
    expect(option.series).toHaveLength(1);
    expect(option.series[0]).toMatchObject({
      type: 'gauge',
      startAngle: 200,
      endAngle: -20,
      pointer: { show: false },
      anchor: { show: false },
      data: [{ id: 'score', name: 'AI 评分', value: 78 }],
    });
  });

  it('前后段哑铃图同时展示两段均分、变化方向和自然语言图例', () => {
    const StageComparisonChart = (
      reviewCharts as typeof reviewCharts & {
        StageComparisonChart?: React.ComponentType<{
          ariaLabel: string;
          beforeLabel: string;
          afterLabel: string;
          changeLabel?: string;
          items: Array<{
            id: string;
            label: string;
            before: number;
            after: number;
          }>;
          onSelect?: (id: string) => void;
        }>;
      }
    ).StageComparisonChart;
    expect(StageComparisonChart).toBeTypeOf('function');
    if (!StageComparisonChart) return;
    const onSelect = vi.fn();
    const container = renderChart(
      <StageComparisonChart
        afterLabel="后半段均分"
        ariaLabel="本轮前后段五维变化"
        beforeLabel="前半段均分"
        changeLabel="本轮变化"
        items={[
          { id: 'relevance', label: '切题度', before: 73, after: 86 },
          { id: 'reliability', label: '可靠性', before: 71, after: 81 },
        ]}
        onSelect={onSelect}
      />
    );

    expect(container.textContent).toContain('切题度73 → 86+13');
    expect(container.textContent).toContain('可靠性71 → 81+10');
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.legend.data).toEqual(['前半段均分', '后半段均分']);
    expect(option.series.map((item: { type: string }) => item.type)).toEqual([
      'custom',
      'scatter',
      'scatter',
    ]);
    expect(option.series[2].data[0]).toMatchObject({
      id: 'relevance',
      value: [86, '切题度'],
      change: 13,
    });
    expect(option.tooltip.trigger).toBe('axis');
    expect(
      option.tooltip.formatter([
        { data: [73, '切题度', 86] },
        {
          data: {
            name: '切题度',
            before: 73,
            after: 86,
            change: 13,
          },
        },
      ])
    ).toContain('本轮变化  +13');

    const clickHandler = chartInstance.on.mock.calls.find(
      call => call[0] === 'click'
    )?.[1];
    clickHandler?.({ data: { id: 'reliability' } });
    expect(onSelect).toHaveBeenCalledWith('reliability');
  });

  it('逐题趋势图展示精确分数、语义色和当前题选择', () => {
    const SessionTrendChart = (
      reviewCharts as typeof reviewCharts & {
        SessionTrendChart?: React.ComponentType<{
          activeItemId?: string;
          ariaLabel: string;
          items: Array<{ id: string; label: string; value: number }>;
          onSelect?: (id: string) => void;
          seriesLabel: string;
        }>;
      }
    ).SessionTrendChart;
    expect(SessionTrendChart).toBeTypeOf('function');
    if (!SessionTrendChart) return;
    const onSelect = vi.fn();
    const container = renderChart(
      <SessionTrendChart
        activeItemId="card-2"
        ariaLabel="逐题总分趋势"
        items={[
          { id: 'card-1', label: '第 1 题', value: 55 },
          { id: 'card-2', label: '第 2 题', value: 70 },
          { id: 'card-3', label: '第 3 题', value: 82 },
          { id: 'card-4', label: '第 4 题', value: 95 },
        ]}
        onSelect={onSelect}
        seriesLabel="综合分"
      />
    );

    expect(container.textContent).toContain('第 1 题55');
    expect(container.textContent).toContain('第 4 题95');
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series[0]).toMatchObject({
      name: '综合分',
      type: 'line',
      smooth: false,
    });
    expect(option.series[0].data).toEqual([
      expect.objectContaining({
        id: 'card-1',
        itemStyle: expect.objectContaining({ color: 'var(--ui-status-error)' }),
      }),
      expect.objectContaining({
        id: 'card-2',
        itemStyle: expect.objectContaining({ color: 'var(--ui-status-warning)' }),
      }),
      expect.objectContaining({
        id: 'card-3',
        itemStyle: expect.objectContaining({ color: 'var(--ui-status-info)' }),
      }),
      expect.objectContaining({
        id: 'card-4',
        itemStyle: expect.objectContaining({ color: 'var(--ui-status-success)' }),
      }),
    ]);
    expect(option.series[0].data[1].symbolSize).toBeGreaterThan(
      option.series[0].data[0].symbolSize
    );

    const clickHandler = chartInstance.on.mock.calls.find(
      call => call[0] === 'click'
    )?.[1];
    clickHandler?.({ data: { id: 'card-3', value: 82 } });
    expect(onSelect).toHaveBeenCalledWith('card-3');
  });

  it('逐题趋势图同时展示多维序列并由本地图例切换当前关注', () => {
    const SessionTrendChart = (
      reviewCharts as typeof reviewCharts & {
        SessionTrendChart?: React.ComponentType<{
          activeItemId?: string;
          activeSeriesId?: string;
          ariaLabel: string;
          items: Array<{ id: string; label: string; value: number }>;
          onSeriesSelect?: (id: string) => void;
          series: Array<{
            id: string;
            label: string;
            color: string;
            items: Array<{ id: string; label: string; value: number }>;
          }>;
          seriesLabel: string;
        }>;
      }
    ).SessionTrendChart;
    expect(SessionTrendChart).toBeTypeOf('function');
    if (!SessionTrendChart) return;
    const onSeriesSelect = vi.fn();
    const relevanceItems = [
      { id: 'card-1', label: 'Q1', value: 65 },
      { id: 'card-2', label: 'Q2', value: 80 },
    ];
    const clarityItems = [
      { id: 'card-1', label: 'Q1', value: 70 },
      { id: 'card-2', label: 'Q2', value: 85 },
    ];
    const container = renderChart(
      <SessionTrendChart
        activeItemId="card-2"
        activeSeriesId="relevance"
        ariaLabel="整轮五维逐题趋势"
        items={relevanceItems}
        onSeriesSelect={onSeriesSelect}
        series={[
          {
            id: 'relevance',
            label: '切题度',
            color: '#38bdf8',
            items: relevanceItems,
          },
          {
            id: 'clarity',
            label: '清晰度',
            color: '#fb7185',
            items: clarityItems,
          },
        ]}
        seriesLabel="切题度"
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series).toHaveLength(2);
    expect(option.series[0]).toMatchObject({
      name: '切题度',
      lineStyle: { color: '#38bdf8', opacity: 1, width: 3 },
    });
    expect(option.series[1]).toMatchObject({
      name: '清晰度',
      lineStyle: { color: '#fb7185', opacity: 0.38, width: 1.5 },
    });
    expect(option.tooltip.trigger).toBe('axis');
    const selectors = container.querySelectorAll(
      '[data-trend-series-select]'
    );
    expect(selectors).toHaveLength(2);
    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-trend-series-select="clarity"]'
        )
        ?.click()
    );
    expect(onSeriesSelect).toHaveBeenCalledWith('clarity');
  });

  it('雷达图输出五维标签与分值替代文本', () => {
    const container = renderChart(
      <RadarScoreChart
        ariaLabel="回答质量雷达图"
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
          { id: 'coverage', label: '完整度', value: 70, max: 100 },
          { id: 'substantiation', label: '说服力', value: 65, max: 100 },
          { id: 'clarity', label: '清晰度', value: 85, max: 100 },
        ]}
      />
    );

    expect(container.textContent).toContain('切题度80');
    expect(container.textContent).toContain('清晰度85');
    expect(chartInstance.setOption).toHaveBeenCalledWith(
      expect.objectContaining({ animationDuration: 220 }),
      expect.anything()
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.radar.splitLine.lineStyle.color).toBe('var(--ui-chart-grid)');
  });

  it('单题复盘雷达可仅强调最外层边界并保留评分轮廓泛光', () => {
    renderChart(
      <RadarScoreChart
        ariaLabel="单题复盘能力雷达图"
        emphasizeOuterBoundary
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
          { id: 'coverage', label: '完整度', value: 70, max: 100 },
          { id: 'substantiation', label: '说服力', value: 65, max: 100 },
          { id: 'clarity', label: '清晰度', value: 85, max: 100 },
        ]}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.radar.splitLine.lineStyle.color).toEqual([
      'var(--ui-chart-grid)',
      'var(--ui-chart-grid)',
      'var(--ui-chart-grid)',
      'var(--ui-chart-grid)',
      'var(--ui-review-area-single-border)',
    ]);
    expect(option.series[0].lineStyle).toMatchObject({
      shadowBlur: 7,
      shadowColor: 'var(--ui-status-info)',
      width: 2,
    });
  });

  it('紧凑交互雷达让五个轴标签沿图形对称环绕', () => {
    const container = renderChart(
      <RadarScoreChart
        activeItemId="relevance"
        ariaLabel="紧凑单题复盘能力雷达图"
        layout="compact"
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
          { id: 'coverage', label: '完整度', value: 70, max: 100 },
          { id: 'substantiation', label: '说服力', value: 65, max: 100 },
          { id: 'clarity', label: '清晰度', value: 85, max: 100 },
        ]}
        onSelect={vi.fn()}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    const axisControls = container.querySelector('[data-radar-axis-controls]');
    const axes = Array.from(
      axisControls?.querySelectorAll<HTMLButtonElement>(
        '[data-radar-axis-select]'
      ) ?? []
    );
    const firstAxis = axes[0];

    expect(option.radar.center).toEqual(['50%', '50%']);
    expect(option.radar.radius).toBe('72%');
    expect(axisControls?.className).toContain('inset-0');
    expect(firstAxis?.style.top).toBe('4.75%');
    expect(firstAxis?.style.left).toBe('50%');
    expect(axes).toHaveLength(5);
    expect(axes[0]?.style.left).toBe('50%');
    expect(axes[0]?.style.top).toBe('4.75%');
    expect(axes[1]?.style.left).toBe('85.7%');
    expect(axes[1]?.style.top).toBe('38.9%');
    expect(axes[2]?.style.left).toBe('65%');
    expect(axes[2]?.style.top).toBe('88.4%');
    expect(axes[3]?.style.left).toBe('35%');
    expect(axes[3]?.style.top).toBe('88.4%');
    expect(axes[4]?.style.left).toBe('14.3%');
    expect(axes[4]?.style.top).toBe('38.9%');
  });

  it('窄版雷达允许按可用宽度收紧半径，避免对称轴标签溢出', () => {
    const container = renderChart(
      <RadarScoreChart
        ariaLabel="窄版单题复盘能力雷达图"
        compactRadius={50}
        layout="compact"
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
          { id: 'coverage', label: '完整度', value: 70, max: 100 },
          { id: 'substantiation', label: '说服力', value: 65, max: 100 },
          { id: 'clarity', label: '清晰度', value: 85, max: 100 },
        ]}
        onSelect={vi.fn()}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.radar.radius).toBe('50%');
  });

  it('雷达图支持四分位边界和前后两组轮廓而不堆叠逐题曲线', () => {
    const ProfessionalRadar = RadarScoreChart as React.ComponentType<{
      /** 图表的可访问说明。 */ ariaLabel: string;
      /** 当前主轮廓。 */ items: Array<{
        id: string;
        label: string;
        value: number;
        max: number;
        suffix?: string;
      }>;
      /** 主轮廓名称。 */ primarySeriesLabel?: string;
      /** 雷达中心的关键指标。 */ centerMetric?: {
        label: string;
        value: number;
        detail?: string;
        toneValue?: number;
      };
      /** 可选四分位范围。 */ rangeItems?: Array<{
        id: string;
        lower: number;
        upper: number;
      }>;
      /** 四分位边界的自然语言图例。 */ rangeLabels?: {
        lower: string;
        upper: string;
      };
      /** 可选对比轮廓。 */ comparisonSeries?: {
        label: string;
        items: Array<{ id: string; value: number }>;
      };
    }>;
    renderChart(
      <ProfessionalRadar
        ariaLabel="能力稳定性"
        centerMetric={{
          detail: '表现良好',
          label: '综合分',
          toneValue: 75,
          value: 75,
        }}
        items={[
          {
            id: 'relevance',
            label: '切题度',
            value: 91,
            max: 100,
            suffix: '最大波动 4',
          },
          { id: 'reliability', label: '可靠性', value: 76, max: 100, suffix: '波动 7' },
        ]}
        primarySeriesLabel="整轮均值"
        rangeLabels={{
          lower: '多数回答低位（P25）',
          upper: '多数回答高位（P75）',
        }}
        rangeItems={[
          { id: 'relevance', lower: 73.75, upper: 85 },
          { id: 'reliability', lower: 75, upper: 80 },
        ]}
      />
    );

    const rangeOption = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(rangeOption.radar.axisName.formatter('relevance')).toBe(
      '{label|切题度} {strong|91}\n{suffix|最大波动 4}'
    );
    expect(rangeOption.radar.axisName.align).toBe('center');
    expect(rangeOption.radar.axisName.rich.suffix.align).toBe('center');
    expect(rangeOption.legend.data).toEqual([
      '多数回答低位（P25）',
      '多数回答高位（P75）',
      '整轮均值',
    ]);
    expect(rangeOption.legend).toMatchObject({
      orient: 'vertical',
      right: 4,
      selectedMode: false,
      top: 4,
    });
    expect(rangeOption.radar).toMatchObject({
      center: ['50%', '52%'],
      radius: '72%',
    });
    expect(rangeOption.series).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: '多数回答低位（P25）',
          itemStyle: expect.objectContaining({ color: 'var(--ui-text-subtle)' }),
          lineStyle: expect.objectContaining({ color: 'var(--ui-text-subtle)' }),
          data: [expect.objectContaining({ value: [73.75, 75] })],
        }),
        expect.objectContaining({
          name: '多数回答高位（P75）',
          itemStyle: expect.objectContaining({ color: 'var(--chart-3)' }),
          lineStyle: expect.objectContaining({ color: 'var(--chart-3)' }),
          data: [expect.objectContaining({ value: [85, 80] })],
        }),
        expect.objectContaining({
          name: '整轮均值',
          itemStyle: expect.objectContaining({ color: 'var(--ui-status-info)' }),
          lineStyle: expect.objectContaining({ color: 'var(--ui-status-info)' }),
        }),
      ])
    );
    expect(rangeOption.series).toHaveLength(3);
    expect(rangeOption.graphic).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          style: expect.objectContaining({ text: '综合分' }),
        }),
        expect.objectContaining({
          style: expect.objectContaining({ text: '75' }),
        }),
        expect.objectContaining({
          style: expect.objectContaining({ text: '表现良好' }),
        }),
      ])
    );

    renderChart(
      <ProfessionalRadar
        ariaLabel="能力前后变化"
        comparisonSeries={{
          label: '前半轮',
          items: [
            { id: 'relevance', value: 73 },
            { id: 'reliability', value: 71 },
          ],
        }}
        items={[
          { id: 'relevance', label: '切题度', value: 86, max: 100, suffix: '+13' },
          { id: 'reliability', label: '可靠性', value: 81, max: 100, suffix: '+10' },
        ]}
        primarySeriesLabel="后半轮"
      />
    );

    const comparisonOption = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(comparisonOption.series).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: '前半轮' }),
        expect.objectContaining({ name: '后半轮' }),
      ])
    );
    expect(comparisonOption.series).toHaveLength(2);
  });

  it('雷达对比轮廓缺少维度时不补零制造骤降', () => {
    const ComparativeRadar = RadarScoreChart as React.ComponentType<{
      /** 图表的可访问说明。 */ ariaLabel: string;
      /** 完整主轮廓。 */ items: Array<{
        id: string;
        label: string;
        value: number;
        max: number;
      }>;
      /** 可能不完整的对比轮廓。 */ comparisonSeries?: {
        label: string;
        items: Array<{ id: string; value: number }>;
      };
    }>;
    renderChart(
      <ComparativeRadar
        ariaLabel="不完整能力对比"
        comparisonSeries={{
          label: '前半轮',
          items: [{ id: 'relevance', value: 70 }],
        }}
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
        ]}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series).toHaveLength(1);
    expect(option.series[0].data[0].value).toEqual([80, 75]);
  });

  it('雷达图在五个维度都缺失时保留五轴并显示暂缺，不伪造零分轮廓', () => {
    const container = renderChart(
      <RadarScoreChart
        ariaLabel="缺失评分雷达图"
        emptyMessage="五维评分暂缺"
        items={[
          { id: 'relevance', label: '切题度', max: 100 },
          { id: 'reliability', label: '可靠性', max: 100 },
          { id: 'coverage', label: '完整度', max: 100 },
          { id: 'substantiation', label: '说服力', max: 100 },
          { id: 'clarity', label: '清晰度', max: 100 },
        ]}
        missingValueLabel="暂缺"
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.radar.indicator).toHaveLength(5);
    expect(option.radar.axisName.formatter('relevance')).toContain('切题度');
    expect(option.radar.axisName.formatter('relevance')).toContain('暂缺');
    expect(option.series).toEqual([]);
    expect(container.querySelector('[data-radar-empty]')?.textContent).toBe(
      '五维评分暂缺'
    );
  });

  it('横向条形图保留题目标签与分数', () => {
    const container = renderChart(
      <ScoreBarChart
        ariaLabel="题目分数"
        items={[
          { id: 'q1', label: '客户异议处理', value: 82 },
          { id: 'q2', label: '跨团队协作', value: 74 },
        ]}
      />
    );

    expect(container.textContent).toContain('客户异议处理82');
    expect(container.textContent).toContain('跨团队协作74');
  });

  it('纵向分数柱图用共同的 0–100 刻度比较多项得分', () => {
    const container = renderChart(
      <ScoreBarChart
        ariaLabel="五维分数"
        height={92}
        items={[
          { id: 'relevance', label: '切题度', value: 80 },
          { id: 'reliability', label: '可靠性', value: 80 },
          { id: 'coverage', label: '完整度', value: 80 },
          { id: 'substantiation', label: '说服力', value: 75 },
          { id: 'clarity', label: '清晰度', value: 75 },
        ]}
        orientation="vertical"
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(
      container.querySelector('[data-score-bar-orientation="vertical"]')
    ).toBeTruthy();
    expect(option.xAxis).toMatchObject({
      type: 'category',
      data: ['切题度', '可靠性', '完整度', '说服力', '清晰度'],
    });
    expect(option.yAxis).toMatchObject({ type: 'value', min: 0, max: 100 });
    expect(option.series[0]).toMatchObject({
      type: 'bar',
      barMaxWidth: 18,
      label: { show: true, position: 'top' },
    });
  });

  it('精确分值条按固定评分档位使用不同语义色', () => {
    renderChart(
      <ScoreBarChart
        ariaLabel="五维分数"
        items={[
          { id: 'gap', label: '关键缺口', value: 50 },
          { id: 'partial', label: '部分命中', value: 65 },
          { id: 'good', label: '表现良好', value: 80 },
          { id: 'strong', label: '表现扎实', value: 95 },
        ]}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series[0].data).toEqual([
      expect.objectContaining({ itemStyle: { color: 'var(--ui-status-error)' } }),
      expect.objectContaining({ itemStyle: { color: 'var(--ui-status-warning)' } }),
      expect.objectContaining({ itemStyle: { color: 'var(--ui-status-info)' } }),
      expect.objectContaining({ itemStyle: { color: 'var(--ui-status-success)' } }),
    ]);
  });

  it('得分环固定展示五个槽位并明确标记缺失维度', () => {
    const onSelect = vi.fn();
    const container = renderChart(
      <ScoreRingChart
        activeItemId="substantiation"
        ariaLabel="五维精确分值"
        items={[
          { id: 'relevance', label: '切题度', value: 80 },
          { id: 'reliability', label: '可靠性', value: 68 },
          { id: 'coverage', label: '完整度', value: 72 },
          { id: 'substantiation', label: '说服力', value: 55 },
          { id: 'clarity', label: '清晰度' },
        ]}
        onSelect={onSelect}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series).toHaveLength(5);
    expect(
      option.series.every((item: { type: string }) => item.type === 'pie')
    ).toBe(true);
    expect(option.series.map((item: { center: string[] }) => item.center)).toEqual(
      Array.from({ length: 5 }, () => ['50%', '50%'])
    );
    expect(option.series.map((item: { radius: string[] }) => item.radius)).toEqual([
      ['85.7%', '94%'],
      ['73.2%', '81.5%'],
      ['60.7%', '69%'],
      ['48.2%', '56.5%'],
      ['35.7%', '44%'],
    ]);
    expect(option.graphic).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ style: expect.objectContaining({ text: '说服力' }) }),
        expect.objectContaining({ style: expect.objectContaining({ text: '55' }) }),
      ])
    );
    expect(container.querySelector('[data-score-ring-legend]')).toBeTruthy();
    expect(container.querySelectorAll('[data-score-ring-select]')).toHaveLength(4);
    expect(container.querySelector('[data-score-ring-missing="clarity"]')).toBeTruthy();
    expect(container.textContent).toContain('切题度80');
    expect(container.textContent).toContain('清晰度缺失');

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-score-ring-select="reliability"]')
        ?.click()
    );
    expect(onSelect).toHaveBeenCalledWith('reliability');
  });

  it('嵌套得分环禁用几何放大并让剩余轨道不参与悬浮', () => {
    renderChart(
      <ScoreRingChart
        activeItemId="reliability"
        ariaLabel="无错位悬浮的精确分值"
        items={[
          { id: 'relevance', label: '切题度', value: 80 },
          { id: 'reliability', label: '可靠性', value: 68 },
        ]}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(
      option.series.every(
        (series: { emphasis?: { scale?: boolean } }) =>
          series.emphasis?.scale === false
      )
    ).toBe(true);
    expect(option.series[0].data[0]).toMatchObject({
      itemStyle: { opacity: 0.72 },
      emphasis: { itemStyle: { opacity: 1 } },
    });
    expect(option.series[1].data[0]).toMatchObject({
      itemStyle: { opacity: 1 },
    });
    expect(option.series[0].data[1]).toMatchObject({
      emphasis: { disabled: true },
      silent: true,
      tooltip: { show: false },
    });
    expect(
      option.series.every(
        (series: { silent?: boolean }) => series.silent === true
      )
    ).toBe(true);
    expect(option.tooltip.show).toBe(false);
    expect(chartInstance.on.mock.calls.some(call => call[0] === 'click')).toBe(
      false
    );
  });

  it('雷达图按当前五维平均分切换整体语义色', () => {
    renderChart(
      <RadarScoreChart
        ariaLabel="低分雷达"
        items={[
          { id: 'a', label: 'A', value: 50, max: 100 },
          { id: 'b', label: 'B', value: 55, max: 100 },
        ]}
      />
    );
    const lowOption = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(lowOption.series[0].lineStyle.color).toBe('var(--ui-status-error)');

    renderChart(
      <RadarScoreChart
        ariaLabel="高分雷达"
        items={[
          { id: 'a', label: 'A', value: 95, max: 100 },
          { id: 'b', label: 'B', value: 90, max: 100 },
        ]}
      />
    );
    const highOption = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(highOption.series[0].lineStyle.color).toBe('var(--ui-status-success)');
  });

  it('雷达图使用五级刻度并在轴端同时展示维度名和分数', () => {
    renderChart(
      <RadarScoreChart
        ariaLabel="增强雷达"
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 55, max: 100 },
        ]}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.radar).toMatchObject({
      radius: '72%',
      splitNumber: 5,
    });
    expect(option.radar.splitArea.areaStyle.color).toHaveLength(2);
    expect(option.radar.axisName.formatter('relevance')).toContain('切题度');
    expect(option.radar.axisName.formatter('relevance')).toContain('80');
  });

  it('交互雷达使用真实轴按钮切换维度并标记当前选择', () => {
    const onSelect = vi.fn();
    const container = renderChart(
      <RadarScoreChart
        activeItemId="relevance"
        ariaLabel="可交互雷达"
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
        ]}
        onSelect={onSelect}
      />
    );

    const activeButton = container.querySelector<HTMLButtonElement>(
      '[data-radar-axis-select="relevance"]'
    );
    const targetButton = container.querySelector<HTMLButtonElement>(
      '[data-radar-axis-select="reliability"]'
    );
    expect(activeButton?.getAttribute('aria-pressed')).toBe('true');
    expect(activeButton?.className).toContain('whitespace-nowrap');
    expect(targetButton?.textContent).toContain('可靠性');

    act(() => targetButton?.click());

    expect(onSelect).toHaveBeenCalledWith('reliability');
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.radar.axisName.show).toBe(false);
  });

  it('未提供当前维度的雷达保留原轴名称点击路径', () => {
    const onSelect = vi.fn();
    const container = renderChart(
      <RadarScoreChart
        ariaLabel="整轮可交互雷达"
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
        ]}
        onSelect={onSelect}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.radar.axisName.show).toBe(true);
    expect(container.querySelector('[data-radar-axis-controls]')).toBeNull();

    const clickHandler = chartInstance.on.mock.calls.find(
      call => call[0] === 'click'
    )?.[1];
    clickHandler?.({
      componentType: 'radar',
      name: '{label|可靠性} {good|75}',
    });
    expect(onSelect).toHaveBeenCalledWith('reliability');
  });

  it('雷达悬浮提示只展示干净的维度名称与分数', () => {
    renderChart(
      <RadarScoreChart
        ariaLabel="干净提示雷达"
        items={[
          { id: 'relevance', label: '切题度', value: 80, max: 100 },
          { id: 'reliability', label: '可靠性', value: 75, max: 100 },
        ]}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    const content = option.tooltip.formatter();
    expect(content).toContain('切题度  80');
    expect(content).toContain('可靠性  75');
    expect(content).not.toContain('series0');
    expect(content).not.toContain('{label|');
  });

  it('热力图保留行列含义与每个交叉值', () => {
    const container = renderChart(
      <DimensionHeatmap
        ariaLabel="题目维度热力图"
        rows={[{ id: 'q1', label: '问题一' }]}
        columns={[
          { id: 'relevance', label: '切题度' },
          { id: 'clarity', label: '清晰度' },
        ]}
        cells={[
          { rowId: 'q1', columnId: 'relevance', value: 80 },
          { rowId: 'q1', columnId: 'clarity', value: 70 },
        ]}
      />
    );

    expect(container.textContent).toContain('问题一 · 切题度80');
    expect(container.textContent).toContain('问题一 · 清晰度70');
  });

  it('分类热力图显示业务标签和常驻图例而不暴露内部编码', () => {
    const container = renderChart(
      <DimensionHeatmap
        ariaLabel="风险严重度热力图"
        columns={[{ id: 'delivery', label: '交付风险' }]}
        rows={[{ id: 'q1', label: '问题一' }]}
        cells={[{ rowId: 'q1', columnId: 'delivery', value: 100 }]}
        valueCategories={[
          { value: 100, label: '高风险', color: '#f87171' },
          { value: 65, label: '中风险', color: '#fbbf24' },
          { value: 35, label: '低风险', color: '#fde68a' },
          { value: 0, label: '未引用', color: '#27272a' },
        ]}
      />
    );

    const legend = container.querySelector('[data-heatmap-category-legend]');
    expect(legend?.textContent).toContain('高风险');
    expect(legend?.textContent).toContain('中风险');
    expect(legend?.textContent).toContain('低风险');
    expect(legend?.textContent).toContain('未引用');
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series[0].label.formatter({ value: [0, 0, 100] })).toBe(
      '高风险'
    );
    expect(
      option.tooltip.formatter({
        value: [0, 0, 100],
        name: '问题一 · 交付风险',
      })
    ).toContain('高风险');
    expect(option.visualMap.pieces).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: 100, label: '高风险' }),
      ])
    );
  });

  it('信号分布图使用稳定语义色并常驻展示全部类别数量', () => {
    const container = renderChart(
      <SignalDistributionChart
        ariaLabel="岗位能力信号分布"
        items={[
          { id: 'positive', label: '正向', value: 4, color: '#34d399' },
          { id: 'mixed', label: '混合', value: 0, color: '#fbbf24' },
          { id: 'negative', label: '负向', value: 2, color: '#f87171' },
        ]}
      />
    );

    const legend = container.querySelector('[data-signal-distribution-legend]');
    expect(legend?.textContent).toContain('正向4');
    expect(legend?.textContent).toContain('混合0');
    expect(legend?.textContent).toContain('负向2');
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series).toEqual([
      expect.objectContaining({
        name: '正向',
        itemStyle: expect.objectContaining({ color: '#34d399' }),
      }),
      expect.objectContaining({
        name: '负向',
        itemStyle: expect.objectContaining({ color: '#f87171' }),
      }),
    ]);
  });

  it('决策分布使用按类别着色的计数条形图并保留零值类别', () => {
    const container = renderChart(
      <DecisionDistributionChart
        ariaLabel="单题建议分布"
        items={[
          { id: 'pass', label: '通过', value: 3, color: '#34d399' },
          { id: 'follow-up', label: '需追问', value: 3, color: '#fbbf24' },
          { id: 'change-topic', label: '换题', value: 1, color: '#38bdf8' },
          { id: 'risk', label: '风险', value: 0, color: '#f87171' },
        ]}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(container.querySelector('[data-decision-distribution-chart]')).toBeTruthy();
    expect(option.xAxis.max).toBe(3);
    expect(option.yAxis.data).toEqual(['通过', '需追问', '换题', '风险']);
    expect(option.series[0].data.map((item: { value: number }) => item.value)).toEqual([
      3, 3, 1, 0,
    ]);
    expect(option.series[0].data[0].itemStyle.color).toBe('#34d399');
  });

  it('能力主题平衡图把风险证据绘制在左侧并支持稳定选择', () => {
    const onSelect = vi.fn();
    renderChart(
      <SignalBalanceChart
        ariaLabel="整轮岗位能力信号平衡"
        items={[
          {
            id: 'architecture',
            label: '架构推理',
            supporting: 4,
            concern: 1,
          },
          {
            id: 'evidence-quality',
            label: '证据量化',
            supporting: 1,
            concern: 4,
          },
        ]}
        onSelect={onSelect}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.series[0].data).toEqual([
      expect.objectContaining({ id: 'architecture', value: -1 }),
      expect.objectContaining({ id: 'evidence-quality', value: -4 }),
    ]);
    expect(option.series[1].data).toEqual([
      expect.objectContaining({ id: 'architecture', value: 4 }),
      expect.objectContaining({ id: 'evidence-quality', value: 1 }),
    ]);
    expect(
      option.tooltip.formatter([
        {
          seriesName: '风险证据',
          data: { name: '架构推理', value: -1 },
        },
        {
          seriesName: '支持证据',
          data: { name: '架构推理', value: 4 },
        },
      ])
    ).toBe('架构推理\n风险证据  1 题\n支持证据  4 题');

    const clickHandler = chartInstance.on.mock.calls.find(
      call => call[0] === 'click'
    )?.[1];
    clickHandler?.({ data: { id: 'evidence-quality', value: 1 } });
    expect(onSelect).toHaveBeenCalledWith('evidence-quality');
  });

  it('总分档位图保留当前分数与四个稳定区间', () => {
    const container = renderChart(
      <ScoreBandChart
        ariaLabel="总分档位"
        bands={[
          { id: 'gap', label: '关键缺口', min: 0, max: 59 },
          { id: 'partial', label: '部分命中', min: 60, max: 74 },
          { id: 'good', label: '表现良好', min: 75, max: 89 },
          { id: 'strong', label: '表现扎实', min: 90, max: 100 },
        ]}
        value={69}
      />
    );

    expect(container.textContent).toContain('当前分数69');
    expect(container.textContent).toContain('部分命中60–74');
  });

  it('加权贡献图使用固定轨道与贡献点展示权重利用率', () => {
    const onSelect = vi.fn();
    const container = renderChart(
      <WeightedContributionChart
        ariaLabel="加权贡献"
        items={[
          {
            id: 'relevance',
            label: '切题度',
            maxValue: 15,
            toneValue: 80,
            value: 12,
          },
          {
            id: 'reliability',
            label: '可靠性',
            maxValue: 30,
            toneValue: 75,
            value: 22.5,
          },
          { id: 'clarity', label: '清晰度', maxValue: 15 },
        ]}
        onSelect={onSelect}
      />
    );

    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(option.grid.left).toBe(88);
    expect(option.yAxis).toMatchObject({
      inverse: true,
      axisLabel: { overflow: 'truncate', width: 78 },
    });
    expect(option.xAxis.max).toBe(100);
    expect(option.yAxis.data).toEqual(['切题度', '可靠性', '清晰度']);
    expect(option.series).toHaveLength(2);
    expect(option.series[0]).toMatchObject({ type: 'bar', barWidth: 2 });
    expect(option.series[1].type).toBe('scatter');
    expect(option.series[1].data).toEqual([
      expect.objectContaining({ id: 'relevance', value: [80, '切题度'] }),
      expect.objectContaining({
        id: 'reliability',
        value: [75, '可靠性'],
      }),
    ]);
    expect(option.tooltip.trigger).toBe('axis');
    expect(
      option.tooltip.formatter([
        { data: { value: 100 } },
        {
          data: {
            name: '切题度',
            actualValue: 12,
            maxValue: 15,
          },
        },
      ])
    ).toBe('切题度\n实际贡献  12\n权重上限  15\n权重利用率  80%');
    expect(container.textContent).toContain('清晰度缺失');

    const clickHandler = chartInstance.on.mock.calls.find(
      call => call[0] === 'click'
    )?.[1];
    clickHandler?.({ data: { id: 'reliability' } });

    expect(onSelect).toHaveBeenCalledWith('reliability');
  });

  it('改进杠杆图保留权重和缺口两个变量', () => {
    const container = renderChart(
      <ImprovementLeverageChart
        ariaLabel="改进杠杆"
        items={[
          {
            id: 'substantiation',
            label: '论证说服力',
            weight: 20,
            scoreGap: 45,
            opportunity: 9,
          },
        ]}
      />
    );

    expect(container.textContent).toContain('论证说服力9');
    expect(chartInstance.setOption).toHaveBeenCalledWith(
      expect.objectContaining({
        xAxis: expect.objectContaining({
          name: expect.stringMatching(/^(分数缺口|Score gap)$/),
          axisLine: { lineStyle: { color: 'var(--ui-border)' } },
          splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
        }),
        yAxis: expect.objectContaining({
          name: expect.stringMatching(/^(维度权重|Dimension weight)$/),
          axisLine: { lineStyle: { color: 'var(--ui-border)' } },
          splitLine: { lineStyle: { color: 'var(--ui-chart-grid)' } },
        }),
      }),
      expect.anything()
    );
    const option = chartInstance.setOption.mock.calls.at(-1)?.[0];
    expect(
      option.tooltip.formatter({
        data: {
          name: '论证说服力',
          value: [45, 20, 9],
        },
      })
    ).toBe(
      i18n.language === 'en'
        ? '论证说服力\nScore gap  45\nDimension weight  20%\nTheoretical total-score headroom  9'
        : '论证说服力\n分数缺口  45\n维度权重  20%\n理论总分空间  9'
    );
  });
});
