// @vitest-environment jsdom
// 确认版整轮报告在正式入口中的信息完整性与题目、维度联动回归。
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import { CandidateSessionReviewInsight } from '../CandidateSessionReviewInsight';

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({
    ariaLabel,
    height,
    option,
  }: {
    ariaLabel: string;
    height: number | string;
    option: unknown;
  }) => (
    <div
      aria-label={ariaLabel}
      data-chart-height={height}
      data-chart-option={JSON.stringify(option)}
      data-testid="confirmed-report-chart"
    />
  ),
}));

const roots: ReturnType<typeof createRoot>[] = [];
const renderReport = (
  review = structuredClone(candidateSessionReviewReadyFixture)
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <CandidateSessionReviewInsight
        displayModel={{ sections: [], theme: 'emerald' }}
        review={review}
        status="ready"
        title="整轮复盘"
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('正式整轮复盘确认视觉', () => {
  it('呈现五项指标、复用的单题雷达、四项微图及三栏诊断', () => {
    const container = renderReport();
    expect(container.querySelector('[data-session-ready-report]')).toBeTruthy();
    expect(container.querySelectorAll('[data-session-kpi-card]')).toHaveLength(5);
    expect(container.querySelector('[data-session-kpi-grid]')?.textContent)
      .toMatch(/75.*89%.*8 \/ 9.*\+17/s);
    expect(container.querySelectorAll('[data-single-card-radar-plot]'))
      .toHaveLength(1);
    expect(container.querySelectorAll('[data-session-insight-chart-card]'))
      .toHaveLength(4);
    expect(container.querySelectorAll('[data-diagnosis-chart]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-diagnosis-capacity-ring]'))
      .toHaveLength(3);
    expect(container.querySelector('[data-session-capability-stability]'))
      .toBeNull();
    expect(container.querySelector('[data-session-capability-change]'))
      .toBeNull();
  });

  it('雷达、维度标签与趋势选择共用当前维度，并更新全部诊断数据', () => {
    const container = renderReport();
    act(() => container.querySelector<HTMLButtonElement>(
      '[data-radar-axis-select="clarity"]'
    )?.click());
    expect(container.querySelector('[data-session-dimension-select="clarity"]')
      ?.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-trend-series-select="clarity"]')
      ?.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-diagnosis-score]')?.textContent)
      .toBe('83');
    expect(container.querySelector('[data-diagnosis-weight]')?.textContent)
      .toBe('15%');
    expect(container.querySelector('[data-diagnosis-opportunity]')?.textContent)
      .toBe('2.5');
    act(() => container.querySelector<HTMLButtonElement>(
      '[data-trend-series-select="substantiation"]'
    )?.click());
    expect(container.querySelector('[data-radar-axis-select="substantiation"]')
      ?.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-diagnosis-score]')?.textContent)
      .toBe('68');
    expect(container.querySelector('[data-diagnosis-ai-action]')?.textContent)
      .toContain('为每个关键判断补充数字');
  });

  it('趋势解读双卡位于趋势下方，仅各有一条短竖线并可展开 AI 解读', () => {
    const container = renderReport();
    const trend = container.querySelector('[data-session-chart-panel="trend"]');
    expect(trend).toBeTruthy();
    expect(trend?.querySelector('[data-session-deterministic-trend]')).toBeNull();
    const insights = container.querySelector('[data-session-review-trend-insights]');
    expect(insights?.querySelector('[data-session-review-trend-connector] path')
      ?.getAttribute('d')).toBe('M25 0V18 M75 0V18');
    expect(insights?.querySelectorAll(
      '[data-session-deterministic-trend], [data-session-ai-trend-supplement]'
    )).toHaveLength(2);
    const toggle = insights?.querySelector<HTMLButtonElement>(
      '[data-session-ai-explanation-toggle]'
    );
    expect(toggle?.getAttribute('aria-expanded')).toBe('false');
    act(() => toggle?.click());
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
    expect(insights?.querySelector('[data-session-ai-explanation-content]')
      ?.textContent).toContain('后半程多数题目进入良好档位');
  });

  it('题目选择同步更新主辅卡与热力图当前行', () => {
    const container = renderReport();
    act(() => container.querySelector<HTMLButtonElement>(
      '[data-session-card-select="card-8"]'
    )?.click());
    const details = container.querySelector('[data-session-question-report] > article');
    expect(details?.children).toHaveLength(3);
    expect(details?.firstElementChild?.textContent).toContain('客户异议回应');
    expect(details?.children[1]?.textContent).toContain('能够复述诉求并用事实回应异议');
    const heatmap = container.querySelector('[aria-label="整轮题目与维度热力图"]');
    const option = JSON.parse(heatmap?.getAttribute('data-chart-option') ?? '{}');
    const selectedCells = option.series[0].data.filter(
      (cell: { itemStyle?: { borderWidth?: number } }) => cell.itemStyle?.borderWidth === 2.5
    );
    expect(selectedCells).toHaveLength(5);
    expect(selectedCells.every((cell: { value: number[] }) => cell.value[1] === 6))
      .toBe(true);
  });

  it('AI 不完整和小样本保留确定性指标及可解释的降级状态', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    review.report.aggregate.validCardCount = 3;
    for (const distribution of Object.values(review.report.statistics.dimensionDistributions)) {
      distribution.sampleCount = 3;
    }
    review.report.quality.narrativeCompleteness = { completed: 5, expected: 6, ratio: 5 / 6 };
    const container = renderReport(review);
    expect(container.querySelector('[data-session-review-quality]')).toBeTruthy();
    expect(container.querySelectorAll('[data-session-kpi-card]')).toHaveLength(5);
    expect(container.querySelectorAll('[data-diagnosis-chart]')).toHaveLength(3);
    expect(container.querySelector('[data-diagnosis-card]')?.textContent)
      .toMatch(/样本不足|Not enough samples/);
    expect(container.querySelectorAll('[data-session-priority-card]')).toHaveLength(3);
    expect(container.querySelectorAll('[data-session-study-phase]')).toHaveLength(3);
  });
});
