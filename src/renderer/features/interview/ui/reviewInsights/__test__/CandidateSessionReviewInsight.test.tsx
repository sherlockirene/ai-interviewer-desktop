// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CandidateSessionReviewInsight } from '../CandidateSessionReviewInsight';
import { candidateSessionReviewReadyFixture } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyFixtures';
import type { CandidateSessionReviewReadyContract } from 'renderer/videoStories/interview/journey-v1/candidateSessionReviewReadyContracts';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';

const roots: ReturnType<typeof createRoot>[] = [];

const ReadySessionReview = CandidateSessionReviewInsight as ComponentType<{
  /** 正式整轮 Ready 报告数据。 */
  review: CandidateSessionReviewReadyContract;
  /** 旧组件兼容期所需的空展示模型。 */
  displayModel: DisplayModel;
  /** 标题右侧已有重新生成动作。 */
  headerAction?: React.ReactNode;
  /** 当前视觉状态。 */
  status: 'ready';
  /** 报告区域标题。 */
  title: string;
}>;

const renderReady = (
  /** 可覆盖默认 fixture 以验证视觉降级边界。 */
  review: CandidateSessionReviewReadyContract = candidateSessionReviewReadyFixture
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <ReadySessionReview
        displayModel={{ sections: [], theme: 'emerald' }}
        headerAction={<button type="button">重新生成整轮</button>}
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

describe('CandidateSessionReviewInsight', () => {
  it('按确认布局展示图表和解释文本', () => {
    const container = renderReady();

    expect(container.textContent).toContain('整轮复盘');
    expect(container.textContent).toContain('重新生成整轮');
    const header = container.querySelector<HTMLElement>(
      '[data-review-section-header][data-review-section-scope="session"]'
    );
    const completeness = header?.querySelector<HTMLElement>(
      '[data-result-completeness]'
    );
    expect(header?.className).toContain('sticky');
    expect(header?.className).toContain('top-0');
    expect(completeness?.getAttribute('data-result-completeness')).toBe(
      String(
        Math.round(
          candidateSessionReviewReadyFixture.report.quality
            .narrativeCompleteness.ratio *
            100
        )
      )
    );
    expect(header?.querySelector('[data-review-section-completeness-label]')?.textContent)
      .toBe('洞察完整度');
    expect(header?.querySelector('[data-review-section-action]')?.textContent)
      .toContain('重新生成整轮');
    expect(container.textContent).toContain('综合分');
    expect(container.textContent).toContain('75');
    expect(container.textContent).toContain('覆盖率');
    expect(container.textContent).toContain('89%');
    expect(container.querySelector('[data-review-provenance]')?.textContent).toMatch(
      /AI|本地|Local/
    );
    expect(
      container.querySelector('[data-review-narrative-summary]')?.textContent
    ).toBe(candidateSessionReviewReadyFixture.report.narrative.overallSummary);
    expect(container.textContent).toContain('8 / 9');
    expect(container.textContent).toContain('本轮变化');
    expect(container.querySelectorAll('[data-session-report-chart]')).toHaveLength(5);
    expect(
      container.querySelectorAll('[data-session-report-chart][data-chart-reveal-card]')
    ).toHaveLength(5);
    expect(container.querySelectorAll('[data-chart-description]')).toHaveLength(6);
    expect(container.querySelector('[role="tablist"]')).toBeNull();

    const overview = container.querySelector('[data-session-report-overview]');
    const conclusions = container.querySelector('[data-session-report-conclusions]');
    const questions = container.querySelector('[data-session-question-report]');
    const dimensions = container.querySelector('[data-session-dimension-report]');
    const studyPlan = container.querySelector('[data-session-study-plan]');
    expect(overview).toBeTruthy();
    expect(conclusions).toBeTruthy();
    expect(questions).toBeTruthy();
    expect(dimensions).toBeTruthy();
    expect(studyPlan).toBeTruthy();
    expect(overview?.compareDocumentPosition(conclusions as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(conclusions?.compareDocumentPosition(questions as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(questions?.compareDocumentPosition(dimensions as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(dimensions?.compareDocumentPosition(studyPlan as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(container.textContent).toContain('整体结论');
    expect(container.textContent).toContain('稳定优势');
    expect(container.textContent).toContain('关键短板');
    expect(
      container.querySelector('[data-session-deterministic-trend]')
    ).toBeTruthy();
    expect(container.textContent).toMatch(
      /本轮客观趋势|Verified session trend/
    );
    expect(
      container.querySelector('[data-session-ai-trend-supplement]')
    ).toBeTruthy();
    expect(container.textContent).toMatch(
      /AI 补充解读|AI supplemental interpretation/
    );
    expect(container.textContent).toMatch(
      /仅供语义参考|For semantic context only/
    );
    expect(container.textContent).toContain('波动');
    expect(container.textContent).toMatch(
      /整轮语义补充，不随当前维度切换|session-level semantic context and does not change with the selected dimension/
    );
  });

  it.each([
    ['单题', [72], /仅有 1 道有效题|Only 1 valid question/],
    ['持平', [75, 75, 75], /各题均为 75 分|Every question scored 75 points/],
    [
      '持续上升',
      [60, 70, 80],
      /从第 1 题 60 分持续升至第 3 题 80 分|rose continuously from 60 on question 1 to 80 on question 3/,
    ],
    [
      '持续下降',
      [80, 70, 60],
      /从第 1 题 80 分持续降至第 3 题 60 分|fell continuously from 80 on question 1 to 60 on question 3/,
    ],
    [
      '下探恢复',
      [83, 68, 86],
      /第 2 题下探至 68 分，随后回升至第 3 题 86 分|dipped to 68 on question 2, then recovered to 86 on question 3/,
    ],
    [
      '冲高回落',
      [70, 88, 75],
      /第 2 题冲高至 88 分，随后回落至第 3 题 75 分|peaked at 88 on question 2, then fell back to 75 on question 3/,
    ],
    [
      '一般波动',
      [70, 85, 75, 90],
      /在 70–90 分之间多次波动|fluctuated repeatedly between 70 and 90/,
    ],
  ])('客户端确定性描述%s轨迹', (_name, values, expected) => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    review.report.statistics.scoreTrend = values.map((value, index) => {
      const source = review.report.statistics.scoreTrend[index];
      if (!source) throw new Error('candidate_session_trend_fixture_missing');
      const activeDimensionId =
        review.report.statistics.improvementLeverage[0]?.dimensionId;
      if (!activeDimensionId) throw new Error('active_dimension_fixture_missing');
      return {
        ...source,
        order: index + 1,
        label: `第 ${index + 1} 题`,
        dimensions: { ...source.dimensions, [activeDimensionId]: value },
        value,
      };
    });
    review.report.statistics.scoreChange = values.at(-1)! - values[0]!;

    const container = renderReady(review);

    expect(
      container.querySelector('[data-session-deterministic-trend]')?.textContent
    ).toMatch(expected);
  });

  it('逐题趋势结论解释当前选中维度而不是单卡总分', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    const activeDimensionId =
      review.report.statistics.improvementLeverage[0]?.dimensionId;
    if (!activeDimensionId) throw new Error('active_dimension_fixture_missing');
    review.report.statistics.scoreTrend.forEach((point, index) => {
      point.value = 40;
      point.dimensions[activeDimensionId] = 60 + index * 5;
    });

    const container = renderReady(review);
    const trend = container.querySelector('[data-session-deterministic-trend]');

    expect(trend?.textContent).toContain('60');
    expect(trend?.textContent).toContain('95');
    expect(trend?.textContent).not.toContain('各题均为 40 分');
  });

  it('逐题趋势同时绘制五维并在本地切换当前趋势结论', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    for (const [index, point] of review.report.statistics.scoreTrend.entries()) {
      point.dimensions.clarity = 50 + index * 5;
    }

    const container = renderReady(review);
    const selectors = container.querySelectorAll(
      '[data-trend-series-select]'
    );
    expect(selectors).toHaveLength(5);
    expect(
      container.querySelector('[data-trend-series-select="relevance"]')
        ?.textContent
    ).toContain('切题度');
    expect(
      container.querySelector('[data-trend-series-select="clarity"]')
        ?.textContent
    ).toContain('清晰度');

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-trend-series-select="clarity"]'
        )
        ?.click()
    );

    const trendPanel = container
      .querySelector('[data-trend-series-select="clarity"]')
      ?.closest('[data-session-report-chart]');
    expect(trendPanel?.textContent).toContain('当前：清晰度');
    expect(
      container.querySelector('[data-session-deterministic-trend]')
        ?.textContent
    ).toMatch(/50.*85|50 on question 1.*85 on question 8/);
  });

  it('题目维度热力图正确说明横向和纵向比较方向', () => {
    const container = renderReady();

    expect(container.textContent).toContain(
      '横向比较同一道题的五个维度，纵向比较同一维度在不同题目的表现'
    );
    expect(container.textContent).not.toContain(
      '横向比较同一维度、纵向比较同一道题'
    );
  });

  it('五维得分环明确只表示均分而不表示稳定性', () => {
    const container = renderReady();

    expect(container.textContent).toContain('环越完整表示该维度均分越高');
    expect(container.textContent).toContain('不代表跨题稳定性');
    expect(container.textContent).not.toContain('表现越稳定扎实');
  });

  it('题目和维度选择会整体切换对应证据与改进内容', () => {
    const container = renderReady();
    expect(container.textContent).toContain('缓存一致性设计');
    expect(container.textContent).toContain('没有说明失效、回源和一致性取舍');

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-session-card-select="card-8"]')
        ?.click()
    );
    expect(container.textContent).toContain('客户异议回应');
    expect(container.textContent).toContain('能够复述诉求并用事实回应异议');
    expect(container.textContent).toContain('可以进一步说明长期跟踪机制');

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-session-dimension-select="substantiation"]'
        )
        ?.click()
    );
    const dimensionDetail = container.querySelector(
      '[data-session-active-dimension]'
    );
    expect(dimensionDetail?.textContent).toContain('说服力');
    expect(dimensionDetail?.textContent).toContain('真实指标和结果证据');
    expect(dimensionDetail?.textContent).toContain('每个关键判断补充数字');
    expect(
      dimensionDetail?.querySelectorAll('[data-session-dimension-evidence]')
    ).toHaveLength(2);
    const overviewDiagnosis = container.querySelector(
      '[data-diagnosis-card]'
    );
    expect(overviewDiagnosis?.textContent).toContain(
      '真实指标和结果证据是全轮最常见短板'
    );
    expect(overviewDiagnosis?.textContent).toContain(
      '为每个关键判断补充数字、事实或他人反馈'
    );
  });

  it('复习计划只展示优先卡片和三个阶段，不出现未实现的成长功能', () => {
    const container = renderReady();
    const studyPlan = container.querySelector('[data-session-study-plan]');

    expect(
      studyPlan?.querySelectorAll('[data-session-priority-card]')
    ).toHaveLength(3);
    expect(studyPlan?.querySelectorAll('[data-session-study-phase]')).toHaveLength(
      3
    );
    expect(studyPlan?.textContent).toContain('补结构');
    expect(studyPlan?.textContent).toContain('强证据');
    expect(studyPlan?.textContent).toContain('模拟复述');
    expect(studyPlan?.textContent).not.toContain('成长曲线');
    expect(studyPlan?.textContent).not.toContain('开始复习');
  });

  it('复用单题雷达并在下方展示三栏当前维度诊断', () => {
    const container = renderReady();
    const radar = container.querySelector('[data-single-card-radar-stage]');
    const diagnosis = container.querySelector('[data-diagnosis-card]');
    expect(radar).toBeTruthy();
    expect(container.querySelectorAll('[data-session-insight-chart-card]')).toHaveLength(4);
    expect(diagnosis?.querySelectorAll('[data-diagnosis-chart]')).toHaveLength(3);
    expect(radar?.compareDocumentPosition(diagnosis as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(diagnosis?.textContent).toContain('可靠性');
    expect(diagnosis?.textContent).toContain('73.8–80.0');
    expect(diagnosis?.querySelector('[data-diagnosis-stage-change]')?.textContent).toBe('+10');
    expect(diagnosis?.querySelectorAll('[data-diagnosis-stage-bar]')).toHaveLength(2);
    expect(diagnosis?.querySelector('[data-diagnosis-ai-action]')?.textContent).toContain('每个方案至少补充一个验证指标');
    expect(diagnosis?.querySelector('[data-diagnosis-range-whisker]')?.textContent).toContain('缓存一致性设计');
  });

  it('有效题目少于四道时保持三栏布局并在原位解释样本不足', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    review.report.aggregate.validCardCount = 3;
    review.report.aggregate.includedCardIds = ['card-1', 'card-2', 'card-3'];
    const container = renderReady(review);
    expect(
      container.querySelector('.session-dimension-diagnosis__insufficient')
    ).toBeTruthy();
    expect(container.textContent).toMatch(/样本不足|Not enough samples/);
    expect(container.textContent).not.toContain('P25–P75 为');
  });

  it('弱模型缺少维度解释时保留完整布局并透明提示报告完整度', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    delete review.report.narrative.dimensionInsights.clarity;
    review.report.quality.narrativeCompleteness = {
      completed: 5,
      expected: 6,
      ratio: 5 / 6,
    };
    const container = renderReady(review);

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-session-dimension-select="clarity"]'
        )
        ?.click()
    );

    expect(container.querySelector('[data-session-review-quality]')).toBeTruthy();
    expect(container.textContent).toContain('83%');
    expect(container.textContent).toMatch(/更强的模型|stronger model/);
    expect(container.textContent).toMatch(
      /该维度的反复缺口暂缺|recurring gap for this dimension is unavailable/
    );
  });

  it('AI 解读失败时保留全部确定性图表并在报告内提示独立重试', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    review.report.narrative = {
      overallSummary: '',
      trendExplanation: '',
      stableStrengths: [],
      recurringGaps: [],
      dimensionInsights: {},
    };
    review.studyPlan.phases = [];
    review.report.quality.narrativeStatus = 'error';
    review.report.quality.narrativeError = {
      code: 'invalid_replay_session_review',
      message: '模型未生成有效的本轮复盘，请重试或更换模型。',
      retryable: true,
    };
    review.report.quality.narrativeCompleteness = {
      completed: 0,
      expected: 25,
      ratio: 0,
    };
    const container = renderReady(review);

    expect(container.querySelectorAll('[data-session-report-chart]')).toHaveLength(
      5
    );
    expect(container.querySelector('[data-session-narrative-error]')).toBeTruthy();
    expect(container.textContent).toMatch(/AI 解读生成失败|AI narrative failed/);
    expect(container.textContent).toMatch(/重新生成整轮|Regenerate/);
  });

  it('当前维度后半段下降时用风险色表达变化方向', () => {
    const review = structuredClone(candidateSessionReviewReadyFixture);
    review.report.statistics.dimensionDistributions.reliability.firstHalfAverage =
      81;
    review.report.statistics.dimensionDistributions.reliability.secondHalfAverage =
      71;
    review.report.statistics.dimensionDistributions.reliability.change = -10;

    const container = renderReady(review);
    const diagnosis = container.querySelector(
      '[data-diagnosis-card]'
    );

    expect(diagnosis?.querySelector<HTMLElement>('[data-diagnosis-stage-change]')?.style.color).toBe('var(--ui-status-error)');
    expect(diagnosis?.querySelector('[data-diagnosis-stage-change]')?.textContent).toBe('-10');
  });
});
