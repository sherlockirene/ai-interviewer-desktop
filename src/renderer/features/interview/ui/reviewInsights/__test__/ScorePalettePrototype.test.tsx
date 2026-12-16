// 中文：锁定原单题复盘图表布局，并验证主题变化仅影响表面配色。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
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

import { ScorePalettePrototype } from '../__storybooks__/ScorePalettePrototype';
import * as scorePaletteStories from '../__storybooks__/ScorePalettePrototype.stories';
import {
  SCORE_PALETTE_PROTOTYPE_VARIANTS,
  SCORE_REVIEW_AREA_PALETTES,
  SCORE_REVIEW_AREA_SURFACES,
  type ScorePalettePrototypeVariant,
} from '../__storybooks__/scorePalettePrototypeTheme';
import { getScoreColor } from 'renderer/shared/ui/primitives/charts';

const roots: ReturnType<typeof createRoot>[] = [];
beforeEach(() => {
  // 只验证配置和主题；逐帧加载在 ChartFrame.viewport 中单独覆盖。
  vi.stubGlobal('requestAnimationFrame', undefined);
});
const reviewPaletteStyles = readFileSync(
  resolve(
    process.cwd(),
    'src/renderer/features/interview/ui/reviewInsights/__storybooks__/ReviewPaletteSectionsPrototype.css'
  ),
  'utf8'
);

/** 中文：将十六进制主题色转换为 DOM 样式序列化后的 RGB 字符串。 */
const toCssRgb = (
  /** 中文：待比较的主题十六进制颜色。 */
  hexColor: string
) => {
  const channels = hexColor
    .replace('#', '')
    .match(/.{2}/g)
    ?.map(channel => Number.parseInt(channel, 16));
  return `rgb(${channels?.join(', ')})`;
};

/** 中文：挂载正式单题复盘视觉并返回其容器与根节点。 */
const renderPrototype = (props: {
  mode: 'light' | 'dark';
  missingDimension?: boolean;
  palette?: 'coolMist' | 'warmPorcelain' | 'blueSlate';
}) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(<ScorePalettePrototype {...props} />));
  return { container, root };
};

/** 中文：读取原版图表标题，作为明暗主题布局一致性的稳定契约。 */
const getChartTitles = (container: HTMLElement) =>
  Array.from(
    container.querySelectorAll('[data-single-card-chart] h4'),
    item => item.textContent
  );

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
  chartInstance.setOption.mockReset();
  chartInstance.on.mockReset();
  chartInstance.off.mockReset();
  vi.unstubAllGlobals();
});

