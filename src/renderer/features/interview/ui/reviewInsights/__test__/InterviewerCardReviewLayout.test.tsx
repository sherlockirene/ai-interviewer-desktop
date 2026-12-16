// 面试官单题评分的图表层级与下一题信息密度回归测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { DisplayModel } from 'renderer/domain/display/DisplayModel';
import { InterviewerCardReviewInsight } from '../InterviewerCardReviewInsight';
import { interviewerCardAssessmentFixtures } from '../__storybooks__/interviewerCardAssessmentFixtures';

const roots: ReturnType<typeof createRoot>[] = [];

const displayModel: DisplayModel = {
  theme: 'blue',
  sections: [],
};

const renderCard = () => {
  const fixture = interviewerCardAssessmentFixtures.medium;
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() =>
    root.render(
      <InterviewerCardReviewInsight
        assessmentModel={displayModel}
        assessmentOutput={fixture.output.assessment}
        assessmentStatus="ready"
        derived={fixture.derived}
        incompleteState={{ completeness: 86, kind: 'insight' }}
        nextQuestionDraft={fixture.output.nextQuestion}
        nextQuestionStatus="ready"
        title="单题评分"
      />
    )
  );
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('InterviewerCardReviewInsight layout', () => {
  it('复用面试者模式已确认的雷达与三图组合，并保持统一维度联动', () => {
    const container = renderCard();
    const overview = container.querySelector('[data-interviewer-score-overview]');

    expect(overview?.querySelector('[data-candidate-review-charts]')).toBeTruthy();
    expect(
      overview?.querySelectorAll('[data-candidate-secondary-chart]')
    ).toHaveLength(3);
    expect(overview?.querySelector('[data-score-ring-select="clarity"]')).toBeTruthy();
    expect(
      overview?.querySelector('[data-candidate-secondary-chart="contribution"]')
    ).toBeTruthy();
    expect(
      overview?.querySelector('[data-candidate-secondary-chart="leverage"]')
    ).toBeTruthy();
    expect(
      container.querySelector(
        '[data-interviewer-score-chart="signal-distribution"]'
      )
    ).toBeTruthy();
    expect(
      overview?.querySelectorAll('[data-radar-axis-select]')
    ).toHaveLength(5);
  });

  it('将下一题工作台放在评分图表之前，并将复盘支持卡片留在评分区', () => {
    const container = renderCard();
    const workbench = container.querySelector(
      '[data-interviewer-next-question-workbench]'
    );
    const bento = container.querySelector('[data-interviewer-review-bento]');
    const supportItems = Array.from(
      bento?.querySelector('[data-interviewer-review-support-stack]')?.children ?? []
    ).map(item => item.getAttribute('data-interviewer-bento-item'));

    expect(
      Boolean(
        workbench &&
          bento &&
          (workbench.compareDocumentPosition(bento) &
            Node.DOCUMENT_POSITION_FOLLOWING)
      )
    ).toBe(true);
    expect(
      bento?.querySelector('[data-interviewer-bento-item="next-question"]')
    ).toBeNull();
    expect(supportItems).toEqual([
      'dimension-workspace',
      'assessment-signals',
    ]);
  });

  it('按内容将概览、辅助卡与信号错落编排，而非逐行拉满', () => {
    const container = renderCard();
    const bento = container.querySelector('[data-interviewer-review-bento]');
    const items = Array.from(bento?.children ?? []).map(item =>
      item.getAttribute('data-interviewer-bento-item')
    );

    expect(items).toEqual(['score-overview', 'support-stack']);
    expect(
      bento
        ?.querySelector('[data-interviewer-review-support-stack]')
        ?.querySelectorAll('[data-interviewer-bento-item]')
    ).toHaveLength(2);
    expect(
      Array.from(
        bento?.querySelector('[data-interviewer-review-support-stack]')?.children ?? []
      ).map(item => item.getAttribute('data-interviewer-bento-item'))
    ).toEqual(['dimension-workspace', 'assessment-signals']);
    expect(
      bento?.querySelector(
        '[data-interviewer-bento-item="score-overview"] .interviewer-score-overview-container'
      )
    ).toBeTruthy();

    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardReviewLayout.css'
      ),
      'utf8'
    );
    expect(styles).toContain('grid-template-areas');
    expect(styles).toContain('"score-overview support-stack"');

    const storySource = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/experimentalStories/InterviewerSingleCardReviewDensity.stories.tsx'
      ),
      'utf8'
    );
    expect(storySource).toContain('data-card-review-card');
  });

  it('中屏让评分概览使用完整图表宽度，宽屏再切换为双列错落布局', () => {
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardReviewLayout.css'
      ),
      'utf8'
    );

    expect(styles).toContain('@container interviewer-review (min-width: 1140px)');
    expect(styles).toContain('"score-overview score-overview"');
    expect(styles).toContain('"support-stack support-stack"');
    expect(styles).toContain('@container interviewer-review (min-width: 1440px)');
    expect(styles).toContain('minmax(0, 2.1fr) minmax(0, 1fr)');
    expect(styles).toContain('"score-overview support-stack"');
  });

  it('按卡片自身宽度排版下一题与维度证据，不使用视口断点挤压内容', () => {
    const container = renderCard();
    const nextQuestionGrid = container.querySelector<HTMLElement>(
      '[data-next-question-status="ready"]'
    );
    const dimensionGrid = container.querySelector<HTMLElement>(
      '[data-interviewer-dimension-workspace] > div.grid'
    );
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardReviewLayout.css'
      ),
      'utf8'
    );

    expect(nextQuestionGrid?.className).not.toContain('lg:grid-cols-');
    expect(nextQuestionGrid?.className).not.toContain('lg:col-span-');
    expect(dimensionGrid?.className).not.toContain('lg:grid-cols-');
    expect(styles).toContain('@container interviewer-next-question (min-width: 640px)');
    expect(styles).not.toContain('@container interviewer-next-question (min-width: 900px)');
    expect(styles).not.toContain('@container interviewer-next-question (min-width: 1280px)');
    expect(styles).toContain('@container interviewer-review (min-width: 1140px)');
  });

  it('保持题干通栏主视觉，仅在下方并列理由与考察重点卡片', () => {
    const container = renderCard();
    const question = container.querySelector('[data-next-question-main]');
    const tags = container.querySelector('[data-next-question-tags]');
    const meta = container.querySelector('[data-next-question-meta]');
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardReviewLayout.css'
      ),
      'utf8'
    );

    expect(tags?.parentElement).toBe(question);
    expect(question?.parentElement?.children[0]).toBe(question);
    expect(question?.parentElement?.children[1]).toBe(meta);
    expect(styles).toContain('@container interviewer-next-question (min-width: 640px)');
    expect(styles).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
    expect(styles).toContain('[data-next-question-explanatory-card]');
    expect(styles).not.toContain('minmax(0, 1.25fr) minmax(0, 0.75fr)');
  });

  it('参考答案弱卡与上方说明卡共用跨主题的低对比材质', () => {
    const container = renderCard();
    const question = container.querySelector('[data-interviewer-next-question]');
    const explanatoryCards = question?.querySelectorAll(
      '[data-next-question-explanatory-card]'
    );
    const referenceCards = question?.querySelectorAll(
      '[data-next-question-reference-card]'
    );
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardReviewLayout.css'
      ),
      'utf8'
    );

    expect(explanatoryCards).toHaveLength(2);
    expect(referenceCards).toHaveLength(3);
    expect(styles).toContain(
      '[data-interviewer-next-question] [data-next-question-explanatory-card],'
    );
    expect(styles).toContain(
      '[data-interviewer-next-question] [data-next-question-reference-card]'
    );
    expect(styles).toMatch(
      /\[data-interviewer-next-question\] \[data-next-question-explanatory-card\],\s*\[data-interviewer-next-question\] \[data-next-question-reference-card\]\s*\{/
    );
    expect(styles).toMatch(
      /background: color-mix\(\s*in srgb,\s*var\(--candidate-reading-surface, var\(--ui-surface-raised\)\) 78%,\s*var\(--ui-surface-base\)\s*\);/
    );
    expect(styles).toMatch(
      /border: 1px solid\s*color-mix\(\s*in srgb,\s*var\(--candidate-reading-border, var\(--ui-border\)\) 75%,\s*transparent\s*\);/
    );
    for (const card of referenceCards ?? []) {
      expect(card.className).not.toContain('bg-[var(--ui-surface-base)]');
      expect(card.className).not.toContain('border-[var(--ui-border)]');
    }
  });

  it('将建议追问纳入同级诊断，并收紧维度证据横向布局', () => {
    const container = renderCard();
    const workspace = container.querySelector(
      '[data-interviewer-dimension-workspace]'
    );
    const diagnostics = workspace?.querySelector(
      '[data-interviewer-dimension-diagnostics]'
    );
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardReviewLayout.css'
      ),
      'utf8'
    );

    expect(
      workspace?.querySelector('[data-interviewer-primary-evidence]')
    ).toBeTruthy();
    expect(
      diagnostics?.querySelectorAll('[data-interviewer-diagnostic]')
    ).toHaveLength(4);
    expect(
      diagnostics?.querySelector('[data-interviewer-follow-up]')
    ).toBeTruthy();
    expect(workspace?.querySelector('aside')).toBeNull();
    expect(styles).toContain('data-interviewer-dimension-diagnostics');
    expect(styles).toContain('data-interviewer-follow-up');
  });

  it('将证据与决策组成一组、分布图置于另一列，统一卡片材质', () => {
    const container = renderCard();
    const grid = container.querySelector('[data-interviewer-assessment-signals]');
    const children = Array.from(grid?.children ?? []);
    const evidence = grid?.querySelector('[data-interviewer-competency-evidence]');
    const legend = grid?.querySelector('[data-interviewer-signal-mix-legend]');

    expect(children).toHaveLength(2);
    expect(grid?.querySelector('[data-interviewer-assessment-copy]')).toBeTruthy();
    expect(grid?.querySelector('[data-interviewer-signal-distribution]')).toBeTruthy();
    expect(
      grid
        ?.querySelector('[data-interviewer-assessment-copy]')
        ?.querySelector('[data-interviewer-competency-evidence]')
    ).toBeTruthy();
    expect(
      grid
        ?.querySelector('[data-interviewer-assessment-copy]')
        ?.querySelector('[data-interviewer-decision]')
    ).toBeTruthy();
    expect(evidence?.className).toContain('border-[var(--ui-border)]');
    expect(evidence?.className).toContain('bg-[var(--ui-surface-raised)]');
    expect(legend?.children).toHaveLength(4);
    expect(legend?.className).toContain('text-[length:var(--ui-font-size-11px)]');
  });

  it('将洞察完整度放在标题旁，并保留维度切换与对应诊断', () => {
    const container = renderCard();
    const header = container.querySelector('[data-review-section-header]');

    expect(
      header?.querySelector('[data-result-completeness="86"]')
    ).toBeTruthy();
    expect(
      container.querySelectorAll('[data-result-completeness]')
    ).toHaveLength(1);
    act(() =>
      container
        .querySelector<HTMLButtonElement>('[data-radar-axis-select="clarity"]')
        ?.click()
    );
    expect(
      container.querySelector('[data-interviewer-dimension-workspace]')
        ?.textContent
    ).toContain('表达可跟随但重点不够集中');
    expect(container.textContent).toContain('如果只能用三句话说明冲突');
  });

  it('用圆角 SVG 环表现完整度，宽卡并排展示评分图、窄卡自动堆叠', () => {
    const container = renderCard();
    const indicator = container.querySelector(
      '[data-result-completeness-indicator]'
    );
    const ring = indicator?.querySelector<SVGSVGElement>(
      'svg[data-completeness-ring]'
    );
    const styles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardScoreOverview.css'
      ),
      'utf8'
    );

    expect(ring?.querySelectorAll('circle')).toHaveLength(2);
    expect(
      ring?.querySelector('[data-completeness-value]')?.getAttribute('stroke-linecap')
    ).toBe('round');
    expect(styles).toContain('container-name: candidate-card-ready interviewer-score-overview');
    const sharedStyles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/candidateCardReviewReadingLayout.css'
      ),
      'utf8'
    );
    expect(sharedStyles).toContain(
      ':is([data-candidate-card-ready-review], [data-interviewer-card-ready-review])'
    );
    expect(sharedStyles).toContain('@container candidate-card-ready (max-width: 960px)');
    expect(
      container.querySelector(
        '[data-interviewer-card-ready-review]'
      )
    ).toBeTruthy();

    const signalStyles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerAssessmentSignals.css'
      ),
      'utf8'
    );
    expect(signalStyles).toContain('@container (min-width: 760px)');
    expect(signalStyles).toContain('grid-template-areas: "assessment-copy signal-distribution"');
    expect(signalStyles).toContain('data-interviewer-competency-evidence');
    expect(signalStyles).toContain('data-interviewer-assessment-copy');
    expect(signalStyles).toContain('data-interviewer-signal-distribution');
    expect(signalStyles).toContain('data-interviewer-signal-mix-layout');

    const radarLayout = container.querySelector(
      '.candidate-card-review-radar-layout[data-review-mode="interviewer"]'
    );
    const reviewLayoutStyles = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/interviewerCardReviewLayout.css'
      ),
      'utf8'
    );
    expect(radarLayout?.querySelector('.candidate-card-review-radar__explanations')).toBeTruthy();
    expect(reviewLayoutStyles).toContain('data-review-mode="interviewer"');
    expect(reviewLayoutStyles).toContain('margin-block-start: auto');

    const storySource = readFileSync(
      resolve(
        process.cwd(),
        'src/renderer/features/interview/ui/reviewInsights/__storybooks__/InterviewerCardReviewInsight.stories.tsx'
      ),
      'utf8'
    );
    expect(storySource).toContain('REVIEW_ACTION_BUTTON_CLASS');
    expect(storySource).toContain('REVIEW_ACTION_SECONDARY_BUTTON_CLASS');
    expect(storySource).not.toMatch(/sky-300|zinc-/);
  });

  it('默认收起下一题参考答案，但保留题干、诊断内容和动作入口', () => {
    const container = renderCard();
    const reference = container.querySelector<HTMLDetailsElement>(
      '[data-next-question-reference]'
    );

    expect(reference).toBeTruthy();
    expect(reference?.open).toBe(false);
    expect(container.textContent).toContain('请举例说明你如何处理一次高压的跨团队冲突？');
    expect(container.textContent).toContain(
      '当前回答只有原则，需要验证复杂场景下的真实行动、结果与反思。'
    );
    expect(container.textContent).toContain('优质回答应展示完整情境、个人行动、可验证结果与反思。');
    expect(container.textContent).toContain('能否说明结果与反思');
  });
});
