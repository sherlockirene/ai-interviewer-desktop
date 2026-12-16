// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import meta, {
  InterviewerSessionReviewDensity,
} from '../InterviewerSessionReviewDensity.stories';

const roots: Root[] = [];
const visualStyles = readFileSync(
  resolve(
    process.cwd(),
    'src/renderer/features/interview/ui/reviewInsights/InterviewerSessionReviewDensity.css'
  ),
  'utf8'
);

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.replaceChildren();
});

describe('面试官整轮评分密度实验', () => {
  it('全尺寸 Story 复用完整生产报告和真实形状的整轮数据', () => {
    expect(meta.title).toBe(
      'Experimental/Interviewer Session Review/Density'
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(<InterviewerSessionReviewDensity />));

    expect(
      container.querySelector('[data-interviewer-session-review]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-interviewer-session-decision-summary]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-interviewer-session-overview]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-interviewer-session-question-evidence]')
    ).toBeTruthy();
    expect(container.textContent).toContain('单题总分趋势');
    expect(
      container.querySelector('[data-interviewer-session-next-round]')
    ).toBeTruthy();
    expect(container.querySelectorAll('[data-interviewer-session-card-select]'))
      .toHaveLength(8);
  });

  it('将摘要四项指标替换为有明确数据含义的图表视图', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(<InterviewerSessionReviewDensity />));

    const metricGrid = container.querySelector('[data-session-density-kpis]');
    expect(metricGrid?.querySelectorAll('[data-session-density-metric]'))
      .toHaveLength(4);
    expect(metricGrid?.querySelector('[data-density-coverage-chart]'))
      .toBeTruthy();
    expect(
      metricGrid?.querySelectorAll('[data-session-density-ring]')
    ).toHaveLength(3);
    expect(
      Array.from(
        metricGrid?.querySelectorAll('[data-session-density-ring]') ?? []
      ).map(ring =>
        ring.querySelector('[data-chart-frame]')?.parentElement?.style.height
      )
    ).toEqual(['108px', '108px', '108px']);
    expect(metricGrid?.querySelector('[data-density-dimension-chart]'))
      .toBeTruthy();
    expect(metricGrid?.querySelector('[data-density-risk-chart]'))
      .toBeTruthy();
    expect(metricGrid?.querySelector('[data-density-quality-chart]'))
      .toBeTruthy();
    expect(metricGrid?.textContent).toContain('8 / 9');
    const qualityMetric = metricGrid?.querySelector(
      '[data-density-quality-chart]'
    );
    expect(qualityMetric?.textContent).toContain('单题洞察覆盖—');
    expect(qualityMetric?.textContent).not.toContain('单题洞察覆盖0%');
  });

  it('移除重复建议分布，并把证据与风险三卡放入原分布区', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(<InterviewerSessionReviewDensity />));

    const overview = container.querySelector(
      '[data-interviewer-session-overview]'
    );
    const review = container.querySelector(
      '[data-interviewer-session-review]'
    );
    const overviewPanels = overview?.querySelectorAll(
      ':scope > [data-session-report-panel]'
    );

    expect(
      container.querySelector('[data-interviewer-session-decision-distribution]')
    ).toBeNull();
    expect(overviewPanels).toHaveLength(5);
    expect(
      overviewPanels?.[0].querySelector('[data-density-radar-radius="88"]')
    ).toBeTruthy();
    expect(
      overviewPanels?.[0]
        .querySelector('[data-density-chart-visual="radar"] [data-chart-frame]')
        ?.parentElement?.getAttribute('style')
    ).toContain('height: 520px');
    expect(
      overviewPanels?.[1]
        .querySelector('[data-density-chart-visual="signal"] [data-chart-frame]')
        ?.parentElement?.getAttribute('style')
    ).toContain('height: 228px');
    expect(overviewPanels?.[2].querySelector('[data-interviewer-session-competencies]'))
      .toBeTruthy();
    expect(
      overviewPanels?.[2].querySelector('[data-interviewer-session-next-probe]')
    ).toBeTruthy();
    expect(
      overviewPanels?.[2].querySelector('[data-density-evidence-groups]')
    ).toBeTruthy();
    expect(overviewPanels?.[3].querySelector('[data-interviewer-session-risk-heatmap]'))
      .toBeTruthy();
    expect(overviewPanels?.[4].querySelector('[data-interviewer-session-risk-conclusions]'))
      .toBeTruthy();
    expect(review?.querySelector(':scope > [data-interviewer-session-risks]'))
      .toBeNull();
    expect(
      container.querySelector('[data-interviewer-session-question-evidence]')
    ).toBeTruthy();
    expect(
      container.querySelectorAll(
        '[data-interviewer-session-question-evidence] [data-chart-frame]'
      )
    ).toHaveLength(2);
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(1\)\s*\{[^}]*grid-column:\s*1(?:\s*!important)?\s*;[^}]*grid-row:\s*1\s*\/\s*span\s*2/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(2\)\s*\{[^}]*grid-column:\s*2(?:\s*!important)?\s*;[^}]*grid-row:\s*1/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(3\)\s*\{[^}]*grid-column:\s*2(?:\s*!important)?\s*;[^}]*grid-row:\s*2/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(4\)\s*\{[^}]*grid-column:\s*3(?:\s*!important)?\s*;[^}]*grid-row:\s*1/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(5\)\s*\{[^}]*grid-column:\s*3(?:\s*!important)?\s*;[^}]*grid-row:\s*2/s
    );
    expect(visualStyles).toMatch(
      /\[data-session-density-ring\]\s*\{[^}]*grid-template-columns:\s*108px/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-next-probe\]\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/s
    );
  });

  it('让中等视口重排后仍按内容交错分布，风险结论不独占整行', () => {
    expect(visualStyles).toMatch(
      /\[data-round-score-density="story"\]\s*\{[^}]*height:\s*100vh[^}]*overflow-y:\s*auto/s
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*1535px\)[\s\S]*?\[data-interviewer-session-overview\]\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/s
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*1535px\)[\s\S]*?\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(1\)\s*\{[^}]*grid-column:\s*1(?:\s*!important)?\s*;[^}]*grid-row:\s*1\s*\/\s*span\s*2/s
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*1535px\)[\s\S]*?\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(4\)\s*\{[^}]*grid-column:\s*1(?:\s*!important)?\s*;[^}]*grid-row:\s*3/s
    );
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*1535px\)[\s\S]*?\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(5\)\s*\{[^}]*grid-column:\s*2(?:\s*!important)?\s*;[^}]*grid-row:\s*3/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\s*\[data-density-layout="evidence-bento"\]\s*\[data-density-chart-visual="radar"\]\s*\{[^}]*width:\s*min\(100%,\s*560px\)/s
    );
    expect(visualStyles).toMatch(
      /\[data-round-score-density\]\s*\[data-density-chart-visual="risk-heatmap"\]\s*\{[^}]*width:\s*min\(100%,\s*480px\)/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-overview\]\[data-density-layout="evidence-bento"\]\s*>\s*\[data-session-report-panel\]:nth-child\(3\)\s*\[data-interviewer-session-competencies\]\s*\{[^}]*align-items:\s*stretch/s
    );
    expect(visualStyles).toMatch(
      /\[data-round-score-density\]\s*\[data-interviewer-session-risk-heatmap\]\s*\{[^}]*width:\s*100%/s
    );
    expect(visualStyles).toMatch(
      /\[data-round-score-density\]\s*\[data-interviewer-session-question-evidence\]\s*>\s*div\.grid:has\(>\s*\[data-session-report-panel\]\)\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*2fr\)\s+minmax\(0,\s*1fr\)/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-question-evidence\][\s\S]*?:first-child[\s\S]*?width:\s*min\(100%,\s*960px\)/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-question-evidence\][\s\S]*?:first-child[\s\S]*?height:\s*210px\s*!important/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-question-evidence\][\s\S]*?:nth-child\(2\)[\s\S]*?width:\s*min\(100%,\s*560px\)/s
    );
  });

  it('统一报告安全边距、让稀疏风险与计划卡按内容收缩', () => {
    expect(visualStyles).toMatch(
      /\[data-round-score-density\]\s*\[data-interviewer-session-review\]\s*\{[^}]*display:\s*grid/s
    );
    expect(visualStyles).toMatch(
      /\[data-round-score-density\]\s*\[data-session-report-panel\]\s*\{[^}]*padding:\s*18px/s
    );
    expect(visualStyles).not.toMatch(
      /\[data-interviewer-session-overview\]\[data-density-layout="evidence-bento"\]\s*>\s*\[data-session-report-panel\]:nth-child\(5\)\s*\{[^}]*grid-column:\s*1\s*\/\s*-1/s
    );
    expect(visualStyles).not.toMatch(
      /data-session-report-panel\]:last-child\s*\{[^}]*height:\s*fit-content/s
    );
    expect(visualStyles).toMatch(
      /\[data-round-score-density\]\s*\[data-interviewer-session-next-round\]\s*\{[^}]*grid-template-columns:\s*repeat\(auto-fit/s
    );
    expect(visualStyles).toMatch(
      /\[data-round-score-density\]\s*\[data-interviewer-session-next-round\]\s*\{[^}]*min\(100%,\s*320px\)/s
    );
    expect(visualStyles).toMatch(
      /\[data-density-chart-visual="radar"\]\s*\{[^}]*width:\s*min\(100%,\s*560px\)[^}]*margin-inline:\s*auto/s
    );
    expect(visualStyles).toMatch(
      /\[data-density-chart-visual="risk-heatmap"\]\s*\{[^}]*width:\s*min\(100%,\s*480px\)[^}]*margin-inline:\s*auto/s
    );
    expect(visualStyles).toMatch(
      /\[data-interviewer-session-question-evidence\][\s\S]*?div\.grid:has\(>\s*\[data-interviewer-session-card-select\]\)[\s\S]*?min\(100%,\s*160px\)/s
    );
  });

  it('手机断点覆盖桌面错落定位，不产生隐式列', () => {
    expect(visualStyles).toMatch(
      /@media\s*\(max-width:\s*760px\)[\s\S]*?\[data-interviewer-session-overview\]\s*>\s*\*:nth-child\(n\)\s*\{[^}]*grid-column:\s*1\s*\/\s*-1\s*!important/s
    );
  });
});
