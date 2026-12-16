// @vitest-environment jsdom
// 中文：验证实验阅读分区保留长文本、标题和维度选择契约。
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SingleCardReviewReadingFlowDetails } from '../SingleCardReviewReadingFlowDetails';
import { SingleCardReviewReadingFlowSummary } from '../SingleCardReviewReadingFlowSummary';

const dimensions = [
  { id: 'relevance', label: '切题度', score: 80 },
  { id: 'reliability', label: '可靠性', score: 75 },
  { id: 'coverage', label: '完整度', score: 65 },
  { id: 'substantiation', label: '说服力', score: 55 },
  { id: 'clarity', label: '清晰度', score: 75 },
];
const longText = '这是可核对的长内容，必须保留原句而不是截断。'.repeat(20);

describe('SingleCardReviewReadingFlow reading panels', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    document.body.removeChild(container);
  });

  it('三张摘要卡有同级标题，长结论和能力标签保留在对应卡内', () => {
    act(() => root.render(
      <SingleCardReviewReadingFlowSummary
        expectedCapabilities={['目标对齐', '利益协调']}
        intent="理解复杂项目中的跨团队协作。"
        reviewFocus="个人行动与结果证据"
        summary={longText}
      />
    ));
    const cards = container.querySelectorAll('[data-reading-summary-card]');
    expect(cards).toHaveLength(3);
    for (const card of cards) expect(card.querySelector(':scope > h3')).toBeTruthy();
    expect(container.querySelector('[data-review-narrative-summary]')?.textContent).toBe(longText);
    expect(container.querySelector('[data-reading-summary-card="intent"]')?.textContent).toContain('目标对齐');
    expect(container.querySelector('[data-reading-summary-card="focus"]')?.textContent).not.toContain('目标对齐');
  });

  it('诊断与两种改写分卡呈现，选择器归属诊断标题且长文本完整保留', () => {
    const rewrite = `${longText}\n\n第二段仍使用原文。`;
    act(() => root.render(
      <SingleCardReviewReadingFlowDetails
        activeDimensionId="substantiation"
        detail={{ strength: longText, gap: '缺少指标', improvementAction: '补充指标', rewriteExample: '维度短改写原文' }}
        dimensions={dimensions}
        evidence={longText}
        fullRewrite={rewrite}
        label="说服力"
        onDimensionSelect={vi.fn()}
      />
    ));
    const toolbar = container.querySelector('[data-reading-details-toolbar]');
    expect(toolbar?.querySelector('h3')?.textContent).toBe('维度诊断');
    expect(toolbar?.querySelector('[data-reading-dimension-selector]')?.tagName).toBe('FIELDSET');

    const diagnosisGrid = container.querySelector('[data-reading-diagnostic-grid]');
    expect(diagnosisGrid?.querySelectorAll('[data-candidate-diagnosis-entry]')).toHaveLength(4);
    expect(diagnosisGrid?.textContent).toContain(longText);

    const rewriteGrid = container.querySelector('[data-reading-rewrite-grid]');
    expect(rewriteGrid?.querySelectorAll('[data-reading-material-card]')).toHaveLength(2);
    expect(rewriteGrid?.querySelector('[data-dimension-rewrite]')?.textContent).toContain('维度短改写');
    expect(rewriteGrid?.querySelector('[data-full-rewrite] h4')?.textContent).toBe('完整改写');
    expect(container.querySelector('[data-full-rewrite] p')?.textContent).toBe(rewrite);
    expect(container.querySelectorAll('[data-dimension-rewrite]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-full-rewrite]')).toHaveLength(1);
  });

  it('整体维度选择保留五项分数、明确选中项与原回调', () => {
    const onSelect = vi.fn();
    act(() => root.render(
      <SingleCardReviewReadingFlowDetails
        activeDimensionId="coverage"
        detail={{}}
        dimensions={dimensions}
        fullRewrite="完整原文"
        label="完整度"
        onDimensionSelect={onSelect}
      />
    ));
    const selector = container.querySelector('[data-reading-dimension-selector]');
    expect(selector?.tagName).toBe('FIELDSET');
    const buttons = selector?.querySelectorAll('button') ?? [];
    expect(buttons).toHaveLength(5);
    for (const [index, button] of [...buttons].entries()) {
      expect(button.querySelector('strong')?.textContent).toBe(String(dimensions[index].score));
      act(() => button.click());
      expect(onSelect).toHaveBeenLastCalledWith(dimensions[index].id);
    }
    expect(selector?.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(selector?.querySelector('[aria-pressed="true"]')?.textContent).toContain('完整度');
  });

  it('当前维度没有分数时不生成评分色或虚构零分', () => {
    act(() => root.render(
      <SingleCardReviewReadingFlowDetails
        activeDimensionId="coverage"
        detail={{}}
        dimensions={dimensions.map(item => item.id === 'coverage' ? { ...item, score: undefined } : item)}
        fullRewrite="完整原文"
        label="完整度"
        onDimensionSelect={vi.fn()}
      />
    ));
    const score = container.querySelector<HTMLElement>('[data-reading-dimension-select="coverage"] strong');
    expect(score?.textContent).toBe('');
    expect(score?.style.color).toBe('');
  });
});
