// 复盘纯视觉组合组件的布局和动作插槽测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import {
  CandidateCardReviewInsight,
  CandidateSessionReviewInsight,
  InterviewerCardReviewInsight,
  InterviewerSessionReviewInsight,
} from '../index';
import {
  candidateCardReviewFixtures,
  interviewerCardAssessmentFixtures,
} from '../__storybooks__/singleCardReadyFixtures';

const roots: ReturnType<typeof createRoot>[] = [];

/** 为纯视觉组件提供稳定、无领域依赖的展示模型。 */
const displayModel: DisplayModel = {
  theme: 'blue',
  sections: [
    {
      key: 'summary',
      title: '摘要',
      fields: [
        {
          key: 'summary-text',
          label: '结论',
          kind: 'text',
          textVariant: 'body',
          value: '回答已覆盖关键问题。',
        },
      ],
    },
  ],
};

const dimensionEvidence = [
  { id: 'relevance', label: '切题度', score: 85, evidence: '直接回应了问题核心。' },
  { id: 'reliability', label: '可靠性', score: 80, evidence: '主要结论正确且前后一致。' },
  { id: 'coverage', label: '完整度', score: 75, evidence: '遗漏了异常边界。' },
  { id: 'substantiation', label: '说服力', score: 70, evidence: '案例缺少量化结果。' },
  { id: 'clarity', label: '清晰度', score: 90, evidence: '结构清楚、重点明确。' },
];

