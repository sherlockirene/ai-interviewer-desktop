// 单题 ready 复盘的生产阅读层级与图表布局回归。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { CandidateCardReviewInsight } from '../CandidateCardReviewInsight';
import {
  buildCandidateCardDisplayModel,
  candidateCardReviewFixtures,
} from '../__storybooks__/singleCardReadyFixtures';

const roots: ReturnType<typeof createRoot>[] = [];
const readingLayoutCss = readFileSync(
  'src/renderer/features/interview/ui/reviewInsights/candidateCardReviewReadingLayout.css',
  'utf8'
);
const overviewSource = readFileSync(
  'src/renderer/features/interview/ui/reviewInsights/CandidateCardReviewOverview.tsx',
  'utf8'
);
const scoreRingChartSource = readFileSync(
  'src/renderer/shared/ui/primitives/charts/ScoreRingChart.tsx',
  'utf8'
);
const radarPlotSource = readFileSync(
  'src/renderer/features/interview/ui/reviewInsights/CandidateCardReviewRadarPlot.tsx',
  'utf8'
);

/** 使用正式 ready fixture 挂载生产单题复盘组件。 */
const renderCandidateReview = () => {
  const fixture = candidateCardReviewFixtures.medium;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <CandidateCardReviewInsight
        cardContext={{ order: 5, questionTitle: '跨团队协作与结果' }}
        derived={fixture.derived}
        displayModel={buildCandidateCardDisplayModel(fixture)}
        review={fixture.output}
        status="ready"
        title="单题复盘"
      />
    )
  );
  return { container, fixture };
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('CandidateCardReviewInsight reading layout', () => {
  it('摘要三卡始终等宽，标题与图例靠上角，放大后的雷达仍居中且不撑高卡片', () => {
    const summaryRule = readingLayoutCss.match(
      /section\[data-candidate-review-context\]\s*\{([^}]*)\}/s
    )?.[1];
    const radarCardRule = readingLayoutCss.match(
      /\.candidate-card-review-radar\s*\{([^}]*)\}/s
    )?.[1];
    const radarContentRule = readingLayoutCss.match(
      /\.candidate-card-review-radar\s+\.candidate-card-review-radar__content\[data-review-chart-content\]\s*\{([^}]*)\}/s
    )?.[1];
    const radarStageRule = readingLayoutCss.match(
      /\.candidate-card-review-radar__stage\s*\{([^}]*)\}/s
    )?.[1];
    const radarPlotRule = readingLayoutCss.match(
      /\.candidate-card-review-radar__plot\s*\{([^}]*)\}/s
    )?.[1];
    const radarHeaderRule = readingLayoutCss.match(
      /\.candidate-card-review-radar\s*>\s*\[data-chart-panel-header\]\s*\{([^}]*)\}/s
    )?.[1];
    const radarHeaderContentRule = readingLayoutCss.match(
      /\.candidate-card-review-radar\s*>\s*\[data-chart-panel-header\]\s*>\s*div:first-child\s*\{([^}]*)\}/s
    )?.[1];
    const radarCenterRule = readingLayoutCss.match(
      /\.candidate-card-review-radar__center\s*\{([^}]*)\}/s
    )?.[1];
    const radarLegendRule = readingLayoutCss.match(
      /\.candidate-card-review-radar__scale\s*\{([^}]*)\}/s
    )?.[1];
    const radarCardHeightRule = readingLayoutCss.match(
      /\.candidate-card-review-radar\s*\{([^}]*)\}/s
    )?.[1];

    expect(summaryRule).toMatch(
      /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(radarCardRule).toBeDefined();
    expect(radarCardRule).toContain('position: relative');
    expect(radarCardHeightRule).toContain('height: calc(22rem + 18px)');
    expect(radarContentRule).toContain('position: absolute');
    expect(radarContentRule).toContain('inset: 14px');
    expect(radarContentRule).toContain('place-items: center');
    expect(radarContentRule).toContain('transform: translateY(12px)');
    expect(radarStageRule).toContain('width: 100%');
    expect(radarStageRule).toContain('height: 100%');
    expect(radarStageRule).toContain('align-items: center');
    expect(radarPlotRule).toContain('width: min(100%, 30rem)');
    expect(radarPlotRule).toContain('height: 100%');
    expect(radarPlotRule).toContain('aspect-ratio: auto');
    expect(radarPlotSource).toContain(
      'Math.min(plot.clientWidth, plot.clientHeight)'
    );
    expect(radarPlotSource).toContain('plot.clientWidth');
    expect(radarPlotSource).toContain('compactRadius={compactRadius}');
    expect(radarPlotSource).toContain(
      'const compactRadius = plotWidth <= 330 ? 45 : plotWidth <= 450 ? 50 : 72;'
    );
    expect(readingLayoutCss).toContain('container-type: size');
    expect(readingLayoutCss).toContain('--radar-axis-gap: 17px');
    expect(readingLayoutCss).toContain('translate: none !important');
    expect(readingLayoutCss).toContain('top: 14% !important');
    expect(readingLayoutCss).toContain(
      'transform: translate(-50%, calc(-100% - var(--radar-axis-gap))) !important'
    );
    expect(readingLayoutCss).toContain('left: 74.252% !important');
    expect(readingLayoutCss).toContain('top: 38.875% !important');
    expect(readingLayoutCss).toContain(
      'transform: translate(var(--radar-axis-gap), -50%) !important'
    );
    expect(readingLayoutCss).toContain('top: 79.124% !important');
    expect(radarHeaderRule).toContain('position: absolute');
    expect(radarHeaderRule).toContain('inset: 18px 18px auto');
    expect(radarHeaderContentRule).toContain('display: grid');
    expect(radarHeaderContentRule).toContain('width: calc(50% - 52px)');
    expect(readingLayoutCss).toContain('margin-top: 0');
    expect(radarCenterRule).toContain('position: absolute');
    expect(radarCenterRule).toContain('top: 50%');
    expect(radarCenterRule).toContain('left: 50%');
    expect(radarCenterRule).toContain('transform: translate(-50%, -50%)');
    expect(radarCenterRule).toContain('font-size: clamp(');
    expect(radarLegendRule).toContain('display: grid');
    expect(radarLegendRule).toContain('grid-auto-flow: row');
    const narrowLayoutStart = readingLayoutCss.indexOf(
      '@container candidate-card-ready (max-width: 560px)'
    );
    const nextContainerStart = readingLayoutCss.indexOf(
      '@container candidate-review-insight-layout',
      narrowLayoutStart
    );
    const narrowLayout = readingLayoutCss.slice(
      narrowLayoutStart,
      nextContainerStart
    );
    expect(narrowLayout).toContain('height: auto');
    expect(narrowLayout).toContain('transform: none');
    expect(narrowLayout).toContain('.candidate-card-review-radar__scale');
    expect(narrowLayout).toContain('position: relative');
    expect(narrowLayout).toContain('aspect-ratio: 1');
    expect(narrowLayout).toContain('width: auto');
    expect(narrowLayout).toContain(':nth-child(2)');
    expect(narrowLayout).toContain('font-size: var(--text-xs) !important');
    expect(narrowLayout).toContain('--radar-axis-gap: 14px');
    expect(narrowLayout).toContain('top: 25% !important');
    expect(narrowLayout).toContain('left: 73.775% !important');
    expect(narrowLayout).toContain('top: 42.275% !important');
    expect(narrowLayout).toContain('left: 64.7% !important');
    expect(narrowLayout).toContain('top: 70.225% !important');
    const extraNarrowStart = readingLayoutCss.indexOf(
      '@container candidate-card-ready (max-width: 368px)'
    );
    const extraNarrowLayout = readingLayoutCss.slice(
      extraNarrowStart,
      readingLayoutCss.indexOf(
        '@container candidate-review-insight-layout',
        extraNarrowStart
      )
    );
    expect(extraNarrowLayout).toContain('--radar-axis-gap: 12px');
    expect(extraNarrowLayout).toContain('top: 27.5% !important');
    expect(extraNarrowLayout).toContain('left: 71.398% !important');
    expect(extraNarrowLayout).toContain('top: 43.048% !important');
    expect(extraNarrowLayout).toContain('top: 68.203% !important');
  });

  it('雷达中心保留适中字号的总分文字，并保留屏幕阅读器摘要', () => {
    const { container } = renderCandidateReview();
    const radarPlot = container.querySelector('[data-single-card-radar-plot]');
    const center = radarPlot?.querySelector(
      '.candidate-card-review-radar__center'
    );
    const summary = radarPlot?.querySelector('[data-radar-summary]');

    expect(center?.getAttribute('aria-hidden')).toBe('true');
    expect(center?.textContent).toContain('单卡总分');
    expect(center?.querySelector('[data-total-score]')?.textContent).toBeTruthy();
    expect(summary?.classList.contains('sr-only')).toBe(true);
    expect(summary?.querySelector('[data-total-score]')).toBeTruthy();
  });

  it('雷达画布使用未缩放布局尺寸，中心与实际绘图区保持同心', () => {
    const widthDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'clientWidth'
    );
    const heightDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'clientHeight'
    );
    const boundingRectDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      'getBoundingClientRect'
    );
    const originalGetBoundingClientRect =
      HTMLElement.prototype.getBoundingClientRect;

    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return this.classList.contains('candidate-card-review-radar__plot')
          ? 480
          : widthDescriptor?.get?.call(this) ?? 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get() {
        return this.classList.contains('candidate-card-review-radar__plot')
          ? 352
          : heightDescriptor?.get?.call(this) ?? 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value() {
        if (this.classList.contains('candidate-card-review-radar__plot')) {
          return {
            bottom: 416,
            height: 416,
            left: 0,
            right: 566,
            top: 0,
            width: 566,
            x: 0,
            y: 0,
            toJSON: () => ({}),
          } as DOMRect;
        }
        return originalGetBoundingClientRect.call(this);
      },
    });

    try {
      const { container } = renderCandidateReview();
      const chartFrame = container.querySelector<HTMLElement>(
        '.candidate-card-review-radar__canvas > .relative > .relative'
      );

      expect(chartFrame?.style.height).toBe('352px');
    } finally {
      if (widthDescriptor) {
        Object.defineProperty(
          HTMLElement.prototype,
          'clientWidth',
          widthDescriptor
        );
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth');
      }
      if (heightDescriptor) {
        Object.defineProperty(
          HTMLElement.prototype,
          'clientHeight',
          heightDescriptor
        );
      } else {
        Reflect.deleteProperty(HTMLElement.prototype, 'clientHeight');
      }
      if (boundingRectDescriptor) {
        Object.defineProperty(
          HTMLElement.prototype,
          'getBoundingClientRect',
          boundingRectDescriptor
        );
      } else {
        Reflect.deleteProperty(
          HTMLElement.prototype,
          'getBoundingClientRect'
        );
      }
    }
  });

  it('雷达评分档位图例位于标题行而不再额外占用一整行', () => {
    const { container } = renderCandidateReview();
    const radarCard = container.querySelector('.candidate-card-review-radar');
    const panelHeader = radarCard?.querySelector('[data-chart-panel-header]');
    const scale = radarCard?.querySelector(
      '.candidate-card-review-radar__scale'
    );

    expect(panelHeader?.contains(scale ?? null)).toBe(true);
    expect(scale?.classList.contains('candidate-card-review-radar__scale')).toBe(
      true
    );
  });

  it('并列展示三张摘要卡，并把优先级和图形完整度放进标题区', () => {
    const { container, fixture } = renderCandidateReview();
    const summaries = container.querySelector(
      '[data-candidate-review-summary-group]'
    );

    expect(summaries?.querySelectorAll('[data-candidate-summary-card]')).toHaveLength(3);
    expect(
      summaries?.querySelector('[data-candidate-summary-card="summary"]')
        ?.textContent
    ).toContain(fixture.output.overall.summary);
    expect(
      summaries?.querySelector('[data-candidate-summary-card="intent"]')
        ?.textContent
    ).toContain(fixture.output.intent);
    expect(
      summaries?.querySelector('[data-candidate-summary-card="focus"]')
        ?.textContent
    ).toContain(fixture.output.reviewFocus);

    const header = container.querySelector('[data-review-section-header]');
    expect(header?.querySelector('[data-result-completeness="100"]')).toBeTruthy();
    expect(header?.querySelector('[data-review-priority]')?.textContent).toBe(
      '高优先级'
    );
    expect(container.querySelector('[data-review-provenance]')).toBeNull();
  });

  it('以雷达为主图、右侧纵向排列其余三图，五维选择独立成行', () => {
    const { container } = renderCandidateReview();
    const chartLayout = container.querySelector('[data-candidate-review-charts]');

    expect(chartLayout?.querySelector('[data-single-card-radar-stage]')).toBeTruthy();
    expect(
      chartLayout?.querySelectorAll('[data-candidate-secondary-chart]')
    ).toHaveLength(3);
    expect(
      chartLayout?.querySelectorAll('[data-single-card-chart]')
    ).toHaveLength(5);

    const navigation = container.querySelector(
      '[data-candidate-review-dimension-navigation]'
    );
    expect(navigation?.querySelectorAll('[data-dimension-id]')).toHaveLength(5);
    expect(chartLayout?.contains(navigation ?? null)).toBe(false);
  });

  it('正式三环按确认视觉等分排列并随洞察卡宽度响应缩放', () => {
    const metricsRule = readingLayoutCss.match(
      /:is\(\[data-candidate-card-ready-review\], \[data-interviewer-card-ready-review\]\) \.candidate-card-review-radar__metrics\s*\{([^}]*)\}/s
    )?.[1];
    const triggerRule = readingLayoutCss.match(
      /:is\(\[data-candidate-card-ready-review\], \[data-interviewer-card-ready-review\]\) \.candidate-review-metric-ring__trigger\s*\{([^}]*)\}/s
    )?.[1];

    expect(metricsRule).toContain(
      '--candidate-review-metric-ring-size: clamp(144px, 30cqw, 176px)'
    );
    expect(metricsRule).toContain(
      '--candidate-review-metric-ring-gap: clamp(16px, 3cqw, 32px)'
    );
    expect(metricsRule).toMatch(
      /grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(triggerRule).toContain(
      'width: min(100%, var(--candidate-review-metric-ring-size))'
    );
    expect(readingLayoutCss).toContain(
      '@container candidate-review-insight-layout (max-width: 420px)'
    );
    expect(readingLayoutCss).toContain(
      '--candidate-review-metric-ring-size: clamp(96px, 27cqw, 120px)'
    );
    expect(readingLayoutCss).toContain(
      '@container candidate-review-insight-layout (max-width: 280px)'
    );
  });

  it('雷达、三环洞察与两张说明卡分层并列，不再将说明卡嵌套进指标卡', () => {
    const { container } = renderCandidateReview();
    const radarLayout = container.querySelector(
      '[data-candidate-review-radar-layout]'
    );
    const radarCard = radarLayout?.querySelector(
      '.candidate-card-review-radar'
    );
    const metricsCard = radarLayout?.querySelector(
      '.candidate-card-review-radar__metrics-card'
    );
    const explanations = radarLayout?.querySelector(
      '.candidate-card-review-radar__explanations'
    );
    const guidanceCard = explanations?.querySelector(
      '[data-candidate-review-insight-card="guidance"]'
    );
    const valueCard = explanations?.querySelector(
      '[data-candidate-review-insight-card="value"]'
    );

    expect(radarLayout?.children).toHaveLength(3);
    expect(radarLayout?.closest('[data-single-card-chart]')).toBeNull();
    expect(radarCard?.parentElement).toBe(radarLayout);
    expect(metricsCard?.parentElement).toBe(radarLayout);
    expect(metricsCard?.querySelectorAll('[data-candidate-review-metric]')).toHaveLength(3);
    expect(metricsCard?.querySelector('[data-candidate-review-insight-card]')).toBeNull();
    expect(guidanceCard?.parentElement).toBe(explanations);
    expect(valueCard?.parentElement).toBe(explanations);
    expect(explanations?.parentElement).toBe(radarLayout);
    expect(metricsCard?.closest('[data-single-card-chart]')).toBe(metricsCard);
    expect(guidanceCard?.closest('.candidate-card-review-radar__metrics-card')).toBeNull();
    expect(valueCard?.closest('.candidate-card-review-radar__metrics-card')).toBeNull();
  });

  it('改进建议与改善价值使用等宽卡片并随内容宽度堆叠', () => {
    const explanationsRule = readingLayoutCss.match(
      /:is\(\[data-candidate-card-ready-review\], \[data-interviewer-card-ready-review\]\)\s+\.candidate-card-review-radar__explanations\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\);([^}]*)\}/s
    )?.[1];
    const explanationCardRule = readingLayoutCss.match(
      /:is\(\[data-candidate-card-ready-review\], \[data-interviewer-card-ready-review\]\)\s+\.candidate-card-review-radar__explanation-card\s*\{([^}]*)\}/s
    )?.[1];

    expect(explanationsRule).toBeDefined();
    expect(explanationsRule).toContain('align-items: stretch');
    expect(explanationsRule).not.toContain('border-top');
    expect(explanationCardRule).toContain('padding: 18px');
    expect(explanationCardRule).toContain('background: var(--candidate-reading-surface)');
    expect(readingLayoutCss).toContain(
      '@container candidate-review-insight-layout (max-width: 520px)'
    );
  });

  it('右侧三图等分填满可用高度，并在窄屏恢复自然图高', () => {
    const stackRule = readingLayoutCss.match(
      /\.candidate-card-review-overview__stack\s*\{([^}]*)\}/s
    )?.[1];
    const stackPanelRule = readingLayoutCss.match(
      /\.candidate-card-review-overview__stack\s*>\s*div\s*>\s*section\s*\{([^}]*)\}/s
    )?.[1];
    const chartContentRule = readingLayoutCss.match(
      /\.candidate-card-review-overview__stack\s+\[data-review-chart-content\]\s*\{([^}]*)\}/s
    )?.[1];

    expect(stackRule).toContain('display: grid');
    expect(stackRule).toMatch(
      /grid-template-rows:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(stackRule).toContain('gap: 16px');
    expect(stackPanelRule).toContain('flex: 1');
    expect(stackPanelRule).toContain('min-height: 0');
    expect(chartContentRule).toContain('flex: 1');
    expect(chartContentRule).toContain('min-height: 0');
    expect(overviewSource.match(/height="100%"/g)).toHaveLength(3);
    expect(readingLayoutCss).toMatch(
      /@container candidate-card-ready \(max-width: 960px\)[\s\S]*?\.candidate-card-review-overview__stack\s*\{[^}]*grid-template-rows:\s*none/
    );
    expect(readingLayoutCss).toContain('height: 144px');
    expect(readingLayoutCss).toContain('height: 112px');
    expect(scoreRingChartSource).toContain("center: ['50%', '50%']");
    expect(scoreRingChartSource).toContain('const outerRadius = 94 - index * 12.5;');
  });

  it('将诊断拆为等高卡片，并以3:5并列短改写和完整改写', () => {
    const { container, fixture } = renderCandidateReview();
    const diagnosis = container.querySelector(
      '[data-candidate-review-diagnosis-panel]'
    );
    const entries = diagnosis?.querySelectorAll(
      '[data-candidate-diagnosis-entry]'
    );
    const rewrites = container.querySelector(
      '[data-candidate-review-rewrite-grid]'
    );
    const shortRewrite = rewrites?.querySelector(
      '[data-candidate-dimension-rewrite]'
    );
    const fullRewrite = rewrites?.querySelector('[data-full-rewrite]');

    expect(entries).toHaveLength(4);
    expect(diagnosis?.textContent).toContain('评分证据');
    expect(diagnosis?.textContent).toContain('关键缺口');
    expect(diagnosis?.textContent).toContain('优先改进');
    expect(shortRewrite?.textContent).toContain('随维度切换');
    expect(fullRewrite?.textContent).toContain('整题参考');
    expect(fullRewrite?.textContent).toContain(
      fixture.output.overall.fullRewriteExample
    );
    expect(container.querySelectorAll('[data-full-rewrite]')).toHaveLength(1);
    const initialShortRewrite = shortRewrite?.textContent;

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-dimension-id="clarity"]')
        ?.click()
    );
    expect(diagnosis?.textContent).toContain('背景铺陈偏长');
    expect(diagnosis?.textContent).toContain('压缩背景');
    expect(
      container
        .querySelector('[data-dimension-id="clarity"]')
        ?.getAttribute('aria-selected')
    ).toBe('true');
    expect(initialShortRewrite).not.toBe(shortRewrite?.textContent);
    expect(fullRewrite?.textContent).toContain(
      fixture.output.overall.fullRewriteExample
    );
  });

  it('让维度标题和选择器共用一行，诊断卡与改写卡采用确认稿比例', () => {
    const toolbarRule = readingLayoutCss.match(
      /\.candidate-card-review-details__toolbar\s*\{([^}]*)\}/s
    )?.[1];
    const navigationRule = readingLayoutCss.match(
      /\.candidate-card-review-details__navigation\s*\{([^}]*)\}/s
    )?.[1];
    const diagnosisEntriesRule = readingLayoutCss.match(
      /\.candidate-review-diagnosis-copy__entries\s*\{([^}]*)\}/s
    )?.[1];
    const diagnosisCardRule = readingLayoutCss.match(
      /\.candidate-review-diagnosis-copy__entry\s*\{([^}]*)\}/s
    )?.[1];
    const rewritesRule = readingLayoutCss.match(
      /\.candidate-card-review-details__rewrites\s*\{([^}]*)\}/s
    )?.[1];

    expect(toolbarRule).toContain('grid-template-columns: max-content minmax(0, 1fr)');
    expect(navigationRule).toContain('width: 100%');
    expect(diagnosisEntriesRule).toMatch(
      /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/
    );
    expect(diagnosisEntriesRule).toContain('align-items: stretch');
    expect(diagnosisCardRule).toContain('padding: 20px');
    expect(diagnosisCardRule).toContain('border: 1px solid var(--candidate-reading-border)');
    expect(readingLayoutCss).toMatch(
      /\[data-card-review-card\]\s+:is\(\[data-candidate-card-ready-review\], \[data-interviewer-card-ready-review\]\)\s+\[data-candidate-dimension-workspace-variant="reading"\]\s+\.candidate-review-diagnosis-copy__entry/
    );
    expect(readingLayoutCss.replace(/\s+/g, ' ')).toContain(
      'box-shadow: var(--candidate-reading-material-shadow), inset 0 1px 0 var(--candidate-reading-material-highlight)'
    );
    expect(rewritesRule).toMatch(
      /grid-template-columns:\s*minmax\(0,\s*3fr\)\s+minmax\(0,\s*5fr\)/
    );
    expect(rewritesRule).toContain('align-items: stretch');
    expect(readingLayoutCss).toContain(
      '@container candidate-review-details (max-width: 600px)'
    );
    expect(readingLayoutCss).toContain(
      '@container candidate-review-details (max-width: 520px)'
    );
  });
});