describe('score palette prototype', () => {
  it('提供单卡与整轮分区卡片的浅色和深色对照故事', () => {
    expect(scorePaletteStories.LightReviewAreas).toBeDefined();
    expect(scorePaletteStories.DarkReviewAreas).toBeDefined();
  });

  it('固定标题使用所属分区的不透明表面色，避免滚动内容透出', () => {
    const headerSelectorIndex = reviewPaletteStyles.indexOf(
      '[data-review-section-header]'
    );
    const headerRuleStart = reviewPaletteStyles.lastIndexOf(
      '.score-palette-comparison',
      headerSelectorIndex
    );
    const headerRuleEnd = reviewPaletteStyles.indexOf('}', headerSelectorIndex);
    const headerRule = reviewPaletteStyles.slice(headerRuleStart, headerRuleEnd);

    expect(headerRule).toContain(
      'background-color: var(--ui-review-area-surface);'
    );
    expect(headerRule).not.toMatch(/background-color:\s*transparent/);
  });

  it.each(['light', 'dark'] as const)(
    '%s 模式将单卡与整轮复盘放入独立的大卡片并保留原有内容',
    async mode => {
      const { ReviewPaletteSectionsPrototype } = await import(
        '../__storybooks__/ReviewPaletteSectionsPrototype'
      );
      const container = document.createElement('div');
      document.body.appendChild(container);
      const root = createRoot(container);
      roots.push(root);
      act(() => root.render(<ReviewPaletteSectionsPrototype mode={mode} />));

      const comparisonCanvas = container.querySelector<HTMLElement>(
        '.score-palette-comparison'
      );
      expect(comparisonCanvas).not.toBeNull();
      expect(comparisonCanvas?.classList.contains('overflow-y-auto')).toBe(true);
      expect(comparisonCanvas?.classList.contains('overflow-x-hidden')).toBe(true);

      const singleArea = container.querySelector<HTMLElement>(
        '[data-review-palette-area="single-card"]'
      );
      const sessionArea = container.querySelector<HTMLElement>(
        '[data-review-palette-area="full-session"]'
      );
      expect(singleArea?.dataset.reviewPaletteName).toBe(
        SCORE_REVIEW_AREA_PALETTES[mode].singleCard
      );
      expect(sessionArea?.dataset.reviewPaletteName).toBe(
        SCORE_REVIEW_AREA_PALETTES[mode].fullSession
      );
      expect(singleArea?.dataset.reviewChartLayout).toBe('airy-radar');
      expect(sessionArea?.dataset.reviewChartLayout).toBe(
        'inline-chart-captions'
      );
      expect(singleArea?.dataset.reviewChartBoundary).toBe('subtle');
      expect(sessionArea?.dataset.reviewChartBoundary).toBe('subtle');
      expect(SCORE_REVIEW_AREA_PALETTES[mode]).toEqual({
        singleCard: 'pearlGraphite',
        fullSession: 'pearlGraphite',
      });
      const expectedChartGrid =
        mode === 'light'
          ? { singleCard: '#D8DCE2', fullSession: '#D8DCE2' }
          : { singleCard: '#41464F', fullSession: '#41464F' };
      expect(singleArea?.style.getPropertyValue('--ui-chart-grid')).toBe(
        expectedChartGrid.singleCard
      );
      expect(sessionArea?.style.getPropertyValue('--ui-chart-grid')).toBe(
        expectedChartGrid.fullSession
      );
      expect(
        singleArea?.style.getPropertyValue('--ui-review-chart-surface')
      ).toBe(
        SCORE_PALETTE_PROTOTYPE_VARIANTS[
          SCORE_REVIEW_AREA_PALETTES[mode].singleCard
        ][mode].raised
      );
      expect(
        sessionArea?.style.getPropertyValue('--ui-review-chart-surface')
      ).toBe(
        SCORE_PALETTE_PROTOTYPE_VARIANTS[
          SCORE_REVIEW_AREA_PALETTES[mode].fullSession
        ][mode].raised
      );
      expect(
        singleArea?.style.getPropertyValue('--ui-review-chart-border')
      ).toBe(
        SCORE_PALETTE_PROTOTYPE_VARIANTS[
          SCORE_REVIEW_AREA_PALETTES[mode].singleCard
        ][mode].border
      );
      expect(
        sessionArea?.style.getPropertyValue('--ui-review-chart-border')
      ).toBe(
        SCORE_PALETTE_PROTOTYPE_VARIANTS[
          SCORE_REVIEW_AREA_PALETTES[mode].fullSession
        ][mode].border
      );
      expect(singleArea?.classList.contains('rounded-[18px]')).toBe(true);
      expect(sessionArea?.classList.contains('rounded-[18px]')).toBe(true);
      expect(singleArea?.classList.contains('overflow-clip')).toBe(true);
      expect(sessionArea?.classList.contains('overflow-clip')).toBe(true);
      expect(singleArea?.style.backgroundColor).toBe(
        toCssRgb(SCORE_REVIEW_AREA_SURFACES[mode].singleCard.background)
      );
      expect(sessionArea?.style.backgroundColor).toBe(
        toCssRgb(SCORE_REVIEW_AREA_SURFACES[mode].fullSession.background)
      );
      expect(singleArea?.style.borderColor).toBe(
        toCssRgb(SCORE_REVIEW_AREA_SURFACES[mode].singleCard.border)
      );
      expect(sessionArea?.style.borderColor).toBe(
        toCssRgb(SCORE_REVIEW_AREA_SURFACES[mode].fullSession.border)
      );
      const expectedAreaSurfaces =
        mode === 'light'
          ? {
              singleCard: { background: '#FCFCFD', border: '#C9CED6' },
              fullSession: { background: '#EAEDF1', border: '#C4CAD3' },
              diagnosis: { background: '#E1E4E9', border: '#C1C7D0' },
            }
          : {
              singleCard: { background: '#22252B', border: '#3B4048' },
              fullSession: { background: '#292D34', border: '#464B54' },
              diagnosis: { background: '#30343B', border: '#484D56' },
            };
      expect(SCORE_REVIEW_AREA_SURFACES[mode].singleCard).toMatchObject(
        expectedAreaSurfaces.singleCard
      );
      expect(SCORE_REVIEW_AREA_SURFACES[mode].fullSession).toMatchObject({
        ...expectedAreaSurfaces.fullSession,
        diagnosisSurface: expectedAreaSurfaces.diagnosis.background,
        diagnosisBorder: expectedAreaSurfaces.diagnosis.border,
      });
      expect(
        sessionArea?.style.getPropertyValue('--ui-review-diagnosis-surface')
      ).toBe(expectedAreaSurfaces.diagnosis.background);
      expect(
        sessionArea?.style.getPropertyValue('--ui-review-diagnosis-border')
      ).toBe(expectedAreaSurfaces.diagnosis.border);
      expect(
        sessionArea?.style.getPropertyValue(
          '--ui-review-diagnosis-action-surface'
        )
      ).toBe('transparent');
      expect(container.querySelectorAll('[data-review-insight-surface]'))
        .toHaveLength(2);
      expect(
        container.querySelectorAll(
          '[data-review-palette-area="single-card"] [data-single-card-chart]'
        )
      ).toHaveLength(5);
      expect(
        sessionArea?.querySelectorAll('[data-session-report-chart]')
      ).toHaveLength(5);
      expect(container.querySelectorAll('[data-review-palette-area]'))
        .toHaveLength(2);
    }
  );

  it('将两种重新生成操作呈现为清楚可识别的主按钮', async () => {
    const { ReviewPaletteSectionsPrototype } = await import(
      '../__storybooks__/ReviewPaletteSectionsPrototype'
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(<ReviewPaletteSectionsPrototype mode="light" />));

    const actionButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        '[data-review-palette-action]'
      )
    );
    expect(actionButtons.map(button => button.dataset.reviewPaletteAction))
      .toEqual(['single-card', 'full-session']);
    expect(actionButtons.map(button => button.getAttribute('aria-label')))
      .toEqual(['重新生成复盘', '重新生成整轮']);
    expect(
      actionButtons.every(button =>
        button.classList.contains('review-palette-action--primary')
      )
    ).toBe(true);
    expect(
      actionButtons.every(button =>
        button.querySelector('svg[aria-hidden="true"]')
      )
    ).toBe(true);
  });

  it('保留正式单题复盘的原有图表布局、指标卡和说明', () => {
    const { container } = renderPrototype({ mode: 'light' });

    expect(container.querySelector('[data-score-palette-prototype="light"]'))
      .toBeTruthy();
    expect(getChartTitles(container)).toEqual([
      '五维能力轮廓',
      '维度洞察',
      '加权贡献',
      '精确分值',
      '改进杠杆',
    ]);
    expect(container.querySelectorAll('[data-single-card-chart]')).toHaveLength(5);
    expect(
      container.querySelectorAll(
        '.candidate-card-review-radar-layout [data-candidate-review-metric]'
      )
    ).toHaveLength(3);
    expect(container.querySelector('[data-result-completeness="100"]'))
      .toBeTruthy();
    expect(container.querySelector('[data-radar-center]'))
      .toBeTruthy();
    expect(container.querySelector('[data-active-guidance]'))
      .toBeTruthy();
    expect(container.querySelector('[data-full-rewrite]'))
      .toBeTruthy();
    expect(container.textContent).toContain('洞察完整度');
    expect(container.textContent).toContain('实际贡献 / 权重上限');
    expect(container.textContent).toContain('当前关注');
    expect(chartInstance.setOption).toHaveBeenCalledTimes(4);
  });

  it('保留五维名称、评分档位、贡献图例和正式彩色分值', () => {
    const { container } = renderPrototype({ mode: 'light' });
    const dimensions = ['切题度', '可靠性', '完整度', '说服力', '清晰度'];
    const scoreLegend = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        '[data-score-ring-legend] [data-score-ring-select]'
      )
    );
    const legendColors = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-score-ring-legend] button [aria-hidden="true"]'
      ),
      item => item.style.backgroundColor
    );

    expect(scoreLegend).toHaveLength(5);
    expect(scoreLegend.map(item => item.textContent?.trim())).toEqual(
      dimensions.map((label, index) => `${label}${[75, 70, 70, 65, 80][index]}`)
    );
    expect(container.querySelectorAll('[data-dimension-score]')).toHaveLength(
      5
    );
    expect(container.textContent).toContain('红色 <60、黄色 60–74、蓝色 75–89、绿色 90–100');
    expect(legendColors).toEqual([75, 70, 70, 65, 80].map(getScoreColor));
  });

  it('切换主题只更改画布与模块表面，原版布局、图例和语义色保持不变', () => {
    const { container, root } = renderPrototype({ mode: 'light' });
    const lightCanvas = container.querySelector<HTMLElement>(
      '[data-score-palette-canvas]'
    );
    const lightBackground = lightCanvas?.style.backgroundColor;
    const lightRaised = lightCanvas?.style.getPropertyValue(
      '--ui-surface-raised'
    );
    const lightCard = lightCanvas?.style.getPropertyValue('--ui-surface-card');
    const originalTitles = getChartTitles(container);
    const originalLegendColors = Array.from(
      container.querySelectorAll<HTMLElement>(
        '[data-score-ring-legend] button [aria-hidden="true"]'
      ),
      item => item.style.backgroundColor
    );

    act(() => root.render(<ScorePalettePrototype mode="dark" />));

    expect(container.querySelector('[data-score-palette-prototype="dark"]'))
      .toBeTruthy();
    const darkCanvas = container.querySelector<HTMLElement>(
      '[data-score-palette-canvas]'
    );
    expect(darkCanvas).not.toBeNull();
    expect(lightBackground).not.toBe(darkCanvas?.style.backgroundColor);
    expect(lightRaised).not.toBe(
      darkCanvas?.style.getPropertyValue('--ui-surface-raised')
    );
    expect(lightCard).not.toBe(
      darkCanvas?.style.getPropertyValue('--ui-surface-card')
    );
    expect(getChartTitles(container)).toEqual(originalTitles);
    expect(container.querySelectorAll('[data-single-card-chart]')).toHaveLength(5);
    expect(
      container.querySelectorAll(
        '.candidate-card-review-radar-layout [data-candidate-review-metric]'
      )
    ).toHaveLength(3);
    expect(
      Array.from(
        container.querySelectorAll<HTMLElement>(
          '[data-score-ring-legend] button [aria-hidden="true"]'
        ),
        item => item.style.backgroundColor
      )
    ).toEqual(originalLegendColors);
    expect(originalLegendColors).toEqual([75, 70, 70, 65, 80].map(getScoreColor));
  });

  it('提供多组明暗背景方案，切换配色不改变布局或评分图例', () => {
    const variants = Object.keys(
      SCORE_PALETTE_PROTOTYPE_VARIANTS
    ) as ScorePalettePrototypeVariant[];
    expect(variants).toEqual([
      'coolMist',
      'warmPorcelain',
      'blueSlate',
      'pearlGraphite',
      'sage',
      'lavenderSlate',
    ]);
    const observedCanvasColors = new Set<string>();
    const expectedTitles = [
      '五维能力轮廓',
      '维度洞察',
      '加权贡献',
      '精确分值',
      '改进杠杆',
    ];
    const expectedLegendColors = [75, 70, 70, 65, 80].map(getScoreColor);

    for (const palette of variants) {
      for (const mode of ['light', 'dark'] as const) {
        const { container, root } = renderPrototype({ mode: 'light' });
        act(() => root.render(<ScorePalettePrototype mode={mode} palette={palette} />));

        const canvas = container.querySelector<HTMLElement>(
          '[data-score-palette-canvas]'
        );
        expect(canvas?.dataset.scorePaletteVariant).toBe(palette);
        expect(canvas?.dataset.scorePaletteMode).toBe(mode);
        observedCanvasColors.add(canvas?.style.backgroundColor ?? '');
        expect(getChartTitles(container)).toEqual(expectedTitles);
        expect(container.querySelectorAll('[data-single-card-chart]')).toHaveLength(5);
        expect(
          container.querySelectorAll(
            '.candidate-card-review-radar-layout [data-candidate-review-metric]'
          )
        ).toHaveLength(3);
        expect(
          container.querySelectorAll(
            '[data-score-ring-legend] [data-score-ring-select]'
          )
        ).toHaveLength(5);
        expect(
          Array.from(
            container.querySelectorAll<HTMLElement>(
              '[data-score-ring-legend] button [aria-hidden="true"]'
            ),
            item => item.style.backgroundColor
          )
        ).toEqual(expectedLegendColors);
      }
    }

    expect(observedCanvasColors).toHaveLength(12);
  });

  it('暂缺分值仍沿用正式缺失状态，不伪装成低分图例', () => {
    const { container } = renderPrototype({
      mode: 'light',
      missingDimension: true,
    });

    expect(container.querySelector('[data-score-ring-missing="clarity"]'))
      .toBeTruthy();
    expect(container.querySelector('[data-score-ring-select="clarity"]'))
      .toBeNull();
    expect(container.querySelectorAll('[data-single-card-chart]')).toHaveLength(5);
  });
});
