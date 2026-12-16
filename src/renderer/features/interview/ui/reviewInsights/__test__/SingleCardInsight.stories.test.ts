// 单卡复盘与评分 Storybook 状态矩阵契约测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { createElement, type ComponentType } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import * as candidateStories from '../__storybooks__/CandidateCardReviewInsight.stories';
import * as interviewerStories from '../__storybooks__/InterviewerCardReviewInsight.stories';

const SHARED_STATES = [
  'Ready',
  'Generating',
  'Stale',
  'ScoringIncomplete',
  'InsightIncomplete',
  'NoAnswer',
  'GenerationError',
  'Narrow',
  'LongContent',
  'BalancedRadar',
  'ReducedMotion',
];

const roots: ReturnType<typeof createRoot>[] = [];

/** 实际挂载 Story 组件，覆盖构造 fixture 到渲染的完整路径。 */
const renderStory = <Props extends object>(
  /** 接受候选人与面试官 Story 各自完整参数的组件。 */
  component: ComponentType<Props>,
  /** Story 默认参数与单个状态参数合并后的完整控件值。 */
  props: Props
) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  roots.push(root);
  act(() => root.render(createElement(component, props)));
  return container;
};

afterEach(() => {
  for (const root of roots.splice(0)) {
    act(() => root.unmount());
  }
  document.body.innerHTML = '';
});

describe('single card insight stories', () => {
  it('面试者单卡导出完整状态与视觉边界矩阵', () => {
    expect(Object.keys(candidateStories)).toEqual(
      expect.arrayContaining(SHARED_STATES)
    );
  });

  it('面试官单卡额外导出下一题补偿与错误状态', () => {
    expect(Object.keys(interviewerStories)).toEqual(
      expect.arrayContaining([
        ...SHARED_STATES,
        'NextQuestionGenerating',
        'NextQuestionError',
      ])
    );
  });

  it('评分不完整 Story 可以实际渲染缺失维度', () => {
    const candidate = renderStory(candidateStories.default.component, {
      ...candidateStories.default.args,
      ...candidateStories.ScoringIncomplete.args,
    });
    const interviewer = renderStory(interviewerStories.default.component, {
      ...interviewerStories.default.args,
      ...interviewerStories.ScoringIncomplete.args,
    });

    expect(candidate.textContent).toContain('清晰度（缺失）');
    expect(interviewer.textContent).toContain('清晰度暂缺');
  });

  it('面试者零维评分 Story 可以直接验收五轴暂缺态', () => {
    expect(candidateStories).toHaveProperty('ScoringUnavailable');
    const candidate = renderStory(candidateStories.default.component, {
      ...candidateStories.default.args,
      ...candidateStories.ScoringUnavailable.args,
    });

    expect(candidate.querySelector('[data-radar-empty]')?.textContent).toBe(
      '五维评分暂缺'
    );
    expect(candidate.textContent).toContain('切题度（缺失）');
    expect(candidate.textContent).toContain('清晰度（缺失）');
  });

  it('面试者仅有分数 Story 可以验收图表可用且洞察缺失', () => {
    expect(candidateStories).toHaveProperty('ScoringWithoutInsights');
    const candidate = renderStory(candidateStories.default.component, {
      ...candidateStories.default.args,
      ...candidateStories.ScoringWithoutInsights.args,
    });

    expect(candidate.querySelector('[data-total-score]')?.textContent).toContain(
      '69'
    );
    expect(candidate.querySelector('[data-radar-empty]')).toBeNull();
    expect(candidate.textContent).toContain('维度洞察暂不完整');
    expect(candidate.textContent).toContain('洞察完整度 12%');
  });
});
