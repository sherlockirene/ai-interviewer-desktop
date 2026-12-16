// @vitest-environment jsdom
// 整轮报告的总分柱、联动热力行与杠杆标签使用声明式参数。
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DimensionHeatmap } from '../DimensionHeatmap';
import { ImprovementLeverageChart } from '../ImprovementLeverageChart';
import { SessionTrendChart } from '../SessionTrendChart';

const frame = vi.hoisted(() => ({ props: {} as Record<string, unknown> }));
vi.mock('../ChartFrame', () => ({
  ChartFrame: (props: Record<string, unknown>) => {
    frame.props = props;
    return <div data-testid="chart" />;
  },
}));
const roots: ReturnType<typeof createRoot>[] = [];
const renderChart = (node: ReactNode) => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(node));
  return container;
};
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('整轮报告图表呈现', () => {
  it('趋势合成不透明评分色总分柱，同时聚焦选中的维度', () => {
    const items = [{ id: 'q1', label: 'Q1', value: 62 }];
    const container = renderChart(<SessionTrendChart
      activeSeriesId="relevance"
      ariaLabel="逐题趋势"
      focusSelectedSeries
      items={items}
      series={[
        { id: 'relevance', label: '切题度', color: 'var(--chart-1)', items },
        { id: 'clarity', label: '清晰度', color: 'var(--chart-2)', items },
      ]}
      seriesLabel="切题度"
      totalScoreSeries={{ label: '逐题总分', items }}
    />);
    const option = frame.props.option as {
      xAxis: { boundaryGap: boolean };
      series: Array<{ type: string; barMaxWidth?: number; lineStyle?: { opacity: number; width: number }; data: Array<{ id: string; value: number; itemStyle: { opacity: number; color: string } }> }>;
    };
    expect(option.xAxis.boundaryGap).toBe(true);
    expect(option.series[0].lineStyle).toMatchObject({ opacity: 1, width: 2.6 });
    expect(option.series[1].lineStyle).toMatchObject({ opacity: 0.18, width: 1 });
    expect(option.series[2]).toMatchObject({ type: 'bar', barMaxWidth: 16 });
    expect(option.series[2].data[0]).toMatchObject({ id: 'q1', value: 62, itemStyle: { opacity: 1, color: 'var(--ui-status-warning)' } });
    expect(container.querySelector('[data-session-total-score-legend]')?.textContent)
      .toBe('逐题总分');
  });

  it('热力图按稳定题目 ID 标记当前行，点击单元格返回题目 ID', () => {
    const onSelect = vi.fn();
    renderChart(<DimensionHeatmap
      activeRowId="q2"
      ariaLabel="题目维度"
      cells={[
        { rowId: 'q1', columnId: 'relevance', value: 65 },
        { rowId: 'q2', columnId: 'relevance', value: 80 },
      ]}
      columns={[{ id: 'relevance', label: '切题度' }]}
      onSelectRow={onSelect}
      rows={[{ id: 'q1', label: '第 1 题' }, { id: 'q2', label: '第 2 题' }]}
    />);
    const option = frame.props.option as { series: Array<{ data: unknown[] }> };
    expect(option.series[0].data).toEqual([
      { id: 'q1', value: [0, 0, 65], itemStyle: { borderColor: 'var(--ui-surface-card)', borderWidth: 1 } },
      { id: 'q2', value: [0, 1, 80], itemStyle: { borderColor: 'var(--ui-action)', borderWidth: 2.5 } },
    ]);
    (frame.props.onDataSelect as (id: string) => void)('q2');
    expect(onSelect).toHaveBeenCalledWith('q2');
  });

  it('杠杆使用现有缺口和权重缩放坐标，直接标注五维名称', () => {
    renderChart(<ImprovementLeverageChart
      ariaLabel="杠杆"
      itemColors={{ reliability: 'var(--chart-2)' }}
      items={[{ id: 'reliability', label: '可靠性', scoreGap: 24, weight: 30, opportunity: 7.2, score: 76 }]}
      presentation="labeled"
    />);
    const option = frame.props.option as {
      grid: { right: number };
      xAxis: { max: number; interval: number };
      yAxis: { max: number; interval: number };
      series: Array<{ label: { show: boolean }; data: Array<{ label: { position: string }; itemStyle: { color: string } }> }>;
    };
    expect(option.grid.right).toBe(76);
    expect(option.xAxis).toMatchObject({ max: 50, interval: 10 });
    expect(option.yAxis).toMatchObject({ max: 35, interval: 5 });
    expect(option.series[0].label.show).toBe(true);
    expect(option.series[0].data[0]).toMatchObject({ label: { position: 'right' }, itemStyle: { color: 'var(--chart-2)' } });
  });
});
