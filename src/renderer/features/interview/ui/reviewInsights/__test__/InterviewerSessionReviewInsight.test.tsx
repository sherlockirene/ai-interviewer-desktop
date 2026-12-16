// @vitest-environment jsdom
import { act, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import i18n from 'i18n';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import { InterviewerSessionReviewInsight } from '../InterviewerSessionReviewInsight';
import type { InterviewerSessionReviewReadyContract } from '../__storybooks__/interviewerSessionReviewReadyContracts';
import { interviewerSessionReviewReadyFixture } from '../__storybooks__/interviewerSessionReviewReadyFixtures';

const roots: ReturnType<typeof createRoot>[] = [];

const sessionReviewText = (key: string): string =>
  i18n.t(`interviewerSessionReview.${key}`, { ns: 'interview' });

const ReadyInterviewerSession = InterviewerSessionReviewInsight as ComponentType<{
  /** 面试官整轮 Ready 的生产级视觉数据。 */
  review: InterviewerSessionReviewReadyContract;
  /** 旧展示链兼容所需的空模型。 */
  displayModel: DisplayModel;
  /** 既有重新生成动作。 */
  headerAction?: React.ReactNode;
  /** 当前视觉状态。 */
  status: 'ready' | 'stale';
  /** 面试官整轮结果标题。 */
  title: string;
}>;

const renderReady = (
  /** 当前用例要展示的整轮评分结果。 */
  review: InterviewerSessionReviewReadyContract = interviewerSessionReviewReadyFixture,
  /** 当前报告是否已经因输入变化过期。 */
  status: 'ready' | 'stale' = 'ready'
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <ReadyInterviewerSession
        displayModel={{ sections: [], theme: 'emerald' }}
        headerAction={<button type="button">重新生成整轮评分</button>}
        review={review}
        status={status}
        title="整轮评分"
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('InterviewerSessionReviewInsight', () => {
  it('按决策摘要到下一轮计划的顺序展示证据化瀑布流', () => {
    const container = renderReady();
    const summary = container.querySelector(
      '[data-interviewer-session-decision-summary]'
    );
    const overview = container.querySelector(
      '[data-interviewer-session-overview]'
    );
    const competencies = container.querySelector(
      '[data-interviewer-session-competencies]'
    );
    const risks = container.querySelector('[data-interviewer-session-risks]');
    const questions = container.querySelector(
      '[data-interviewer-session-question-evidence]'
    );
    const nextRound = container.querySelector(
      '[data-interviewer-session-next-round]'
    );

    expect(container.textContent).toContain('重新生成整轮评分');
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
          interviewerSessionReviewReadyFixture.report.quality
            .narrativeCompleteness.ratio *
            100
        )
      )
    );
    expect(header?.querySelector('[data-review-section-completeness-label]')?.textContent)
      .toMatch(/洞察完整度|Insight completeness/);
    expect(header?.querySelector('[data-review-section-action]')?.textContent)
      .toContain('重新生成整轮评分');
    expect(container.textContent).toContain('72');
    expect(container.textContent).toContain('8 / 9');
    expect(container.textContent).toContain(
      sessionReviewText('recommendation.mixed')
    );
    expect(container.querySelector('[data-review-provenance]')?.textContent).toMatch(
      /AI|本地|Local/
    );
    expect(summary).toBeTruthy();
    expect(overview).toBeTruthy();
    expect(competencies).toBeTruthy();
    expect(risks).toBeTruthy();
    expect(questions).toBeTruthy();
    expect(nextRound).toBeTruthy();
    expect(summary?.compareDocumentPosition(overview as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(overview?.compareDocumentPosition(competencies as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(questions?.compareDocumentPosition(nextRound as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(container.textContent).not.toMatch(/岗位JD|职位描述/);
    expect(container.textContent).toMatch(
      /波动为跨题标准差，数值越小越稳定|Volatility is the cross-question standard deviation; lower is more stable/
    );
    expect(container.textContent).toMatch(
      /蓝色右侧为支持题数，红色左侧为保留或风险题数|Blue bars on the right show supporting questions; red bars on the left show concerns or risks/
    );
    expect(
      container.querySelector('[data-decision-distribution-chart]')
    ).toBeTruthy();
  });

  it('能力主题和题目选择会联动对应证据详情', () => {
    const container = renderReady();

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-interviewer-competency-select="evidence-quality"]'
        )
        ?.click()
    );
    const activeCompetency = container.querySelector(
      '[data-interviewer-active-competency]'
    );
    expect(activeCompetency?.textContent).toContain('证据量化');
    expect(activeCompetency?.textContent).toContain('上线前后指标');
    expect(activeCompetency?.textContent).toContain('下一轮要求候选人');

    act(() =>
      container
        .querySelector<HTMLButtonElement>(
          '[data-interviewer-session-card-select="card-8"]'
        )
        ?.click()
    );
    const activeCard = container.querySelector(
      '[data-interviewer-session-active-card]'
    );
    expect(activeCard?.textContent).toContain('客户异议回应');
    expect(activeCard?.textContent).toContain(
      sessionReviewText('decision.pass')
    );
    expect(activeCard?.textContent).toContain('沟通协商');
  });

  it('整轮建议只在顶部作为主结论，图表概览展示单题建议分布', () => {
    const container = renderReady();
    const overview = container.querySelector(
      '[data-interviewer-session-overview]'
    );

    expect(
      container.querySelector(
        '[data-interviewer-session-recommendation-rationale]'
      )?.textContent
    ).toContain('核心方案能力基本成立');
    expect(
      overview?.querySelector('[data-interviewer-session-recommendation]')
    ).toBeNull();
    expect(
      overview?.querySelector(
        '[data-interviewer-session-decision-distribution]'
      )
    ).toBeTruthy();
    expect(
      overview?.querySelector('[data-decision-distribution-chart]')
    ).toBeTruthy();
  });

  it('逐题证据和下一轮计划直接展示内容面板，不再多套一层报告卡', () => {
    const container = renderReady();
    const questions = container.querySelector(
      '[data-interviewer-session-question-evidence]'
    );
    const nextRound = container.querySelector(
      '[data-interviewer-session-next-round]'
    );

    expect(questions?.closest('[data-session-report-panel]')).toBeNull();
    expect(nextRound?.closest('[data-session-report-panel]')).toBeNull();
    expect(
      nextRound?.querySelectorAll('[data-interviewer-next-round-item]')
    ).toHaveLength(3);
  });

  it('风险热力图用分类严重度图例解释内部数值编码', () => {
    const container = renderReady();
    const riskArea = container.querySelector('[data-interviewer-session-risks]');
    const legend = riskArea?.querySelector('[data-heatmap-category-legend]');

    expect(legend).toBeTruthy();
    expect(legend?.textContent).toMatch(/高风险|High risk/);
    expect(legend?.textContent).toMatch(/中风险|Medium risk/);
    expect(legend?.textContent).toMatch(/低风险|Low risk/);
    expect(legend?.textContent).toMatch(/未引用|Not cited/);
  });

  it('推荐结论展示依据和保留意见，下一轮计划展示双向判据', () => {
    const container = renderReady();
    const recommendation = container.querySelector(
      '[data-interviewer-session-recommendation]'
    );
    const planItems = container.querySelectorAll(
      '[data-interviewer-next-round-item]'
    );

    expect(recommendation?.textContent).toContain(
      sessionReviewText('recommendation.mixed')
    );
    expect(recommendation?.textContent).toContain('核心方案能力基本成立');
    expect(recommendation?.textContent).toContain('量化证据不足');
    expect(planItems).toHaveLength(3);
    expect(planItems[0]?.textContent).toContain(
      sessionReviewText('suggestedQuestion')
    );
    expect(planItems[0]?.textContent).toContain(
      sessionReviewText('positiveSignal')
    );
    expect(planItems[0]?.textContent).toContain(
      sessionReviewText('riskSignal')
    );
  });

  it('紧凑展示来源洞察和整轮叙述完整度，并对弱模型部分输出给出透明提示', () => {
    const incompleteReview: InterviewerSessionReviewReadyContract = {
      ...interviewerSessionReviewReadyFixture,
      report: {
        ...interviewerSessionReviewReadyFixture.report,
        quality: {
          ...interviewerSessionReviewReadyFixture.report.quality,
          sourceInsightCompleteness: {
            completed: 33,
            expected: 66,
            ratio: 0.5,
          },
          narrativeCompleteness: {
            completed: 2,
            expected: 5,
            ratio: 0.4,
          },
        },
      },
    };

    const container = renderReady(incompleteReview);
    const quality = container.querySelector(
      '[data-interviewer-session-quality]'
    );

    expect(quality?.textContent).toContain(
      sessionReviewText('sourceInsightCoverage')
    );
    expect(quality?.textContent).toContain('50%');
    expect(quality?.textContent).toContain(
      sessionReviewText('reportCompleteness')
    );
    expect(quality?.textContent).toContain('40%');
    expect(quality?.textContent).toContain(
      sessionReviewText('incompleteModelAdvice')
    );
  });

  it('弱模型缺少能力、风险和行动时保留 Ready 布局并在对应区块标明缺失', () => {
    const partialReview: InterviewerSessionReviewReadyContract = {
      ...interviewerSessionReviewReadyFixture,
      report: {
        ...interviewerSessionReviewReadyFixture.report,
        narrative: {
          overallSummary: '可核对的五维评分已生成。',
          competencyThemes: [],
          riskThemes: [],
          recommendation: {
            decision: 'unknown',
            basis: 'interview_evidence_only',
            rationale: '',
            supportingCardIds: [],
            reservations: [],
          },
        },
        quality: {
          ...interviewerSessionReviewReadyFixture.report.quality,
          narrativeCompleteness: {
            completed: 1,
            expected: 5,
            ratio: 0.2,
          },
        },
      },
      nextRoundPlan: [],
    };

    const container = renderReady(partialReview);

    expect(container.querySelector('[data-interviewer-session-overview]')).toBeTruthy();
    expect(container.querySelector('[data-interviewer-session-competencies]')).toBeTruthy();
    expect(container.querySelector('[data-interviewer-session-risks]')).toBeTruthy();
    expect(container.querySelector('[data-interviewer-session-next-round]')).toBeTruthy();
    const missingAiSection = sessionReviewText('missingAiSection');
    expect(
      container.textContent?.split(missingAiSection).length
    ).toBe(5);
  });

  it('AI 结论缺少有效题目引用时在能力、风险和建议区块分别提示', () => {
    const narrative = interviewerSessionReviewReadyFixture.report.narrative;
    const review: InterviewerSessionReviewReadyContract = {
      ...interviewerSessionReviewReadyFixture,
      report: {
        ...interviewerSessionReviewReadyFixture.report,
        narrative: {
          ...narrative,
          competencyThemes: narrative.competencyThemes.map(theme => ({
            ...theme,
            supportingCardIds: [],
            concernCardIds: [],
          })),
          riskThemes: narrative.riskThemes.map(theme => ({
            ...theme,
            evidenceCardIds: [],
          })),
          recommendation: {
            ...narrative.recommendation,
            supportingCardIds: [],
          },
        },
      },
    };

    const container = renderReady(review);

    const missingEvidenceReferences = sessionReviewText(
      'missingEvidenceReferences'
    );
    expect(
      container.textContent?.split(missingEvidenceReferences).length
    ).toBe(4);
  });

  it('整轮评分过期时保留 Ready 高保真报告并显示过期状态', () => {
    const container = renderReady(interviewerSessionReviewReadyFixture, 'stale');

    expect(
      container.querySelector('[data-interviewer-session-decision-summary]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-interviewer-session-overview]')
    ).toBeTruthy();
    expect(container.textContent).toMatch(/过期|stale/i);
  });
});
