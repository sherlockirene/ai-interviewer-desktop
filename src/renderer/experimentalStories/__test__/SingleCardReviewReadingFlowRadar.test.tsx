// @vitest-environment jsdom
// 中文：环形摘要只改变展示，分值来自正式 Story 派生数据；仅隔离 ECharts 渲染器。
import * as React from 'react';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SINGLE_CARD_OVERVIEW_TEXT as TEXT } from 'renderer/features/interview/ui/reviewInsights/singleCardOverviewText';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ ariaLabel, option }: { ariaLabel: string; option: unknown }) => (
    <div aria-label={ariaLabel} data-chart-option={JSON.stringify(option)} />
  ),
}));

import meta from '../SingleCardReviewReadingFlow.stories';
import { createReadingFlowRadarChartOption } from '../SingleCardReviewReadingFlowRadarChart';
import { SingleCardReviewReadingFlowDimensionInsights } from '../SingleCardReviewReadingFlowDimensionInsights';
import { SingleCardReviewReadingFlowRadarPlot } from '../SingleCardReviewReadingFlowRadarPlot';

describe('SingleCardReviewReadingFlow radar metrics', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    document.body.removeChild(container);
  });

  const renderStory = () => {
    const Story = meta.component;
    if (!Story) throw new Error('Story component is required');
    act(() => root.render(<Story />));
  };

  it('常驻说明只保留阅读提示，详细颜色规则可通过标题帮助查看', () => {
    renderStory();
    const panel = container.querySelector('[data-reading-radar-panel]');
    expect(panel?.querySelector('[data-chart-description]')?.textContent).not.toContain('红色');
    expect(panel?.querySelector('[data-reading-radar-help]')?.getAttribute('title')).toBe(TEXT.radarDescription);
    expect(panel?.querySelector('[data-reading-radar-help]')?.getAttribute('aria-label')).toBe(TEXT.radarDescription);
  });

  it('按不同分母绘制评分、权重及贡献与理论空间，不把9分画成9%', () => {
    renderStory();
    const score = container.querySelector('[data-reading-metric="score"]');
    const weight = container.querySelector('[data-reading-metric="weight"]');
    const opportunity = container.querySelector('[data-reading-metric="opportunity"]');
    expect(score?.getAttribute('data-ring-maximum')).toBe('100');
    expect(weight?.getAttribute('data-ring-maximum')).toBe('100');
    expect(opportunity?.getAttribute('data-ring-maximum')).toBe('20');
    expect(score?.querySelector('[data-ring-value-segment]')?.getAttribute('stroke-dasharray')).toBe('55 100');
    expect(weight?.querySelector('[data-ring-value-segment]')?.getAttribute('stroke-dasharray')).toBe('20 100');
    expect(opportunity?.querySelector('[data-ring-value-segment]')?.getAttribute('stroke-dasharray')).toBe('45 100');
    expect(opportunity?.querySelector('[data-ring-value-segment]')?.getAttribute('stroke-dashoffset')).toBe('-55');
    expect(opportunity?.querySelector('[data-ring-contribution-segment]')?.getAttribute('stroke-dasharray')).toBe('55 100');
    expect(opportunity?.textContent).toContain('贡献');
    expect(container.querySelector('[data-leverage-conclusion]')?.textContent).toContain('9');
    expect(container.querySelector('[data-leverage-conclusion]')?.textContent).toContain('不是提分预测');
  });

  it('三项数字都有第二行单位说明，权重使用占比而非分数分母', () => {
    renderStory();
    const units = [...container.querySelectorAll('[data-reading-metric] [data-ring-denominator]')];
    expect(units).toHaveLength(3);
    expect(units.map(unit => unit.textContent)).toEqual(['/100', '占总评分', '/20分']);
  });

  it('环形说明支持悬停、键盘聚焦与Escape关闭，单位始终可见', () => {
    renderStory();
    const metric = container.querySelector('[data-reading-metric="opportunity"]');
    const trigger = metric?.querySelector<HTMLButtonElement>('button');
    expect(trigger).toBeTruthy();
    const tooltip = container.querySelector<HTMLDivElement>(
      `[id="${trigger?.getAttribute('aria-describedby')}"]`
    );
    expect(tooltip?.hidden).toBe(true);
    expect(metric?.querySelector('[data-ring-denominator]')?.textContent).toBe('/20分');
    act(() => trigger?.focus());
    expect(tooltip?.hidden).toBe(false);
    expect(tooltip?.textContent).toContain('11');
    expect(tooltip?.textContent).toContain('9');
    act(() => trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    expect(tooltip?.hidden).toBe(true);
    act(() => {
      trigger?.blur();
      trigger?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(tooltip?.hidden).toBe(false);
    act(() => trigger?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: tooltip })));
    expect(tooltip?.hidden).toBe(false);
    act(() => tooltip?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: container })));
    expect(tooltip?.hidden).toBe(true);
  });

  it.each([
    { score: 0, contribution: 0, opportunity: 20, expected: '0' },
    { score: undefined, contribution: undefined, opportunity: undefined, expected: TEXT.radarDimensionMissing },
  ])('保留零分与缺失的区别：$expected', ({ score, contribution, opportunity, expected }) => {
    act(() => root.render(
      <SingleCardReviewReadingFlowDimensionInsights
        activeContribution={contribution}
        activeDimensionId="substantiation"
        activeOpportunity={opportunity}
        dimensions={[{ id: 'substantiation', label: '说服力', score, weight: 20 }]}
        guidance=""
      />
    ));
    const metric = container.querySelector('[data-reading-metric="score"]');
    expect(metric?.querySelector('[data-radar-active-score]')?.textContent).toBe(expected);
    expect(metric?.querySelector('[data-ring-value-segment]')).toBeNull();
    expect(container.querySelector('[data-active-guidance]')?.textContent).toContain(TEXT.guidanceMissing);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity|undefined%/);
  });

  it('维度分数标签固定在轴外围，正方形画布内避开满分顶点且彼此不重叠', () => {
    const plotSize = 360;
    const labelWidth = 82;
    const labelHeight = 28;
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.hasAttribute('data-single-card-radar-plot')) return new DOMRect(0, 0, plotSize, plotSize);
        if (this.hasAttribute('data-reading-radar-axis-select')) return new DOMRect(0, 0, labelWidth, labelHeight);
        return new DOMRect();
      });
    try {
      const renderScores = (scores: number[]) => act(() => root.render(
          <SingleCardReviewReadingFlowRadarPlot
            activeDimensionId="d3"
            dimensions={scores.map((score, index) => ({ id: `d${index}`, label: `维度${index}`, score, weight: 20 }))}
            onDimensionSelect={() => {}}
            totalScore={75}
          />
        ));
      renderScores([80, 75, 65, 55, 100]);
      const plot = container.querySelector<HTMLElement>('[data-single-card-radar-plot]');
      expect(plot?.dataset.radarLayout).toBe('square');
      const labels = [...container.querySelectorAll<HTMLElement>('[data-reading-radar-axis-select]')];
      const firstPositions = labels.map(label => [label.style.left, label.style.top]);
      const labelRadii = labels.map(label => Number(label.dataset.labelRadius));
      expect(labels.every(label => label.dataset.labelPlacement === 'perimeter')).toBe(true);
      expect(new Set(labelRadii).size).toBe(1);

      renderScores([0, 100, 0, 100, 0]);
      const updatedLabels = [...container.querySelectorAll<HTMLElement>('[data-reading-radar-axis-select]')];
      expect(updatedLabels.map(label => [label.style.left, label.style.top])).toEqual(firstPositions);
      const plotRadius = Number(plot?.dataset.radarPlotRadius);
      const rects = updatedLabels.map(label => ({
        x: Number.parseFloat(label.style.left) * plotSize / 100,
        y: Number.parseFloat(label.style.top) * plotSize / 100,
        width: labelWidth,
        height: labelHeight,
      }));
      rects.forEach((rect, index) => {
        expect(rect.x - rect.width / 2).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width / 2).toBeLessThanOrEqual(plotSize);
        expect(rect.y - rect.height / 2).toBeGreaterThanOrEqual(0);
        expect(rect.y + rect.height / 2).toBeLessThanOrEqual(plotSize);
        const angle = -Math.PI / 2 + index * Math.PI * 2 / rects.length;
        const scoreRadius = plotRadius * Number(updatedLabels[index].querySelector('strong')?.textContent) / 100;
        const pointX = plotSize / 2 + Math.cos(angle) * scoreRadius;
        const pointY = plotSize * 0.52 + Math.sin(angle) * scoreRadius;
        const coversPoint = Math.abs(pointX - rect.x) < rect.width / 2 + 4 && Math.abs(pointY - rect.y) < rect.height / 2 + 4;
        expect(coversPoint, updatedLabels[index].textContent ?? '').toBe(false);
        rects.slice(index + 1).forEach(other => {
          const overlaps = Math.abs(rect.x - other.x) < (rect.width + other.width) / 2 &&
            Math.abs(rect.y - other.y) < (rect.height + other.height) / 2;
          expect(overlaps, `${updatedLabels[index].textContent} / ${other.x},${other.y}`).toBe(false);
        });
      });
    } finally {
      bounds.mockRestore();
    }
  });

  it('按实际轴标签尺寸扩大雷达有效半径，不压到标签上', () => {
    const plotSize = 520;
    const labelWidth = 66;
    const labelHeight = 24;
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.hasAttribute('data-single-card-radar-plot')) return new DOMRect(0, 0, plotSize, plotSize);
        if (this.hasAttribute('data-reading-radar-axis-select')) return new DOMRect(0, 0, labelWidth, labelHeight);
        return new DOMRect();
      });
    try {
      act(() => root.render(
        <SingleCardReviewReadingFlowRadarPlot
          activeDimensionId="d0"
          dimensions={['切题度', '可靠性', '完整度', '说服力', '清晰度'].map((label, index) => ({
            id: `d${index}`,
            label,
            score: 70 + index,
            weight: 20,
          }))}
          onDimensionSelect={() => {}}
          totalScore={72}
        />
      ));
      const radius = Number(
        container.querySelector<HTMLElement>('[data-single-card-radar-plot]')?.dataset.radarPlotRadius,
      );
      expect(radius).toBeGreaterThan(38);
      expect(radius).toBeLessThanOrEqual(42);
    } finally {
      bounds.mockRestore();
    }
  });

  it('雷达头部与图形紧凑衔接，不在拉高的卡片中垂直居中', () => {
    const chartStyles = readFileSync(
      'src/renderer/experimentalStories/singleCardReviewReadingFlow.css',
      'utf8',
    );
    expect(chartStyles).not.toMatch(
      /\[data-single-card-radar-stage\]\s*\{[^}]*margin-block:\s*auto/s,
    );
    expect(chartStyles).toMatch(
      /\[data-single-card-radar-stage\]\s*\{[^}]*margin-block:\s*0/s,
    );
    expect(chartStyles).toMatch(
      /\.reading-flow-radar__plot\s*\{[^}]*left:\s*50%[^}]*width:\s*min\(calc\(100% \+ 24px\), var\(--reading-radar-plot-limit, 560px\)\)[^}]*transform:\s*translateX\(-50%\)/s,
    );
  });

  it('实验雷达沿用成熟单系列图表规格，不使用评分色泛光', () => {
    act(() => root.render(
      <SingleCardReviewReadingFlowRadarPlot
        activeDimensionId="d0"
        dimensions={['切题度', '可靠性', '完整度', '说服力', '清晰度'].map((label, index) => ({
          id: `d${index}`,
          label,
          score: 70 + index,
          weight: 20,
        }))}
        onDimensionSelect={() => {}}
        totalScore={72}
      />
    ));
    const encodedOption = container.querySelector<HTMLElement>(
      '[data-reading-radar-canvas] [data-chart-option]'
    )?.dataset.chartOption;
    const option = JSON.parse(encodedOption ?? '{}');
    const series = option.series?.[0];

    expect(option.radar.axisLine.lineStyle).toMatchObject({
      color: 'var(--ui-chart-grid)',
      type: 'dashed',
    });
    expect(option.radar.splitLine.lineStyle).toMatchObject({
      color: 'var(--ui-chart-grid)',
      type: 'dashed',
    });
    expect(option.radar.splitArea.show).toBe(false);
    expect(series).toMatchObject({
      symbol: 'circle',
      symbolSize: 8,
      lineStyle: { color: 'var(--chart-3)', width: 3 },
      itemStyle: {
        color: 'var(--chart-3)',
        borderColor: 'var(--ui-border)',
        borderWidth: 2,
      },
      areaStyle: { color: 'var(--chart-3)', opacity: 0.2 },
      emphasis: { scale: 1.5 },
      data: [{ value: [70, 71, 72, 73, 74] }],
    });
    expect(series.lineStyle).not.toHaveProperty('shadowBlur');
    expect(container.querySelector('[data-radar-summary]')?.textContent).toContain('72');
    const chartStyles = readFileSync(
      'src/renderer/experimentalStories/singleCardReviewReadingFlow.css',
      'utf8'
    );
    expect(chartStyles).not.toMatch(
      /\.reading-flow-radar__canvas\s*\{[^}]*--ui-chart-grid:/s
    );
    expect(chartStyles).not.toMatch(
      /\.reading-flow-radar__canvas\s*\{[^}]*--ui-border:/s
    );
  });

  it('紧凑柔光版沿用当前评分语义色与生产泛光，并保留克制网格和轻填充', () => {
    const option = JSON.parse(
      JSON.stringify(
        createReadingFlowRadarChartOption(
          ['切题度', '可靠性', '完整度', '说服力', '清晰度'].map(
            (label, index) => ({
              id: `d${index}`,
              label,
              max: 100,
              value: 70 + index,
            })
          ),
          TEXT.radarEmpty,
          'apple-soft'
        )
      )
    ) as {
      radar: {
        splitNumber: number;
        axisLine: { lineStyle: Record<string, unknown> };
        splitLine: { lineStyle: Record<string, unknown> };
      };
      series: Array<Record<string, unknown>>;
    };
    const series = option.series?.[0];

    expect(option.radar.splitNumber).toBe(4);
    expect(option.radar.axisLine.lineStyle).toMatchObject({
      color: 'var(--ui-chart-grid)',
      type: 'solid',
      width: 1,
    });
    expect(option.radar.splitLine.lineStyle).toMatchObject({
      opacity: 0.82,
      type: 'solid',
      width: 1,
    });
    expect(option.radar.splitLine.lineStyle.color).toEqual([
      'var(--ui-chart-grid)',
      'var(--ui-chart-grid)',
      'var(--ui-chart-grid)',
      'var(--ui-chart-grid)',
      'var(--ui-review-area-single-border)',
    ]);
    expect(series).toMatchObject({
      symbol: 'none',
      lineStyle: {
        color: getScoreColor(72),
        width: 2,
        cap: 'round',
        join: 'round',
        shadowBlur: 7,
        shadowColor: getScoreColor(72),
      },
      areaStyle: { color: getScoreColor(72), opacity: 0.08 },
      data: [{ value: [70, 71, 72, 73, 74] }],
    });
  });
});
