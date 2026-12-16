// DisplayModel 图表字段映射到共享 Primitives 的测试。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('renderer/shared/ui/primitives/charts', () => ({
  DimensionHeatmap: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-chart="heatmap">{ariaLabel}</div>
  ),
  RadarScoreChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-chart="radar">{ariaLabel}</div>
  ),
  ImprovementLeverageChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-chart="scatter">{ariaLabel}</div>
  ),
  ScoreBarChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-chart="bar">{ariaLabel}</div>
  ),
  SignalDistributionChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-chart="distribution">{ariaLabel}</div>
  ),
  ScoreBandChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-chart="band">{ariaLabel}</div>
  ),
  WeightedContributionChart: ({ ariaLabel }: { ariaLabel: string }) => (
    <div data-chart="stackedBar">{ariaLabel}</div>
  ),
}));

import { renderDisplayField } from '../DisplayFieldRenderer';

const roots: ReturnType<typeof createRoot>[] = [];

/** 渲染单个尚未支持的通用图表字段，避免引入复盘领域类型。 */
const renderField = (field: unknown) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => {
    root.render(
      renderDisplayField(field as never, 'review', {
        expandedListKeys: {},
        setExpandedListKeys: vi.fn(),
        expandedPanelKeys: {},
        setExpandedPanelKeys: vi.fn(),
      })
    );
  });
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('renderDisplayField chart extensions', () => {
  it('渲染指标组、雷达、条形、热力和分布字段', () => {
    const metric = renderField({
      key: 'score',
      label: '总分',
      kind: 'metricGroup',
      value: [{ key: 'total', label: '总分', value: '82' }],
    });
    const radar = renderField({
      key: 'radar',
      label: '五维',
      kind: 'radar',
      ariaLabel: '五维雷达',
      value: [{ id: 'relevance', label: '切题度', value: 80, max: 100 }],
    });
    const bar = renderField({
      key: 'bar',
      label: '题目得分',
      kind: 'bar',
      ariaLabel: '题目得分条形图',
      value: [{ id: 'q1', label: '问题一', value: 82 }],
    });
    const heatmap = renderField({
      key: 'heatmap',
      label: '维度分布',
      kind: 'heatmap',
      ariaLabel: '维度热力图',
      rows: [{ id: 'q1', label: '问题一' }],
      columns: [{ id: 'clarity', label: '清晰度' }],
      value: [{ rowId: 'q1', columnId: 'clarity', value: 80 }],
    });
    const distribution = renderField({
      key: 'signal',
      label: '信号',
      kind: 'distribution',
      ariaLabel: '能力信号分布',
      value: [{ id: 'positive', label: '正向', value: 2 }],
    });

    expect(metric.textContent).toContain('总分82');
    expect(radar.querySelector('[data-chart="radar"]')).toBeTruthy();
    expect(bar.querySelector('[data-chart="bar"]')).toBeTruthy();
    expect(heatmap.querySelector('[data-chart="heatmap"]')).toBeTruthy();
    expect(distribution.querySelector('[data-chart="distribution"]')).toBeTruthy();
  });

  it('渲染进度与强调说明，保留其可访问数据', () => {
    const progress = renderField({
      key: 'coverage',
      label: '覆盖率',
      kind: 'progress',
      ariaLabel: '复盘覆盖率',
      value: 4,
      max: 5,
    });
    const callout = renderField({
      key: 'action',
      label: '下一步',
      kind: 'callout',
      tone: 'info',
      value: '优先补齐缺失回答。',
    });

    expect(
      progress
        .querySelector('[role="progressbar"]')
        ?.getAttribute('aria-valuenow')
    ).toBe('4');
    expect(progress.textContent).toContain('4/5');
    expect(callout.textContent).toContain('优先补齐缺失回答。');
  });

  it('渲染档位、构成和散点字段', () => {
    const band = renderField({
      key: 'band',
      label: '档位',
      kind: 'band',
      ariaLabel: '总分档位',
      value: 69,
      bands: [{ id: 'partial', label: '部分命中', min: 60, max: 74 }],
    });
    const contribution = renderField({
      key: 'contribution',
      label: '贡献',
      kind: 'stackedBar',
      ariaLabel: '加权贡献',
      value: [{ id: 'reliability', label: '可靠性', value: 22.5 }],
    });
    const scatter = renderField({
      key: 'leverage',
      label: '改进杠杆',
      kind: 'scatter',
      ariaLabel: '改进杠杆',
      value: [
        {
          id: 'reliability',
          label: '可靠性',
          weight: 30,
          scoreGap: 25,
          opportunity: 7.5,
        },
      ],
    });

    expect(band.querySelector('[data-chart="band"]')).toBeTruthy();
    expect(
      contribution.querySelector('[data-chart="stackedBar"]')
    ).toBeTruthy();
    expect(scatter.querySelector('[data-chart="scatter"]')).toBeTruthy();
  });
});
