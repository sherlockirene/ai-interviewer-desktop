// 面试官下一题高优先级展示组件测试。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InterviewerNextQuestionCard } from '../InterviewerNextQuestionCard';

const roots: ReturnType<typeof createRoot>[] = [];

/** 挂载下一题展示组件并返回容器。 */
const renderCard = (element: React.ReactNode) => {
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

describe('InterviewerNextQuestionCard', () => {
  it('ready 状态展示草稿与换题、确认动作', () => {
    const onConfirm = vi.fn();
    const container = renderCard(
      <InterviewerNextQuestionCard
        actions={
          <>
            <button type="button">换题</button>
            <button onClick={onConfirm} type="button">确认</button>
          </>
        }
        draft={{
          evaluationFocus: ['能否识别核心风险', '能否说明处置结果'],
          difficulty: 'intermediate',
          questionText: '请描述一次实际的风险控制经历。',
          rationale: '需要验证候选人在真实场景中的风险判断。',
          referenceAnswer: {
            explanation: '需要说明真实行动与可验证结果。',
            keyPoints: ['风险识别', '处置行动', '结果复盘'],
            summary: '识别风险、执行处置并根据结果复盘。',
          },
        }}
        quality={{ issues: [], level: 'complete' }}
        status="ready"
        title="下一题草稿"
      />
    );

    act(() => container.querySelectorAll('button')[1]?.click());
    expect(onConfirm).toHaveBeenCalledOnce();
    expect(container.textContent).toContain('风险控制经历');
    expect(
      container.querySelector('[data-next-question-explanatory-card="rationale"]')
    ).toBeTruthy();
    expect(
      container.querySelector('[data-next-question-explanatory-card="evaluation-focus"]')
    ).toBeTruthy();
    expect(container.querySelector('[data-next-question-difficulty="intermediate"]'))
      .toBeTruthy();
    expect(container.querySelector('[data-next-question-reference]')).toBeTruthy();
    expect(container.querySelector('[data-next-question-quality="complete"]'))
      .toBeTruthy();
    expect(container.textContent).toContain('Answer summary');
    expect(container.textContent).toContain('Key points');
    expect(container.textContent).toContain('Scoring guidance');
    const referenceAnswer = container.querySelector<HTMLDetailsElement>(
      'details[data-next-question-reference]'
    );
    expect(referenceAnswer).toBeTruthy();
    expect(referenceAnswer?.open).toBe(false);
    expect(
      container.querySelectorAll('[data-next-question-key-point]')
    ).toHaveLength(3);
  });

  it('题干跨整行置顶，标签紧随题干，解释信息放在下方小卡片', () => {
    const container = renderCard(
      <InterviewerNextQuestionCard
        actions={
          <>
            <button type="button">追问</button>
            <button type="button">确认下一题</button>
          </>
        }
        draft={{
          evaluationFocus: ['能否识别核心风险', '能否说明处置结果'],
          difficulty: 'intermediate',
          questionText: '请描述一次实际的风险控制经历。',
          rationale: '需要验证候选人在真实场景中的风险判断。',
          referenceAnswer: {
            explanation: '需要说明真实行动与可验证结果。',
            keyPoints: ['风险识别', '处置行动', '结果复盘'],
            summary: '识别风险、执行处置并根据结果复盘。',
          },
        }}
        quality={{ issues: [], level: 'complete' }}
        status="ready"
        title="下一题草稿"
      />
    );
    const header = container.querySelector(
      '[data-interviewer-next-question-workbench] > header'
    );
    const actions = container.querySelector('[data-next-question-actions]');
    const question = container.querySelector('[data-next-question-main]');
    const tags = container.querySelector('[data-next-question-tags]');
    const explanatoryCards = container.querySelector('[data-next-question-meta]');
    const questionText = question?.querySelector(
      'h5[data-next-question-primary]'
    );

    expect(actions?.parentElement).toBe(header);
    expect(tags?.parentElement).toBe(question);
    expect(questionText).toBeTruthy();
    expect(questionText?.className).toContain('text-2xl');
    expect(questionText?.className).toContain('sm:text-3xl');
    expect(question?.textContent).not.toMatch(/^问题/);
    expect(
      Boolean(
        questionText &&
          tags &&
          questionText.compareDocumentPosition(tags) &
            Node.DOCUMENT_POSITION_FOLLOWING
      )
    ).toBe(true);
    expect(question?.parentElement?.children[0]).toBe(question);
    expect(question?.parentElement?.children[1]).toBe(explanatoryCards);
    expect(tags?.querySelector('[data-next-question-state="ready"]')).toBeTruthy();
    expect(tags?.querySelector('[data-next-question-quality="complete"]')).toBeTruthy();
    expect(tags?.querySelector('[data-next-question-difficulty="intermediate"]'))
      .toBeTruthy();
    expect(
      explanatoryCards?.querySelectorAll('[data-next-question-explanatory-card]')
    ).toHaveLength(2);
    expect(
      explanatoryCards?.querySelector('[data-next-question-explanatory-card="rationale"]')
        ?.textContent
    ).toContain('Why ask now');
    expect(
      explanatoryCards?.querySelector(
        '[data-next-question-explanatory-card="evaluation-focus"]'
      )?.textContent
    ).toContain('What to assess');
  });

  it('参考答案展开后以无分割线标题和三张并列卡片呈现', () => {
    const container = renderCard(
      <InterviewerNextQuestionCard
        draft={{
          evaluationFocus: ['能否识别核心风险'],
          difficulty: 'intermediate',
          questionText: '请描述一次实际的风险控制经历。',
          rationale: '需要验证候选人在真实场景中的风险判断。',
          referenceAnswer: {
            explanation: '需要说明真实行动与可验证结果。',
            keyPoints: ['风险识别', '处置行动', '结果复盘'],
            summary: '识别风险、执行处置并根据结果复盘。',
          },
        }}
        status="ready"
        title="下一题草稿"
      />
    );
    const referenceAnswer = container.querySelector<HTMLDetailsElement>(
      'details[data-next-question-reference]'
    );
    const summary = referenceAnswer?.querySelector('summary');
    const cards = referenceAnswer?.querySelectorAll(
      '[data-next-question-reference-card]'
    );
    const cardGrid = referenceAnswer?.querySelector(
      '[data-next-question-reference-cards]'
    );

    expect(summary?.className).not.toContain('border-t');
    expect(cards).toHaveLength(3);
    expect(cardGrid?.className).toContain('md:grid-cols-3');
    expect(cards?.[0].getAttribute('data-next-question-reference-card')).toBe(
      'summary'
    );
    expect(cards?.[1].getAttribute('data-next-question-reference-card')).toBe(
      'key-points'
    );
    expect(cards?.[2].getAttribute('data-next-question-reference-card')).toBe(
      'explanation'
    );
  });

  it('内容较简略时解释具体原因并建议换题但仍允许确认', () => {
    const container = renderCard(
      <InterviewerNextQuestionCard
        actions={<button type="button">确认下一题</button>}
        draft={{
          evaluationFocus: ['线程安全'],
          difficulty: 'intermediate',
          questionText: '如何处理并发缓存？',
          rationale: '继续验证并发能力。',
          referenceAnswer: {
            explanation: '选择合适的锁。',
            keyPoints: ['线程安全性', '性能损耗'],
            summary: '需要兼顾线程安全性和性能损耗。',
          },
        }}
        quality={{
          issues: [
            'summary_too_brief',
            'too_few_key_points',
            'explanation_too_brief',
          ],
          level: 'brief'
        }}
        status="ready"
        title="下一题草稿"
      />
    );

    expect(container.querySelector('[data-next-question-quality="brief"]')).toBeTruthy();
    expect(container.textContent).toContain('Only 2 reference-answer points');
    expect(container.textContent).toContain('Explanation is too brief');
    expect(container.textContent).toContain(
      'Confirm as is, or follow up / change the question.'
    );
    expect(container.textContent).toContain('确认下一题');
    expect(
      container.querySelector('[data-next-question-quality-warning]')?.tagName
    ).toBe('OUTPUT');
  });

  it('confirmed 状态保留所见即所得内容并显示已生成', () => {
    const container = renderCard(
      <InterviewerNextQuestionCard
        draft={{
          evaluationFocus: ['风险边界'],
          difficulty: 'advanced',
          questionText: '什么情况下终止试点？',
          rationale: '验证风险边界。',
          referenceAnswer: {
            explanation:
              '应说明触发终止的指标、执行回滚的责任人和验证恢复完成的方法。',
            keyPoints: ['指标阈值', '损失上限', '回滚步骤'],
            summary: '预先定义退出阈值，并准备限制损失的回滚方案。',
          },
        }}
        quality={{ issues: [], level: 'complete' }}
        status="confirmed"
        title="下一题草稿"
      />
    );

    expect(container.querySelector('[data-next-question-state="confirmed"]'))
      .toBeTruthy();
    expect(container.textContent).toContain('什么情况下终止试点');
  });

  it('generating 与 error 状态保留取消或重试动作', () => {
    const generating = renderCard(
      <InterviewerNextQuestionCard
        actions={<button type="button">取消换题</button>}
        status="generating"
        title="下一题草稿"
      />
    );
    const error = renderCard(
      <InterviewerNextQuestionCard
        actions={<button type="button">重试</button>}
        errorMessage="下一题生成失败。"
        status="error"
        title="下一题草稿"
      />
    );

    expect(generating.textContent).toContain('取消换题');
    expect(error.textContent).toContain('下一题生成失败。');
    expect(error.textContent).toContain('重试');
  });
});
