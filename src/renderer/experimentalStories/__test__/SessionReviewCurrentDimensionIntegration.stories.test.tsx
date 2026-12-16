// @vitest-environment jsdom
// 中文：验证新维度诊断卡嵌入完整整轮报告时替换旧块而不丢失其他章节。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({
    ariaLabel,
    height,
  }: {
    ariaLabel: string;
    height?: number | string;
  }) => (
    <div
      aria-label={ariaLabel}
      data-chart-height={height}
      data-testid="session-review-chart"
    />
  ),
}));

import * as sessionReviewStories from '../SessionReviewSingleCardMaterial.stories';

const visualStyles = readFileSync(
  'src/renderer/experimentalStories/sessionReviewSingleCardMaterial.css',
  'utf8'
);
const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('整轮复盘当前维度诊断集成 Story', () => {
  it('提供完整报告中的维度诊断布局入口', () => {
    expect(sessionReviewStories).toHaveProperty(
      'IntegratedCurrentDimensionDiagnosis'
    );
    expect(sessionReviewStories).toHaveProperty('IntegratedNextSectionPolished');
  });

  it('在保留整轮章节的同时呈现一张诊断卡和三栏图表', () => {
    const StoryComponent = sessionReviewStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session review visual experiment component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StoryComponent variant="integrated-diagnosis" />));

    expect(
      container.querySelector('[data-session-dimension-diagnosis]')
    ).toBeTruthy();
    expect(container.querySelectorAll('[data-diagnosis-card]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-diagnosis-chart]')).toHaveLength(3);
    expect(container.querySelector('[data-session-question-report]')).toBeTruthy();
    expect(container.querySelector('[data-session-dimension-report]')).toBeTruthy();
    expect(container.querySelector('[data-session-study-plan]')).toBeTruthy();
    expect(container.querySelectorAll('[data-session-report-chart]')).toHaveLength(5);
  });

  it('只在集成入口隐藏重复的旧诊断块并让新卡占据完整报告行', () => {
    expect(visualStyles).toMatch(
      /\[data-session-review-layout="integrated-diagnosis"\]\s+\[data-session-report-overview\]\s*>\s*:nth-child\(3\),[\s\S]*?\[data-session-review-layout="integrated-diagnosis"\]\s+\[data-session-report-overview\]\s*>\s*:nth-child\(4\)\s*\{[^}]*display:\s*none\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-current-dimension-diagnosis-integration\][\s\S]*?grid-column:\s*1\s*\/\s*-1;[\s\S]*?grid-row:\s*6/
    );
    expect(visualStyles).toMatch(
      /\[data-current-dimension-diagnosis-integration\]\s+\.session-dimension-diagnosis[\s\S]*?background:\s*var\(--session-review-weak-surface\)/
    );
  });

  it('提供只在实验入口启用的趋势与改进杠杆局部优化版', () => {
    const StoryComponent = sessionReviewStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session review visual experiment component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StoryComponent variant="next-section-polished" />));

    expect(
      container.querySelector('[data-session-review-chart-layout]')
    ).toBeTruthy();
    expect(container.querySelector('[data-session-dimension-diagnosis]')).toBeTruthy();
    expect(container.querySelector('[data-session-report-conclusions]')).toBeTruthy();
    const overview = container.querySelector('[data-session-report-overview]');
    const trendInsights = overview?.querySelector(
      ':scope > [data-session-review-trend-insights]'
    );
    const overviewChartPanels = overview?.querySelectorAll(
      ':scope > [data-session-report-chart]'
    );
    const trendPanel = overviewChartPanels?.[0];
    const leveragePanel = overviewChartPanels?.[1];
    const trendInsightCards = trendInsights?.querySelector(
      '[data-session-review-trend-insight-cards]'
    );
    const branchConnector = trendInsights?.querySelector(
      '[data-session-review-trend-connector]'
    );
    expect(trendInsights?.parentElement).toBe(overview);
    expect(trendInsights?.querySelector('header')).toBeNull();
    expect(branchConnector?.tagName.toLowerCase()).toBe('svg');
    expect(branchConnector?.getAttribute('aria-hidden')).toBe('true');
    expect(branchConnector?.querySelector('path')?.getAttribute('d')).toBe(
      'M25 0V18 M75 0V18'
    );
    expect(trendPanel?.compareDocumentPosition(trendInsights as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(trendInsights?.compareDocumentPosition(leveragePanel as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(
      trendInsightCards?.querySelectorAll(
        '[data-session-deterministic-trend], [data-session-ai-trend-supplement]'
      )
    ).toHaveLength(2);
    expect(
      trendPanel?.querySelector('[data-session-deterministic-trend]')
    ).toBeNull();
    const aiToggle = trendInsights?.querySelector<HTMLButtonElement>(
      '[data-session-ai-explanation-toggle]'
    );
    expect(aiToggle?.getAttribute('aria-expanded')).toBe('false');
    expect(
      trendInsights
        ?.querySelector('[data-session-ai-explanation-content]')
        ?.getAttribute('data-collapsed')
    ).toBe('true');
    act(() => aiToggle?.click());
    expect(aiToggle?.getAttribute('aria-expanded')).toBe('true');
    expect(
      trendInsights
        ?.querySelector('[data-session-ai-explanation-content]')
        ?.getAttribute('data-collapsed')
    ).toBe('false');
    expect(
      leveragePanel?.querySelector('[data-testid="session-review-chart"]')
        ?.getAttribute('data-chart-height')
    ).toBe('100%');
    expect(visualStyles).toMatch(
      /data-session-review-next-section-polished[\s\S]*?\[data-trend-series-legend\][\s\S]*?button[\s\S]*?border-radius:\s*4px/
    );
    expect(visualStyles).toMatch(
      /data-session-review-next-section-polished[\s\S]*?\[data-session-report-overview\]\s*>\s*:nth-child\(6\)\s*\{[^}]*grid-column:\s*1\s*\/\s*span\s*7;[^}]*grid-row:\s*8/
    );
    expect(visualStyles).toMatch(
      /data-session-review-next-section-polished[\s\S]*?\[data-session-report-overview\]\s*>\s*:nth-child\(7\)\s*\{[^}]*grid-column:\s*8\s*\/\s*-1;[^}]*grid-row:\s*7\s*\/\s*span\s*2/
    );
    expect(visualStyles).toMatch(
      /data-session-review-trend-connector[\s\S]*?path\s*\{[^}]*stroke:\s*currentColor/
    );
    expect(visualStyles).toMatch(
      /data-session-review-next-section-polished[\s\S]*?\[data-review-chart-content\][\s\S]*?flex:\s*1/
    );
  });

  it('将逐题总分并入趋势图，并把题目浏览改成单行滚动区', () => {
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)[\s\S]*?\[data-session-question-report\][\s\S]*?grid-template-areas:\s*"heading heading"\s*"selector selector"\s*"heatmap inspector"/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*div:nth-child\(2\)\s*\{\s*display:\s*contents\s*;\s*\}/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-chart\]:first-child\s*\{\s*display:\s*none\s*!important\s*;\s*\}/
    );
    expect(visualStyles).toMatch(
      /div:has\(>\s*\[data-session-card-select\]\)[\s\S]*?flex-wrap:\s*nowrap[\s\S]*?overflow-x:\s*auto/
    );
  });

  it('让当前题目主卡占满首行，其余两张辅卡并排在第二行', () => {
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);[^}]*grid-template-rows:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);[^}]*align-content:\s*stretch/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div:first-child\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div:nth-child\(2\)\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*2/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div:nth-child\(3\)\s*\{[^}]*grid-column:\s*2;[^}]*grid-row:\s*2/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)[\s\S]*?\[data-session-question-report\]\s*>\s*article\s*>\s*div\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);[^}]*grid-template-rows:\s*auto\s+auto\s+auto;[^}]*align-content:\s*start;[^}]*align-items:\s*start;[^}]*padding:\s*12px\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\][\s\S]{0,200}div:nth-child\(2\),[\s\S]{0,200}div:nth-child\(3\)\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div\s*>\s*p:first-child\s*\{[^}]*font-size:\s*14px\s*!important;[^}]*font-weight:\s*600\s*!important;[^}]*line-height:\s*20px\s*!important;[^}]*text-align:\s*left/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div:first-child\s*>\s*h5\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*2/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div:first-child\s*>\s*p:last-child\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*3/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div:nth-child\(2\)\s*>\s*p:last-child\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*2/
    );
    expect(visualStyles).toMatch(
      /\[data-session-question-report\]\s*>\s*article\s*>\s*div:nth-child\(3\)\s*>\s*p:nth-child\(3\)\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*3/
    );
  });

  it('在中等窄宽度保留主辅布局，窄窗口回退为单列', () => {
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*720px\)\s*and\s*\(max-width:\s*959px\)[\s\S]*?\[data-session-question-report\]\s*>\s*article\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*719px\)[\s\S]*?\[data-session-question-report\]\s*>\s*article\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/
    );
  });

  it('用四档评分色说明逐题总分柱，不再用灰色弱化图例', () => {
    expect(visualStyles).toMatch(
      /\[data-session-total-score-legend\]\s*>\s*span:first-child\s*\{[^}]*linear-gradient\([^}]*var\(--ui-status-error\)[^}]*var\(--ui-status-warning\)[^}]*var\(--ui-status-info\)[^}]*var\(--ui-status-success\)[^}]*opacity:\s*1/
    );
  });
});