/** 挂载纯展示组件。 */
const renderInsight = (element: React.ReactNode) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(element));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('review insight surfaces', () => {
  it('面试者 ready 单题复盘使用并列摘要、主次图表和双栏诊断阅读布局', () => {
    const fixture = candidateCardReviewFixtures.medium;
    const card = renderInsight(
      <CandidateCardReviewInsight
        derived={fixture.derived}
        displayModel={displayModel}
        review={fixture.output}
        status="ready"
        title="单题复盘"
      />
    );

    expect(card.querySelectorAll('[data-single-card-chart]')).toHaveLength(5);
    expect(card.querySelector('[data-review-provenance]')).toBeNull();
    expect(
      card.querySelector('[data-review-narrative-summary]')?.textContent
    ).toBe(fixture.output.overall.summary);
    expect(card.querySelector('[data-candidate-review-context]')?.textContent).toContain(
      fixture.output.intent
    );
    expect(card.querySelector('[data-candidate-review-context]')?.textContent).toContain(
      fixture.output.reviewFocus
    );
    expect(card.querySelector('[data-result-completeness="100"]')).toBeTruthy();
    expect(card.textContent).not.toContain('更强模型');
    expect(card.querySelectorAll('[data-chart-description]')).toHaveLength(4);
    expect(card.textContent).toContain(
      '红色 <60、黄色 60–74、蓝色 75–89、绿色 90–100'
    );
    expect(card.textContent).toContain('实际贡献 / 权重上限');
    expect(card.textContent).toContain('单卡总分69');
    expect(card.textContent).not.toContain('总分档位');
    expect(card.querySelectorAll('[data-candidate-review-metric]')).toHaveLength(3);
    expect(card.querySelectorAll('[data-candidate-secondary-chart]')).toHaveLength(3);
    const radarStage = card.querySelector('[data-single-card-radar-stage]');
    expect(radarStage).toBeTruthy();
    const radarLayout = card.querySelector('[data-candidate-review-radar-layout]');
    const metricsCard = radarLayout?.querySelector(
      '.candidate-card-review-radar__metrics-card'
    );
    const radarPlot = radarStage?.querySelector<HTMLElement>(
      '[data-single-card-radar-plot]'
    );
    expect(
      radarPlot?.querySelector('[data-radar-boundary="subtle"]')
    ).toBeTruthy();
    expect(
      radarStage?.querySelector('[data-radar-summary] [data-total-score]')
    ).toBeTruthy();
    expect(
      radarStage?.querySelector('[data-radar-summary]')?.textContent
    ).toContain('部分命中');
    expect(metricsCard?.querySelectorAll('[data-candidate-review-metric]')).toHaveLength(3);
    expect(
      metricsCard?.querySelector('[data-candidate-review-radar-focus]')?.textContent
    ).toContain('当前关注说服力');
    expect(
      radarLayout?.querySelector('[data-candidate-review-insight-card="guidance"]')
        ?.textContent
    ).toContain('补充一个真实结果指标');
    expect(radarPlot).toBeTruthy();
    expect(card.querySelector('details')).toBeNull();
    expect(card.querySelector('[data-full-rewrite]')?.textContent).toContain(
      fixture.output.overall.fullRewriteExample
    );
    expect(card.querySelector('[data-active-guidance]')?.textContent).toContain(
      '补充一个真实结果指标'
    );
    expect(
      card.querySelector('[data-leverage-conclusion]')?.textContent
    ).toContain('说服力理论上还可释放约');
    expect(
      card.querySelector('[data-leverage-conclusion]')?.textContent
    ).toContain('9');
    expect(card.textContent).toContain('没有数据、结果变化或他人反馈');
    expect(card.textContent).toContain('补充一个真实结果指标');
    act(() =>
      card
        .querySelector<HTMLButtonElement>('[data-dimension-id="clarity"]')
        ?.click()
    );
    expect(card.textContent).toContain('背景铺陈偏长');
    expect(card.textContent).toContain('压缩背景');
    expect(card.textContent).toContain('因此我先统一验收目标');
    expect(card.textContent).toContain('当前关注清晰度');
    expect(
      card
        .querySelector('[data-candidate-review-insight-card="guidance"]')
        ?.textContent
    ).toContain('压缩背景');
    expect(card.textContent).not.toContain('没有数据、结果变化或他人反馈');
  });

  it('面试者单卡没有任何维度分时仍展示五维雷达暂缺态', () => {
    const card = renderInsight(
      <CandidateCardReviewInsight
        derived={{ scoreBand: 'missing' }}
        displayModel={displayModel}
        review={{ dimensions: {}, overall: {} }}
        status="partial"
        title="单题复盘"
      />
    );

    expect(card.querySelector('[aria-label="五维回答质量雷达图"]')).toBeTruthy();
    expect(card.querySelector('[data-radar-empty]')?.textContent).toBe(
      '五维评分暂缺'
    );
  });

  it('面试官 A1 工作台使用决策详情而非面试者改进结构', () => {
    const fixture = interviewerCardAssessmentFixtures.medium;
    const card = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentOutput={fixture.output.assessment}
        assessmentStatus="ready"
        derived={fixture.derived}
        nextQuestionDraft={fixture.output.nextQuestion}
        title="单题评分"
      />
    );

    expect(card.querySelectorAll('[data-single-card-chart]')).toHaveLength(6);
    expect(
      card.querySelector('[data-review-narrative-summary]')?.textContent
    ).toBe(fixture.output.assessment.summary);
    expect(card.querySelector('[data-review-provenance]')?.textContent).toContain(
      'AI 评价'
    );
    expect(card.querySelectorAll('[data-chart-description]')).toHaveLength(5);
    expect(card.textContent).toContain('单卡总分69');
    expect(
      card.querySelector('[data-single-card-radar-plot]')
    ).toBeTruthy();
    expect(
      card.querySelector('[data-candidate-secondary-chart="contribution"]')
    ).toBeTruthy();
    expect(
      card.querySelector('[data-interviewer-score-chart="signal-distribution"]')
    ).toBeTruthy();
    expect(card.querySelector('[data-interviewer-dimension-workspace]')?.textContent).toContain(
      fixture.output.assessment.dimensions.substantiation.detail.followUpProbe
    );
    expect(card.textContent).toContain('分数依据');
    expect(card.textContent).not.toContain('完整改写');
    expect(
      card
        .querySelector<HTMLElement>(
          '[data-interviewer-signal-mix-item="positive"] span[aria-hidden="true"]'
        )
        ?.style.backgroundColor
    ).toBe('var(--ui-status-success)');
    expect(
      card
        .querySelector<HTMLElement>(
          '[data-interviewer-signal-mix-item="insufficient"] span[aria-hidden="true"]'
        )
        ?.style.backgroundColor
    ).toBe('var(--ui-text-subtle)');
  });

  it('单卡与整轮面试者界面保留动作插槽', () => {
    const onRegenerate = vi.fn();
    const card = renderInsight(
      <CandidateCardReviewInsight
        displayModel={displayModel}
        headerAction={<button onClick={onRegenerate} type="button">重新生成</button>}
        status="ready"
        title="单题复盘"
      />
    );
    const session = renderInsight(
      <CandidateSessionReviewInsight
        displayModel={displayModel}
        headerAction={<button type="button">重新生成整轮</button>}
        status="stale"
        title="整轮复盘"
      />
    );

    act(() => card.querySelector('button')?.click());
    expect(onRegenerate).toHaveBeenCalledOnce();
    expect(card.textContent).toContain('回答已覆盖关键问题。');
    expect(session.querySelector('[data-review-insight-status="stale"]')).toBeTruthy();
  });

  it('面试者单卡 ready 提供五维证据、优势、缺口和行动建议', () => {
    const card = renderInsight(
      <CandidateCardReviewInsight
        dimensionEvidence={dimensionEvidence}
        displayModel={displayModel}
        diagnosis={{
          mainGap: '缺少异常边界和量化结果。',
          scoreRationale:
            '回答方向正确且表达清晰，但覆盖度和论证仍受到关键证据缺失的影响。',
          strongestPoint: '结构清楚，能够直接回应问题核心。',
        }}
        improvementPlan={{
          answerStructure: [
            '先给出判断与适用条件',
            '再用真实案例说明行动和结果',
            '最后补充异常边界与取舍',
          ],
          improvedExample:
            '我会先确认问题边界，再说明采用方案、关键行动和量化结果，最后交代异常情况的处理。',
          priorityAction: '补上一个有行动、结果和取舍的真实案例。',
        }}
        status="ready"
        title="单题复盘"
      />
    );

    expect(card.querySelectorAll('[data-dimension-evidence-trigger]')).toHaveLength(5);
    expect(card.textContent).toContain('直接回应了问题核心。');
    act(() =>
      card.querySelector<HTMLButtonElement>('[data-dimension-id="clarity"]')?.click()
    );
    expect(card.textContent).toContain('结构清楚、重点明确。');
    expect(card.textContent).toContain('关键缺口');
    expect(card.textContent).toContain('优先改进');
    expect(card.textContent).toContain('答题结构');
    expect(card.textContent).toContain('改写示例');
    expect(card.textContent).toContain('异常边界与取舍');
  });

  it('面试官单题把下一题放在评分详情之前并保留全部动作插槽', () => {
    const onConfirm = vi.fn();
    const container = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentStatus="ready"
        headerAction={<button type="button">重新评分</button>}
        competencySignals={[
          {
            competency: '客户沟通',
            evidence: '能说明如何对齐目标并处理分歧。',
            signal: 'positive',
          },
          {
            competency: '复杂冲突处理',
            evidence: '只描述了原则，缺少高压场景下的实例。',
            signal: 'insufficient',
          },
        ]}
        decision={{
          action: 'follow_up',
          rationale: '基础判断可用，但需要用边界场景验证稳定性。',
        }}
        dimensionEvidence={dimensionEvidence}
        nextQuestionDraft={{
          evaluationFocus: [
            '能否识别冲突中的核心利益',
            '能否给出可执行的协商步骤',
            '能否说明结果与反思',
          ],
          difficulty: 'intermediate',
          questionText:
            '请举例说明你如何处理一次高压的跨团队冲突？',
          rationale: '当前回答只有原则，需要验证复杂场景下的真实行动。',
          referenceAnswer: {
            explanation: '优质回答应展示完整情境、个人行动、可验证结果与反思。',
            keyPoints: ['冲突背景', '个人行动', '量化结果', '复盘改进'],
            summary: '用 STAR 结构说明冲突判断、协商行动和结果。',
          },
        }}
        nextQuestionAction={
          <div>
            <button onClick={onConfirm} type="button">确认下一题</button>
            <button type="button">换题</button>
            <button type="button">取消换题</button>
            <button type="button">重试</button>
          </div>
        }
        riskFlags={['高压冲突中的实际行动证据不足']}
        title="单题评分"
      />
    );

    const nextQuestion = container.querySelector('[data-interviewer-next-question]');
    const assessment = container.querySelector('[data-interviewer-assessment-detail]');
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-interviewer-next-question] button')
        ?.click()
    );
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(container.querySelectorAll('[data-interviewer-next-question] button')).toHaveLength(4);
    expect(container.textContent).toContain('重新评分');
    expect(container.textContent).toContain('能力证据信号');
    expect(
      container.querySelector('[data-interviewer-score-chart="signal-distribution"]')
    ).toBeTruthy();
    expect(container.textContent).toContain('待验证风险');
    expect(container.textContent).toContain('AI 建议');
    expect(container.textContent).toContain('为什么现在问');
    expect(container.textContent).toContain('考察重点');
    expect(container.textContent).toContain('参考答案');
    expect(container.textContent).toContain('复盘改进');
    expect(nextQuestion?.compareDocumentPosition(assessment as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('面试官整轮界面可独立显示生成和错误状态', () => {
    const generating = renderInsight(
      <InterviewerSessionReviewInsight
        displayModel={displayModel}
        status="generating"
        title="整轮评价"
      />
    );
    const error = renderInsight(
      <InterviewerSessionReviewInsight
        displayModel={displayModel}
        errorMessage="生成失败，请重试。"
        status="error"
        title="整轮评价"
      />
    );

    expect(
      generating.querySelector('[data-review-insight-status="generating"]')
    ).toBeTruthy();
    expect(
      generating.querySelector('[data-review-insight-skeleton]')
    ).toBeTruthy();
    expect(error.textContent).toContain('生成失败，请重试。');
  });

  it('面试官单题透传下一题 generating 状态与取消动作', () => {
    const container = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentStatus="ready"
        nextQuestionDraft={undefined}
        nextQuestionAction={<button type="button">取消换题</button>}
        nextQuestionStatus="generating"
        title="单题评分"
      />
    );

    expect(
      container.querySelector('[data-next-question-status="generating"]')
    ).toBeTruthy();
    expect(container.textContent).toContain('取消换题');
  });

  it('单卡洞察不完整显示完成度与更强模型建议', () => {
    const container = renderInsight(
      <CandidateCardReviewInsight
        displayModel={displayModel}
        incompleteState={{ completeness: 60, kind: 'insight' }}
        status="partial"
        title="单题复盘"
      />
    );

    expect(container.textContent).toContain('洞察完整度 60%');
    expect(container.textContent).toContain('建议选择能力更强的模型');
    expect(
      container.querySelector('[data-review-insight-completeness="60"]')
    ).toBeTruthy();
  });

  it('逐维洞察缺失时单独展示全局兜底而不伪装成当前维度', () => {
    const container = renderInsight(
      <CandidateCardReviewInsight
        displayModel={displayModel}
        incompleteState={{ completeness: 15, kind: 'insight' }}
        review={{
          dimensions: {
            relevance: { score: 90 },
            reliability: { score: 85 },
            coverage: { score: 75 },
            substantiation: { score: 70 },
            clarity: { score: 90 },
          },
          globalDetail: {
            strength: '缓存策略描述较完整。',
            gap: '缺少底层数据类型分析。',
            improvementAction: '补充数据类型选择依据。',
            rewriteExample: '先说明数据特征，再选择缓存策略。',
          },
          overall: {},
        }}
        status="partial"
        title="单题复盘"
      />
    );

    expect(container.textContent).toContain('洞察完整度 15%');
    expect(container.textContent).toContain('维度洞察暂不完整');
    expect(container.textContent).toContain('模型提供的全局分析');
    expect(container.textContent).toContain('缓存策略描述较完整。');
    expect(container.textContent).toContain('先说明数据特征，再选择缓存策略。');
    expect(container.querySelector('[data-global-fallback-insight]')).toBeTruthy();
  });

  it('优秀维度没有改进三项时明确展示无需专项改进', () => {
    const container = renderInsight(
      <CandidateCardReviewInsight
        displayModel={displayModel}
        incompleteState={{ completeness: 100, kind: 'insight' }}
        review={{
          dimensions: {
            relevance: {
              score: 95,
              evidence: '回答直接覆盖题目核心。',
              detail: { strength: '结论高度切题。' },
            },
          },
          overall: { summary: '切题度表现扎实。' },
        }}
        status="partial"
        title="单题复盘"
      />
    );

    expect(container.textContent).toContain(
      '本维度已达到优秀档，暂无专项改进，建议保持当前表现。'
    );
    expect(container.textContent).not.toContain('维度洞察暂不完整');
  });

  it('面试者过期结果沿用 ready 布局并仅追加过期提示', () => {
    const fixture = candidateCardReviewFixtures.medium;
    const container = renderInsight(
      <CandidateCardReviewInsight
        derived={fixture.derived}
        displayModel={displayModel}
        review={fixture.output}
        status="stale"
        title="单题复盘"
      />
    );

    expect(container.querySelector('[data-single-card-overview]')).toBeTruthy();
    expect(container.querySelector('[data-full-rewrite]')).toBeTruthy();
    expect(container.querySelector('[data-result-stale]')).toBeTruthy();
    expect(container.textContent).not.toContain('本题期望能力');
    expect(container.querySelector('[data-result-completeness="100"]')).toBeTruthy();
  });

  it('面试者不完整结果在原区块提示且保留其余 ready 内容', () => {
    const fixture = candidateCardReviewFixtures.medium;
    const partialReview = structuredClone(fixture.output);
    (partialReview.dimensions as Partial<
      typeof partialReview.dimensions
    >).clarity = undefined;
    const scoringIncomplete = renderInsight(
      <CandidateCardReviewInsight
        derived={{ ...fixture.derived, totalScore: undefined }}
        displayModel={displayModel}
        incompleteState={{ completeness: 60, kind: 'scoring' }}
        review={partialReview}
        status="partial"
        title="单题复盘"
      />
    );
    const insightIncomplete = renderInsight(
      <CandidateCardReviewInsight
        derived={fixture.derived}
        displayModel={displayModel}
        incompleteState={{ completeness: 60, kind: 'insight' }}
        missingSections={['dimension-detail', 'full-rewrite']}
        review={fixture.output}
        status="partial"
        title="单题复盘"
      />
    );

    expect(scoringIncomplete.querySelector('[data-single-card-overview]')).toBeTruthy();
    expect(scoringIncomplete.textContent).toContain('清晰度（缺失）');
    expect(
      scoringIncomplete.querySelector('[data-dimension-missing="clarity"]')
    ).toBeTruthy();
    expect(scoringIncomplete.querySelector('[data-total-score]')?.textContent).toContain(
      '暂缺'
    );
    expect(scoringIncomplete.querySelectorAll('[data-dimension-score]')).toHaveLength(4);
    expect(scoringIncomplete.querySelector('[data-full-rewrite]')).toBeTruthy();
    expect(insightIncomplete.querySelector('[data-single-card-overview]')).toBeTruthy();
    expect(insightIncomplete.querySelector('[data-missing-section="dimension-detail"]')).toBeTruthy();
    expect(insightIncomplete.querySelector('[data-missing-section="full-rewrite"]')).toBeTruthy();
    expect(insightIncomplete.textContent).toContain('更强模型');
  });

  it('面试官不完整结果保留下一题与 ready 骨架并在缺失区块提示', () => {
    const fixture = interviewerCardAssessmentFixtures.medium;
    const container = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentOutput={fixture.output.assessment}
        assessmentStatus="partial"
        derived={fixture.derived}
        incompleteState={{ completeness: 75, kind: 'insight' }}
        missingSections={['dimension-detail', 'decision-signals']}
        nextQuestionDraft={fixture.output.nextQuestion}
        title="单题评分"
      />
    );

    expect(container.querySelector('[data-interviewer-next-question]')).toBeTruthy();
    expect(container.querySelector('[data-interviewer-score-overview]')).toBeTruthy();
    expect(container.querySelector('[data-missing-section="dimension-detail"]')).toBeTruthy();
    expect(container.querySelector('[data-missing-section="decision-signals"]')).toBeTruthy();
    expect(container.querySelector('[data-result-completeness="75"]')).toBeTruthy();
    expect(container.textContent).toContain('更强模型');
  });

  it('面试官评分维度缺失时展示已有维度且不推算总分', () => {
    const fixture = interviewerCardAssessmentFixtures.medium;
    const partialAssessment = structuredClone(fixture.output.assessment);
    (partialAssessment.dimensions as Partial<
      typeof partialAssessment.dimensions
    >).clarity = undefined;
    const container = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentOutput={partialAssessment}
        assessmentStatus="partial"
        derived={{ ...fixture.derived, totalScore: undefined }}
        incompleteState={{ completeness: 72, kind: 'scoring' }}
        nextQuestionDraft={fixture.output.nextQuestion}
        title="单题评分"
      />
    );

    expect(container.querySelector('[data-interviewer-score-overview]')).toBeTruthy();
    expect(container.textContent).toContain('说服力55');
    expect(container.textContent).toContain('清晰度暂缺');
    expect(container.querySelector('[data-total-score]')?.textContent).toContain(
      '暂缺'
    );
    expect(container.querySelectorAll('[data-radar-axis-select]')).toHaveLength(5);
  });

  it('面试官维度部分字段缺失时在字段原位显示暂缺', () => {
    const fixture = interviewerCardAssessmentFixtures.medium;
    const assessment = structuredClone(fixture.output.assessment);
    assessment.dimensions.relevance.detail = {
      positiveObservation: '能够直接回应题目。',
      concern: '',
      followUpProbe: '',
      scoreRationale: '',
    };
    const container = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentOutput={assessment}
        assessmentStatus="partial"
        derived={fixture.derived}
        title="单题评分"
      />
    );

    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-radar-axis-select="relevance"]')
        ?.click()
    );
    expect(container.textContent?.match(/暂缺/g)?.length).toBeGreaterThanOrEqual(
      3
    );
  });

  it('单卡评分不完整与无回答状态不伪造完整图表', () => {
    const partial = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentStatus="partial"
        incompleteState={{ kind: 'scoring' }}
        title="单题评分"
      />
    );
    const empty = renderInsight(
      <CandidateCardReviewInsight
        displayModel={displayModel}
        emptyMessage="当前卡片没有可用于复盘的实际回答。"
        status="empty"
        title="单题复盘"
      />
    );

    expect(partial.textContent).toContain('评分不完整');
    expect(partial.textContent).toContain('仅展示可验证内容');
    expect(partial.querySelector('[data-review-insight-skeleton]')).toBeNull();
    expect(empty.textContent).toContain('当前卡片没有可用于复盘的实际回答。');
    expect(empty.querySelector('[data-single-card-chart]')).toBeNull();
    expect(empty.querySelector('[data-structured-info-card]')).toBeNull();
  });

  it('面试官生成评分时不展示空的下一题卡片', () => {
    const container = renderInsight(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentStatus="generating"
        title="单题评分"
      />
    );

    expect(container.querySelector('[data-review-insight-skeleton]')).toBeTruthy();
    expect(container.querySelector('[data-interviewer-next-question]')).toBeNull();
  });
});
