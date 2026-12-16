// @vitest-environment jsdom
// 中文：验证实验布局保留生产图表数据、完整内容与维度选择联动。
import * as React from 'react';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { SINGLE_CARD_OVERVIEW_TEXT as CHART_TEXT } from 'renderer/features/interview/ui/reviewInsights/singleCardOverviewText';

const readingFlowStyles = readFileSync(
  'src/renderer/experimentalStories/singleCardReviewReadingFlow.css',
  'utf8'
);
const readingFlowGroupStyles = readFileSync(
  'src/renderer/experimentalStories/singleCardReviewReadingFlowGroups.css',
  'utf8'
);
const readingFlowChartStyles = readFileSync(
  'src/renderer/experimentalStories/singleCardReviewReadingFlowCharts.css',
  'utf8'
);

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ ariaLabel, height }: { ariaLabel: string; height: number }) => (
    <div
      aria-label={ariaLabel}
      data-rendered-chart-height={height}
      data-testid="review-chart"
    />
  ),
}));

import meta, * as reviewStories from '../SingleCardReviewReadingFlow.stories';

describe('SingleCardReviewReadingFlow story', () => {
  it('仅保留基线、统一材质和一组尺寸对比版本，避免实验分支继续扩散', () => {
    expect(Object.keys(reviewStories).sort()).toEqual([
      'CandidateReady',
      'RadarSizeBalanced',
      'RadarSizeCompact',
      'RadarSizeExpanded',
      'RadarSoftApple',
      'UnifiedPolishedMaterial',
      'default',
    ]);
  });

  it('紧凑柔光雷达版本复用统一材质并固定紧凑布局', () => {
    expect(reviewStories.RadarSoftApple.args?.palette).toBe('unified-polished');
    expect(reviewStories.RadarSoftApple.args?.radarSize).toBe('compact');
    expect(reviewStories.RadarSoftApple.args?.radarStyle).toBe('apple-soft');
  });

  it('提供紧凑、基准、加大三档雷达尺寸，且尺寸只作为实验展示参数', () => {
    expect(reviewStories.RadarSizeCompact.args?.radarSize).toBe('compact');
    expect(reviewStories.RadarSizeBalanced.args?.radarSize).toBe('balanced');
    expect(reviewStories.RadarSizeExpanded.args?.radarSize).toBe('expanded');
    expect(reviewStories.RadarSizeCompact.args?.palette).toBe('unified-polished');
    expect(reviewStories.RadarSizeBalanced.args?.palette).toBe('unified-polished');
    expect(reviewStories.RadarSizeExpanded.args?.palette).toBe('unified-polished');
    expect(readingFlowStyles).toMatch(
      /data-radar-size=['"]compact['"][\s\S]*?--reading-radar-column-ratio:\s*1\.16fr;[\s\S]*?--reading-radar-plot-limit:\s*500px/
    );
    expect(readingFlowStyles).toMatch(
      /data-radar-size=['"]balanced['"][\s\S]*?--reading-radar-column-ratio:\s*1\.38fr;[\s\S]*?--reading-radar-plot-limit:\s*560px/
    );
    expect(readingFlowStyles).toMatch(
      /data-radar-size=['"]expanded['"][\s\S]*?--reading-radar-column-ratio:\s*1\.62fr;[\s\S]*?--reading-radar-plot-limit:\s*620px/
    );
  });

  it('以生产单题复盘组件展示结论、题目上下文、图表、维度诊断与完整改写', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const StoryComponent = meta.component;

    if (!StoryComponent) {
      throw new Error('SingleCardReviewReadingFlow story component is required');
    }

    act(() => {
      root.render(<StoryComponent />);
    });

    expect(
      container.querySelector('[data-single-card-review-reading-flow]')
    ).toBeTruthy();
    expect(container.querySelectorAll('[data-reading-flow-card]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-session-review-card]')).toHaveLength(0);
    expect(container.querySelector('[data-review-narrative-summary]')?.textContent)
      .toContain('回答方向正确');
    expect(container.querySelector('[data-reading-summary-card="focus"]')?.textContent)
      .toContain('个人行动与结果证据');
    expect(container.querySelector('[data-candidate-dimension-workspace]'))
      .toBeTruthy();
    expect(container.querySelector('[data-full-rewrite]')).toBeTruthy();
    expect(container.querySelectorAll('[data-single-card-chart]')).toHaveLength(4);

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('让问题成为标题主信息，并把生产计算的字段完整度收进可访问的环形提示', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const StoryComponent = meta.component;

    if (!StoryComponent) {
      throw new Error('SingleCardReviewReadingFlow story component is required');
    }

    act(() => {
      root.render(<StoryComponent />);
    });

    const title = container.querySelector(
      '[data-review-question]'
    );
    const completeness = container.querySelector(
      '[data-reading-flow-completeness-indicator]'
    );

    expect(title?.textContent).toContain('跨团队协作');
    expect(completeness?.tagName).toBe('BUTTON');
    expect(completeness?.previousElementSibling?.textContent).toBe('单题复盘');
    expect(completeness?.getAttribute('data-completeness')).toBe('100');
    expect(completeness?.getAttribute('aria-describedby')).toBe(
      'single-card-review-completeness-tooltip'
    );
    expect(completeness?.getAttribute('title')).toContain('31/31');
    expect(
      container.querySelector('#single-card-review-completeness-tooltip')
        ?.textContent
    ).toContain('31/31');
    expect(container.querySelector('[data-reading-summary-card="intent"]')?.textContent)
      .toMatch(/Question understanding|题目理解/);
    expect(container.querySelector('[data-reading-summary-card="focus"]')?.textContent)
      .toMatch(/Review focus|复习焦点/);

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });

  it('重排后仍由同一选中维度更新诊断和得分环图例', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const StoryComponent = meta.component;
    if (!StoryComponent) throw new Error('Story component is required');

    act(() => root.render(<StoryComponent />));
    const relevance = container.querySelector<HTMLButtonElement>(
      '[data-reading-dimension-select="relevance"]'
    );
    expect(relevance).toBeTruthy();
    act(() => relevance?.click());
    expect(container.querySelector('[data-candidate-dimension-workspace] h4')?.textContent)
      .toBe('切题度');
    expect(container.querySelector('[data-score-ring-select="relevance"]')?.getAttribute('aria-pressed'))
      .toBe('true');
    const inspector = container.querySelector('aside[aria-label="当前维度解读"]');
    expect(inspector?.querySelector('[data-radar-active-score]')?.textContent)
      .toBe('80');
    expect(inspector?.querySelector('[data-radar-active-weight]')?.textContent)
      .toBe('15%');
    expect(inspector?.querySelector('[data-radar-active-contribution]')?.textContent)
      .toBe('12');
    expect(inspector?.querySelector('[data-radar-active-opportunity]')?.textContent)
      .toBe('3');

    const radarClarity = container.querySelector<HTMLButtonElement>(
      '[data-reading-radar-axis-select="clarity"]'
    );
    act(() => radarClarity?.click());
    expect(
      container.querySelector('[data-reading-dimension-select="clarity"]')
        ?.getAttribute('aria-pressed')
    ).toBe('true');
    expect(container.querySelector('[data-candidate-dimension-workspace] h4')?.textContent)
      .toBe('清晰度');

    act(() => root.unmount());
    document.body.removeChild(container);
  });

  it('将三项数字与下方两张独立说明卡按层级展示', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const StoryComponent = meta.component;
    if (!StoryComponent) throw new Error('Story component is required');

    try {
      act(() => root.render(<StoryComponent />));
      const insights = container.querySelector('[data-reading-dimension-insights]');
      const metricCard = insights?.querySelector('[data-reading-metric-summary]');
      const inspector = insights?.querySelector(
        'aside[aria-label="当前维度解读"]'
      );
      const metrics = inspector?.querySelector('[data-reading-radar-metrics]');
      const explanations = insights?.querySelector('[data-reading-radar-explanations]');
      const explanationCards = explanations?.querySelectorAll(
        ':scope > [data-reading-radar-explanation-card]'
      );
      if (!inspector) throw new Error('Dimension inspector is required');
      expect(insights?.children).toHaveLength(2);
      expect(metricCard?.nextElementSibling).toBe(explanations);
      expect(metrics?.querySelectorAll('[data-reading-metric]')).toHaveLength(3);
      expect(explanationCards).toHaveLength(2);
      expect([...(explanationCards ?? [])].every(card =>
        card.classList.contains('single-card-review-reading-flow__pane')
      )).toBe(true);
      expect(readingFlowStyles).toMatch(
        /\.single-card-review-reading-flow__pane,[\s\S]*?\{[^}]*border:\s*1px solid var\(--reading-border\)/
      );
      expect([...(explanations?.querySelectorAll('h5') ?? [])].map(el => el.textContent))
        .toEqual([
          CHART_TEXT.guidance,
          '改善价值',
        ]);
      expect(inspector.querySelector('[data-radar-active-score]')?.textContent)
        .toBe('55');
      expect(inspector.querySelector('[data-radar-active-contribution]')?.textContent)
        .toBe('11');
      expect(inspector.querySelector('[data-radar-active-opportunity]')?.textContent)
        .toBe('9');
      expect(explanations?.textContent).toContain('真实结果指标');
    } finally {
      act(() => root.unmount());
      document.body.removeChild(container);
    }
  });

  it('将雷达与洞察作为主列，将三个支持图表作为同一右侧列', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const Story = meta.component;
    if (!Story) throw new Error('Story component is required');

    try {
      act(() => root.render(<Story />));
      const charts = container.querySelector('[data-reading-chart-layout]');
      const primary = charts?.querySelector('[data-reading-primary-column]');
      const supporting = charts?.querySelector('[data-reading-supporting-column]');
      const secondary = charts?.querySelector('[data-reading-secondary-charts]');
      expect(charts?.children).toHaveLength(2);
      expect(primary?.children).toHaveLength(2);
      expect(supporting?.children).toHaveLength(2);
      expect(primary?.children[0].querySelector('[data-single-card-radar-stage]')).toBeTruthy();
      expect(primary?.children[1].hasAttribute('data-reading-dimension-insights')).toBe(true);
      expect(supporting?.children[0].hasAttribute('data-reading-secondary-charts')).toBe(true);
      expect(supporting?.children[1].hasAttribute('data-reading-leverage-panel')).toBe(true);
      expect(secondary?.querySelectorAll('[data-single-card-chart]')).toHaveLength(2);
      expect(primary?.children[1].querySelectorAll('[data-reading-metric]')).toHaveLength(3);
      expect(primary?.children[1].querySelector('[data-reading-insight-focus]')?.textContent)
        .toContain('说服力');
      expect(primary?.children[1].querySelectorAll('[data-reading-radar-explanation-card]')).toHaveLength(2);
      expect(supporting?.children[1].querySelector('[data-reading-leverage-plot]')).toBeTruthy();
      expect(charts?.querySelectorAll('[data-single-card-chart]')).toHaveLength(4);
      const stage = container.querySelector('[data-single-card-radar-stage]');
      expect(stage?.firstElementChild?.getAttribute('data-single-card-radar-plot')).not.toBeNull();
      expect(stage?.querySelector('[data-reading-radar-inspector]')).toBeNull();
      const details = container.querySelector('[data-reading-review-details]');
      expect(details?.querySelector('[data-candidate-dimension-workspace]')).toBeTruthy();
      expect(details?.querySelector('[data-full-rewrite]')).toBeTruthy();
      expect(details?.querySelector('[data-reading-dimension-selector]')?.querySelectorAll('button')).toHaveLength(5);
    } finally {
      act(() => root.unmount());
      document.body.removeChild(container);
    }
  });

  it('左右图表列上下对齐，右侧三张图表均分整列高度', () => {
    expect(readingFlowStyles).toMatch(
      /\.single-card-review-reading-flow__charts\s*\{[^}]*align-items:\s*stretch/s
    );
    expect(readingFlowStyles).toMatch(
      /\.single-card-review-reading-flow__charts\s*>\s*\[data-reading-primary-column\]\s*\{[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)\s+auto/s
    );
    expect(readingFlowStyles).toMatch(
      /\.single-card-review-reading-flow__charts\s*>\s*\[data-reading-supporting-column\]\s*\{[^}]*grid-template-rows:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s
    );
    expect(readingFlowChartStyles).toMatch(
      /\[data-reading-secondary-charts\]\s*\{[^}]*display:\s*contents/s
    );
    expect(readingFlowChartStyles).toMatch(
      /\[data-reading-leverage-panel\]\s*\{[^}]*display:\s*contents/s
    );
    expect(readingFlowStyles).toMatch(
      /@container\s+reading-body\s*\(max-width:\s*740px\)[\s\S]*?\.single-card-review-reading-flow__charts\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s
    );
  });

  it('摘要三卡采用等宽列，并在窄屏纵向堆叠', () => {
    expect(readingFlowGroupStyles).toMatch(
      /\.reading-flow-summary-group\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s
    );
    expect(readingFlowGroupStyles).toMatch(
      /\.reading-flow-summary-group\s*\{[^}]*align-items:\s*stretch/s
    );
    expect(readingFlowGroupStyles).toMatch(
      /@media\s*\(max-width:\s*600px\)[\s\S]*?\.reading-flow-summary-group\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s
    );
    expect(readingFlowGroupStyles).not.toMatch(
      /@media\s*\(max-width:\s*900px\)[\s\S]*?\.reading-flow-summary-group/
    );
    expect(readingFlowStyles).toMatch(
      /@container\s+reading-dimension-insights\s*\(max-width:\s*500px\)[\s\S]*?\.reading-flow-radar__explanations\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s
    );
  });

  it('改写双卡桌面同高，窄容器堆叠以维持阅读宽度', () => {
    expect(readingFlowStyles).toMatch(
      /\.reading-flow-radar__explanations\s*\{[^}]*align-items:\s*stretch/s
    );
    expect(readingFlowGroupStyles).toMatch(
      /\.candidate-review-diagnosis-copy__entries\s*\{[^}]*align-items:\s*stretch/s
    );
    expect(readingFlowGroupStyles).toMatch(
      /\.reading-flow-details-group__rewrites\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*3fr\)\s+minmax\(0,\s*5fr\)[^}]*align-items:\s*stretch/s
    );
    expect(readingFlowGroupStyles).toMatch(
      /@container\s+reading-details\s*\(max-width:\s*760px\)[\s\S]*?\.reading-flow-details-group__rewrites\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s
    );
    expect(readingFlowGroupStyles).toMatch(
      /\.reading-flow-details-group__toolbar\s*\{[^}]*grid-template-columns:\s*max-content\s+minmax\(0,\s*1fr\)[^}]*justify-content:\s*start/s
    );
    expect(readingFlowGroupStyles).toMatch(
      /\.reading-flow-details-group\s+\.single-card-review-reading-flow__dimensions\s*\{[^}]*width:\s*100%[^}]*justify-self:\s*stretch/s
    );
  });

  it('将五项维度分数固定在雷达轴外围，中心只保留总分', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const Story = meta.component;
    if (!Story) throw new Error('Story component is required');

    try {
      act(() => root.render(<Story />));
      const radar = container.querySelector<HTMLElement>(
        '[data-single-card-radar-plot]'
      );
      const labels = radar?.querySelectorAll('[data-reading-radar-axis-select]');
      expect(labels).toHaveLength(5);
      expect([...labels ?? []].map(label => label.textContent?.trim())).toEqual(
        expect.arrayContaining([
          expect.stringContaining('切题度'),
          expect.stringContaining('可靠性'),
          expect.stringContaining('完整度'),
          expect.stringContaining('说服力'),
          expect.stringContaining('清晰度'),
        ])
      );
      const axisLabels = [...(labels ?? [])];
      const labelRadii = axisLabels.map(label => Number(label.getAttribute('data-label-radius')));
      expect(new Set(labelRadii).size).toBe(1);
      expect(axisLabels.every(label => label.getAttribute('data-label-placement') === 'perimeter')).toBe(true);
      expect(radar?.dataset.radarLayout).toBe('square');
      const plotRadius = Number(radar?.dataset.radarPlotRadius);
      expect(plotRadius).toBeGreaterThan(0);
      expect(plotRadius).toBeLessThanOrEqual(42);
      expect(Number(radar?.querySelector('[data-reading-radar-canvas]')?.getAttribute('data-radar-emphasis-scale')))
        .toBeGreaterThan(0);
      expect(radar?.querySelector('[data-radar-summary]')?.textContent).toContain('70');
    } finally {
      act(() => root.unmount());
      document.body.removeChild(container);
    }
  });

  it('让雷达画布高度跟随容器宽度，并在卸载时解除观察', () => {
    let plotWidth = 420;
    let onResize: ResizeObserverCallback | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal('ResizeObserver', class {
      private isRadar = false;
      constructor(private callback: ResizeObserverCallback) {}
      observe(element: Element) {
        if (element.hasAttribute('data-single-card-radar-plot')) {
          this.isRadar = true;
          onResize = this.callback;
        }
      }
      disconnect() { if (this.isRadar) disconnect(); }
    });
    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    const bounds = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return this.hasAttribute('data-single-card-radar-plot')
          ? new DOMRect(0, 0, plotWidth, plotWidth)
          : originalRect.call(this);
      });
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const StoryComponent = meta.component;
    if (!StoryComponent) throw new Error('Story component is required');
    const renderedHeight = () => container.querySelector(
      '[data-single-card-radar-plot] [data-rendered-chart-height]'
    )?.getAttribute('data-rendered-chart-height');

    try {
      act(() => root.render(<StoryComponent />));
      expect(renderedHeight()).toBe('420');
      plotWidth = 360;
      act(() => onResize?.([], {} as ResizeObserver));
      expect(renderedHeight()).toBe('360');
    } finally {
      act(() => root.unmount());
      document.body.removeChild(container);
      bounds.mockRestore();
      vi.unstubAllGlobals();
    }
    expect(disconnect).toHaveBeenCalledOnce();
  });
});
