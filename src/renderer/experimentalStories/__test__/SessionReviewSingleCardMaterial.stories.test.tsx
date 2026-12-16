// @vitest-environment jsdom
// 中文：确认整轮复盘视觉实验只比较样式，不替换生产数据与内容结构。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ ariaLabel }: { ariaLabel: string }) => (
    <div aria-label={ariaLabel} data-testid="session-review-chart" />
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

describe('SessionReviewSingleCardMaterial story', () => {
  it('提供生产基线和单卡视觉语言两个可比较入口', () => {
    expect(sessionReviewStories).toHaveProperty('ProductionBaseline');
    expect(sessionReviewStories).toHaveProperty('SingleCardVisualLanguage');
    expect(sessionReviewStories.default.title).toBe(
      'Experimental/Session Review/Single Card Visual Language'
    );
  });

  it('实验版复用完整生产报告结构与同一数据，不改变章节顺序', () => {
    const StoryComponent = sessionReviewStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session review visual experiment component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StoryComponent variant="single-card" />));

    expect(container.querySelector('[data-session-review-visual-experiment]'))
      .toBeTruthy();
    expect(container.querySelectorAll('[data-session-report-chart]')).toHaveLength(5);
    expect(container.querySelector('[data-session-question-report]')).toBeTruthy();
    expect(container.querySelector('[data-session-dimension-report]')).toBeTruthy();
    expect(container.querySelector('[data-session-study-plan]')).toBeTruthy();
    expect(visualStyles).toMatch(
      /\.session-review-single-card-visual\[data-session-review-visual-variant="single-card"\]\s+\[data-session-report-chart\]/
    );
    expect(container.textContent).toContain('整轮复盘报告');
  });

  it('实验版复用正式单题雷达绘图与四张整轮数据微图', () => {
    const StoryComponent = sessionReviewStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session review visual experiment component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StoryComponent variant="single-card" />));

    expect(
      container.querySelector(
        '[data-session-review-radar] .candidate-card-review-radar'
      )
    ).toBeTruthy();
    expect(
      container.querySelector(
        '[data-session-review-radar] .candidate-card-review-radar__plot [data-radar-axis-controls]'
      )
    ).toBeTruthy();
    expect(
      container.querySelector(
        '[data-session-review-radar] [data-reading-radar-axis-labels]'
      )
    ).toBeNull();
    expect(
      container.querySelector(
        '[data-session-review-radar] .candidate-card-review-radar__center [data-total-score] strong'
      )?.textContent
    ).toBe('75');
    expect(
      container.querySelectorAll('[data-session-insight-chart-card]')
    ).toHaveLength(4);
    expect(
      container.querySelectorAll('[data-session-insight-volatility-row]')
    ).toHaveLength(5);
    expect(
      container.querySelectorAll('[data-session-insight-momentum-row]')
    ).toHaveLength(5);
    expect(
      container.querySelectorAll('[data-session-insight-leverage-row]')
    ).toHaveLength(5);
    expect(visualStyles).toMatch(
      /\[data-session-review-radar\][\s\S]*?grid-column:\s*1\s*\/\s*span 7/
    );
    expect(visualStyles).toMatch(
      /\[data-session-insight-chart-card\][\s\S]*?background:\s*var\(--session-review-weak-surface\)/
    );
  });

  it('标题统一规则只作用于实验版，不改写叙述区与生产组件', () => {
    expect(visualStyles).toMatch(
      /\.session-review-single-card-visual\[data-session-review-visual-variant="single-card"\][\s\S]*?:is\(/
    );
    expect(visualStyles).not.toMatch(
      /\[data-review-insight-surface\]\s*\{[^}]*background:/
    );
    expect(visualStyles).toMatch(/\[data-review-narrative-summary\]/);
  });

  it('将五项摘要微图排成等宽单行，并统一为紧凑弱卡材质', () => {
    expect(visualStyles).toMatch(
      /\[data-session-kpi-grid\][\s\S]*?grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /\[data-session-kpi-card="metric"\][\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)\s+48px[\s\S]*?min-height:\s*84px[\s\S]*?background:\s*var\(--session-review-weak-surface\)/
    );
    expect(visualStyles).toMatch(
      /\[data-session-kpi-visual\][\s\S]*?width:\s*48px[\s\S]*?height:\s*48px/
    );
    expect(visualStyles).not.toMatch(
      /\[data-session-kpi-card="supporting"\]/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*959px\)[\s\S]*?\[data-session-kpi-grid\][\s\S]*?grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)[\s\S]*?\[data-session-kpi-card="metric"\][\s\S]*?grid-column:\s*span 2[\s\S]*?:nth-child\(4\)[\s\S]*?grid-column:\s*2\s*\/\s*span 2[\s\S]*?:nth-child\(5\)[\s\S]*?grid-column:\s*4\s*\/\s*span 2/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*720px\)[\s\S]*?\[data-session-kpi-grid\][\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)[\s\S]*?\[data-session-kpi-card="metric"\]:nth-child\(4\)[\s\S]*?grid-column:\s*1\s*\/\s*-1[\s\S]*?:nth-child\(5\)[\s\S]*?grid-column:\s*1\s*\/\s*-1/
    );
  });

  it('每张顶部指标卡左侧放文字、右侧放尺寸克制的语义图表', () => {
    const StoryComponent = sessionReviewStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session review visual experiment component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StoryComponent variant="single-card" />));

    const cards = Array.from(
      container.querySelectorAll('[data-session-kpi-card="metric"]')
    );
    expect(cards).toHaveLength(5);
    for (const card of cards) {
      expect(card.querySelector('[data-session-kpi-copy]')).toBeTruthy();
      expect(card.querySelector('[data-session-kpi-visual]')).toBeTruthy();
    }

    expect(
      container.querySelector('[data-session-kpi-visual="overall-score"] svg')
    ).toBeTruthy();
    expect(
      container.querySelectorAll('[data-session-kpi-coverage-dot]')
    ).toHaveLength(9);
    expect(
      container.querySelectorAll(
        '[data-session-kpi-coverage-dot][data-included="false"]'
      )
    ).toHaveLength(1);
    expect(
      container.querySelectorAll(
        '[data-session-kpi-visual="score-trend"] [data-session-kpi-point]'
      )
    ).toHaveLength(8);
    expect(
      container.querySelectorAll(
        '[data-session-kpi-visual="score-spread"] [data-session-kpi-point]'
      )
    ).toHaveLength(8);
    expect(
      container.querySelectorAll('[data-session-kpi-dimension-bar]')
    ).toHaveLength(5);
  });

  it('整轮复盘的卡片标题统一字号字重行高，并从卡片顶部开始', () => {
    const titleRule = visualStyles.match(
      /\/\* 中文：实验版统一所有卡片标题的字体与起始位置。 \*\/([\s\S]*?)(?=\/\* 中文：|$)/
    )?.[1];
    const radarHeaderRule = visualStyles.slice(
      visualStyles.lastIndexOf(
        '/* 中文：雷达标题与图例沿卡片安全内边距对齐。 */'
      )
    );

    expect(titleRule).toBeTruthy();
    expect(titleRule).toContain('[data-session-review-radar] h4');
    expect(titleRule).toContain('[data-session-report-chart] h4');
    expect(titleRule).toContain('[data-session-insight-chart-card]');
    expect(titleRule).toContain('[data-session-kpi-card="metric"]');
    expect(titleRule).toContain('[data-session-active-dimension] h5');
    expect(titleRule).toContain('[data-session-report-conclusions] > article h4');
    expect(titleRule).toContain('[data-session-priority-card] h5');
    expect(titleRule).toContain('[data-session-study-phase] h5');
    expect(titleRule).toMatch(/font-size:\s*14px\s*!important/);
    expect(titleRule).toMatch(/font-weight:\s*600\s*!important/);
    expect(titleRule).toMatch(/line-height:\s*20px\s*!important/);
    expect(titleRule).toMatch(/text-align:\s*left/);
    expect(radarHeaderRule).toMatch(
      /@media\s*\(min-width:\s*960px\)[\s\S]*?\[data-session-review-radar\][\s\S]*?>\s*\[data-chart-panel-header\]\s*\{\s*inset:\s*14px 14px auto;/
    );
    expect(visualStyles).toMatch(
      /\.session-review-insight-chart-card--balanced\s+\.session-review-insight-chart-header\s*\{[^}]*align-self:\s*start;[^}]*align-content:\s*start;/
    );
  });

  it('合并重复的有效题目指标，并在覆盖率卡完整保留题数信息', () => {
    expect(visualStyles).toMatch(
      /section\[aria-label\]:not\(\[data-session-kpi-grid\]\):not\(\s*\[data-session-insight-charts\]\s*\)\s*\{\s*display:\s*none\s*!important/
    );

    const StoryComponent = sessionReviewStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session review visual experiment component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StoryComponent variant="single-card" />));

    expect(container.querySelectorAll('[data-session-kpi-card]')).toHaveLength(5);
    expect(
      container.querySelectorAll('[data-session-kpi-card="metric"]')
    ).toHaveLength(5);
    expect(container.querySelector('[data-session-kpi-visual="overall-score"]'))
      .toBeTruthy();
    expect(container.querySelector('[data-session-kpi-visual="coverage"]'))
      .toBeTruthy();
    expect(container.querySelectorAll('[data-session-kpi-coverage-dot]'))
      .toHaveLength(9);
    expect(
      container.querySelector('[data-session-kpi-visual="valid-questions"]')
    ).toBeNull();
    expect(
      container.querySelectorAll('[data-session-kpi-visual="score-trend"] [data-session-kpi-point]')
    ).toHaveLength(8);
    expect(
      container.querySelectorAll('[data-session-kpi-visual="score-spread"] [data-session-kpi-point]')
    ).toHaveLength(8);
    expect(container.textContent).toContain('89%');
    expect(container.textContent).toContain('8 / 9');
    expect(container.textContent).toContain('未纳入 1 题');
    expect(
      container.querySelectorAll('[data-session-kpi-visual]')
    ).toHaveLength(5);
  });

  it('微图使用主题中真实存在的图表色令牌，亮暗主题都有足够对比', () => {
    expect(visualStyles).toMatch(/\[data-session-kpi-line\][\s\S]*?stroke:\s*var\(--ui-text-secondary\)/);
    expect(visualStyles).toMatch(/\[data-session-kpi-visual="score-spread"\][\s\S]*?circle[\s\S]*?stroke:\s*var\(--ui-surface-raised\)/);
    expect(visualStyles).not.toContain('var(--ui-series-3)');
    expect(visualStyles).not.toContain('var(--ui-border-strong)');
  });

  it('雷达与四张摘要图表共用顶部行，避免阶段图被挤出造成空白', () => {
    expect(visualStyles).toMatch(
      /\[data-session-review-radar\]\s*\{[^}]*height:\s*auto;[^}]*min-height:\s*0;[^}]*padding:\s*0;[^}]*overflow:\s*visible;/
    );
    expect(visualStyles).not.toContain('--reading-radar-plot-limit');
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\][\s\S]*?margin-top:\s*8px\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-review-radar\][\s\S]*?grid-column:\s*1\s*\/\s*span 6[\s\S]*?grid-row:\s*5\s*;/
    );
    expect(visualStyles).toMatch(
      /\[data-session-insight-charts\][\s\S]*?grid-column:\s*7\s*\/\s*-1[\s\S]*?grid-row:\s*5\s*;[\s\S]*?grid-template-rows:\s*repeat\(2,\s*auto\)[\s\S]*?align-self:\s*center/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\]\s*>\s*:nth-child\(3\)[\s\S]*?grid-column:\s*8\s*\/\s*-1[\s\S]*?grid-row:\s*6/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\]\s*>\s*:nth-child\(4\)[\s\S]*?grid-column:\s*1\s*\/\s*span 7[\s\S]*?grid-row:\s*6/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\]\s*>\s*:nth-child\(5\)[\s\S]*?grid-column:\s*1\s*\/\s*span 7[\s\S]*?grid-row:\s*7/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\]\s*>\s*:nth-child\(6\)[\s\S]*?grid-column:\s*8\s*\/\s*-1[\s\S]*?grid-row:\s*7/
    );
    expect(visualStyles).not.toMatch(/transform:\s*scale\(1\.08\)/);
    expect(visualStyles).toMatch(
      /\[data-session-capability-stability\][\s\S]*?>\s*div\s*>\s*div\s*\{\s*height:\s*340px\s*!important/
    );
  });

  it('让微图按固定紧凑绘图区呈现，不吸收卡片多余高度', () => {
    expect(visualStyles).toMatch(
      /\[data-session-insight-chart-card\]\s*\{[^}]*min-height:\s*188px;/
    );
    expect(visualStyles).toMatch(
      /\.session-review-insight-plot\s*\{[^}]*flex:\s*0\s+0\s+auto;[^}]*margin-top:\s*6px;/
    );
    expect(visualStyles).toMatch(
      /\.session-review-insight-plot--gap\s*\{[^}]*height:\s*34px;/
    );
    expect(visualStyles).toMatch(
      /\.session-review-insight-plot--rows\s*\{[^}]*height:\s*82px;[^}]*grid-template-rows:\s*repeat\(5,\s*minmax\(14px,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /\.session-review-insight-plot--momentum\s*\{[^}]*height:\s*72px;[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /\.session-review-insight-plot--priority\s*\{[^}]*height:\s*84px;[^}]*grid-template-columns:\s*repeat\(5,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /\[data-insight-gap-point\]\s*\{[^}]*width:\s*10px;[^}]*height:\s*10px;[^}]*border-radius:\s*50%/
    );
    expect(visualStyles).not.toContain('[data-insight-track]');
    expect(visualStyles).toMatch(
      /\.session-review-insight-range-row[\s\S]*?min-height:\s*17px;/
    );
    expect(visualStyles).toMatch(
      /\.session-review-insight-momentum-column\s*\{[^}]*grid-template-rows:\s*auto\s+minmax\(36px,\s*1fr\)\s+auto/
    );
  });

  it('把评分图例固定在雷达卡右上，不挤占绘图区的垂直空间', () => {
    expect(visualStyles).toMatch(
      /\[data-session-review-radar\][\s\S]*?\.candidate-card-review-radar__scale\s*\{[^}]*position:\s*absolute;[^}]*top:\s*0;[^}]*right:\s*0;/
    );
    expect(visualStyles).toMatch(
      /\[data-session-review-radar\][\s\S]*?\.candidate-card-review-radar\s*>\s*\[data-chart-panel-header\]\s*>\s*div:first-child\s*\{[^}]*width:\s*calc\(50%\s*-\s*52px\);/
    );
    expect(visualStyles).toMatch(
      /\[data-session-review-radar\]\s*\.candidate-card-review-radar\s*\{[^}]*height:\s*calc\(22rem\s*\+\s*18px\);/
    );
  });

  it('把逐题走势和稳定区间卡在顶部，维度选择与双图及三项诊断形成一个组合区', () => {
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\]\s*>\s*:nth-child\(4\)[\s\S]*?grid-column:\s*span 7/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\]\s*>\s*:nth-child\(5\)[\s\S]*?grid-column:\s*span 5/
    );
    expect(visualStyles).toMatch(
      /\[data-session-active-dimension\][\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /\[data-session-dimension-report\][\s\S]*?>\s*div:nth-child\(3\)[\s\S]*?grid-row:\s*1/
    );
  });

  it('让实验弱卡接近单卡材质，使用可见但克制的描边与内高光', () => {
    expect(visualStyles).toMatch(/--session-review-weak-border:[\s\S]*?68%/);
    expect(visualStyles).toMatch(/--session-review-weak-surface:[\s\S]*?68%/);
    expect(visualStyles).toMatch(
      /box-shadow:\s*var\(--ui-shadow-xs\),\s*inset 0 1px 0/
    );
  });

  it('为整轮卡片内容保留安全内边距，并让雷达面板复用弱卡材质', () => {
    expect(visualStyles).toMatch(
      /\.session-review-single-card-visual\[data-session-review-visual-variant="single-card"\]\s+\.session-review-single-card-visual__surface\s*\{[^}]*padding:\s*clamp\(20px,\s*2vw,\s*28px\);/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*720px\)[\s\S]*?\.session-review-single-card-visual\[data-session-review-visual-variant="single-card"\]\s+\.session-review-single-card-visual__surface\s*\{[^}]*padding:\s*14px;/
    );
    expect(visualStyles).toMatch(
      /\[data-session-review-radar\]\s+section\[data-single-card-chart\]\s*\{[^}]*border:\s*1px solid var\(--session-review-weak-border\) !important;[^}]*background:\s*var\(--session-review-weak-surface\) !important;[^}]*box-shadow:[^}]*var\(--session-review-weak-highlight\) !important;/
    );
  });

  it('让实验画布本身承接全屏预览的纵向滚动', () => {
    const rootRule = visualStyles.match(
      /\.session-review-single-card-visual\s*\{([^}]+)\}/
    )?.[1];

    expect(rootRule).toContain('height: 100vh;');
    expect(rootRule).toContain('overflow-y: auto;');
  });

  it('中等桌面仍用对称图表组，阶段对照与当前诊断并排而不制造整行空白', () => {
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)\s*and\s*\(max-width:\s*1279px\)[\s\S]*?\[data-session-report-overview\][\s\S]*?grid-template-columns:\s*repeat\(12,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)\s*and\s*\(max-width:\s*1279px\)[\s\S]*?\[data-session-report-overview\][\s\S]*?>\s*:nth-child\(5\)[\s\S]*?grid-column:\s*span 7[\s\S]*?>\s*:nth-child\(6\)[\s\S]*?grid-column:\s*span 5/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)\s*and\s*\(max-width:\s*1279px\)[\s\S]*?\[data-session-report-overview\]\s*>\s*:nth-child\(3\),[\s\S]*?>\s*:nth-child\(4\)\s*\{\s*grid-column:\s*span 6/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)\s*and\s*\(max-width:\s*1279px\)[\s\S]*?\[data-session-report-conclusions\][\s\S]*?>\s*article:first-child[\s\S]*?grid-column:\s*span 6[\s\S]*?>\s*article:not\(:first-child\)[\s\S]*?grid-column:\s*span 3/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)\s*and\s*\(max-width:\s*1279px\)[\s\S]*?\[data-session-question-report\][\s\S]*?>\s*div:nth-child\(2\)[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)\s*and\s*\(max-width:\s*1279px\)[\s\S]*?\[data-session-dimension-report\][\s\S]*?>\s*div:nth-child\(2\)[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/
    );
  });

  it('将题目选择做成四列等宽卡片，并在窄屏自然折行为两列', () => {
    expect(visualStyles).toMatch(
      /\[data-session-card-select\][\s\S]*?min-width:\s*0[\s\S]*?white-space:\s*normal/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)[\s\S]*?div:has\(>\s*\[data-session-card-select\]\)[\s\S]*?display:\s*grid[\s\S]*?grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)[\s\S]*?overflow:\s*visible/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*720px\)[\s\S]*?div:has\(>\s*\[data-session-card-select\]\)[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/
    );
  });

  it('压缩阶段对照图高度，诊断内容改为两栏并把行动建议放入对应行', () => {
    expect(visualStyles).toMatch(
      /\[data-session-capability-change\]\s*>\s*div:first-child[\s\S]*?height:\s*236px\s*!important/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*960px\)[\s\S]*?\[data-session-capability-diagnosis\][\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)[\s\S]*?\[data-session-diagnosis-action\][\s\S]*?grid-column:\s*2/
    );
  });

  it('维度诊断只呈现当前概况、分布来源、前后变化与行动三组真实字段', () => {
    const StoryComponent = sessionReviewStories.default.component;
    if (!StoryComponent) {
      throw new Error('Session review visual experiment component is required');
    }

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<StoryComponent variant="single-card" />));

    const diagnosis = container.querySelector('[data-diagnosis-card]');
    expect(diagnosis?.querySelectorAll('[data-diagnosis-chart]')).toHaveLength(3);
    expect(diagnosis?.querySelectorAll('[data-diagnosis-capacity-ring]')).toHaveLength(3);
    expect(diagnosis?.querySelector('[data-diagnosis-range-whisker]')).toBeTruthy();
    expect(diagnosis?.querySelectorAll('[data-diagnosis-range-extreme]')).toHaveLength(2);
    expect(diagnosis?.querySelectorAll('[data-diagnosis-stage-bar]')).toHaveLength(2);
    expect(diagnosis?.querySelector('[data-diagnosis-ai-action]')).toBeTruthy();
  });

  it('让维度诊断与同排图表等高，并用统一卡片标题和上下分区消除外部空白', () => {
    const compactLayout = visualStyles.slice(
      visualStyles.lastIndexOf(
        '/* 中文：维度诊断卡与同排图表等高'
      )
    );

    expect(compactLayout).toMatch(
      /\[data-session-capability-diagnosis\]\s*\{[^}]*position:\s*relative;[^}]*align-self:\s*stretch\s*!important;[^}]*padding:\s*38px\s+14px\s+14px\s*!important;[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1\.2fr\)\s*!important;[^}]*grid-template-rows:\s*minmax\(0,\s*1fr\)\s+auto\s*!important;/
    );
    expect(compactLayout).toMatch(
      /\[data-session-capability-diagnosis\]\s*>\s*section:nth-child\(3\)\s*\{[^}]*grid-column:\s*1\s*\/\s*-1;/
    );
    expect(compactLayout).toMatch(
      /\[data-session-capability-diagnosis\]\s*>\s*section:nth-child\(-n\s*\+\s*2\)\s*\{[^}]*align-self:\s*center;/
    );
    expect(compactLayout).toMatch(
      /\[data-session-capability-diagnosis\]\s*>\s*section:first-child\s*>\s*div:nth-child\(2\)\s*>\s*p:first-child\s*\{[^}]*position:\s*absolute;[^}]*top:\s*14px;[^}]*left:\s*14px;/
    );
  });

  it('为稀疏的五点杠杆散点图增加有效绘图区，而不改变坐标范围', () => {
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\]\s*>\s*\[data-session-report-chart\]:last-child\s+\[data-review-chart-content\]\s*>\s*div:has\(\[data-chart-frame\]\)[\s\S]*?height:\s*248px\s*!important/
    );
  });

  it('趋势确定性结论与 AI 补充使用同一弱卡材质，并按内容 5:7 分配', () => {
    expect(visualStyles).toMatch(
      /:has\(>\s*\[data-session-deterministic-trend\]\)[\s\S]*?grid-template-columns:\s*minmax\(0,\s*5fr\)\s+minmax\(0,\s*7fr\)/
    );
    expect(visualStyles).toMatch(
      /\[data-session-deterministic-trend\][\s\S]*?background:\s*var\(--session-review-weak-surface\)\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-ai-trend-supplement\][\s\S]*?background:\s*var\(--session-review-weak-surface\)\s*!important/
    );
  });

  it('逐题与维度图表、优先复习卡按同级内容等宽排列', () => {
    expect(visualStyles).toMatch(
      /\[data-session-priority-card\][\s\S]*?grid-column:\s*span 4/
    );
    expect(visualStyles).toMatch(
      /\[data-session-dimension-report\][\s\S]*?>\s*div:nth-child\(2\)[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/
    );
  });

  it('保留一张主卡并将内层表面降为弱卡，叙述不再使用长胶囊', () => {
    expect(visualStyles).toMatch(
      /\[data-review-narrative-summary\][\s\S]*?border:\s*0\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-review-narrative-summary\][\s\S]*?background:\s*transparent\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-overview\][\s\S]*?border-top:\s*0\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-review-card\][\s\S]*?section\[aria-label\][\s\S]*?border:\s*0\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-capability-diagnosis\]\s*>\s*section[\s\S]*?background:\s*transparent\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-report-conclusions\]\s*>\s*article\s*\+\s*article[\s\S]*?border-left:\s*0\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-review-provenance\][\s\S]*?border:\s*0\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-card-select\][\s\S]*?border:\s*0\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-dimension-select\][\s\S]*?border:\s*0\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-capability-aggregate\][\s\S]*?background:\s*transparent\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-aggregate-insight\][\s\S]*?background:\s*var\(--session-review-weak-surface\)\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-capability-aggregate\][\s\S]*?align-self:\s*center[\s\S]*?grid-template-rows:\s*repeat\(2,\s*minmax\(108px,\s*auto\)\)/
    );
    expect(visualStyles).toMatch(
      /\[data-session-priority-card\][\s\S]*?background:\s*var\(--session-review-weak-surface\)\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-study-phase\][\s\S]*?background:\s*var\(--session-review-weak-surface\)\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-deterministic-trend\][\s\S]*?border-color:\s*var\(--session-review-weak-border\)\s*!important/
    );
    expect(visualStyles).toMatch(
      /\[data-session-ai-trend-supplement\][\s\S]*?border:\s*1px solid var\(--session-review-weak-border\)\s*!important/
    );
  });

  it('按内容重要性错落排布宽屏卡片，并在中等宽度回到可读的双列', () => {
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*1280px\)[\s\S]*?\[data-session-report-overview\][\s\S]*?>\s*:nth-child\(1\)[\s\S]*?grid-column:\s*span 7[\s\S]*?>\s*:nth-child\(2\)[\s\S]*?grid-column:\s*span 5/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(min-width:\s*1280px\)[\s\S]*?\[data-session-report-conclusions\][\s\S]*?>\s*article:first-child[\s\S]*?grid-column:\s*span 6[\s\S]*?>\s*article:not\(:first-child\)[\s\S]*?grid-column:\s*span 3/
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*720px\)[\s\S]*?\[data-session-report-overview\][\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/
    );
  });
});
