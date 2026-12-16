// @vitest-environment jsdom
// 中文：实验矢量图也必须保留零分、缺失和非法数值的视觉区别。
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SingleCardReviewReadingFlowScoreRing } from '../SingleCardReviewReadingFlowScoreRing';
import { SingleCardReviewReadingFlowContribution } from '../SingleCardReviewReadingFlowContribution';

describe('SingleCardReviewReadingFlow experimental score states', () => {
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

  it('零分保持真实可选值，不当作缺失', () => {
    act(() => root.render(<SingleCardReviewReadingFlowScoreRing activeItemId="relevance" ariaLabel="分值" items={[{ id: 'relevance', label: '切题度', value: 0 }]} />));
    expect(container.querySelector('[data-reading-score-ring-value]')?.textContent).toBe('0');
    expect(container.querySelector<HTMLButtonElement>('button')?.disabled).toBe(false);
    expect(container.querySelector('[data-reading-score-ring]')?.getAttribute('stroke-dasharray')).toBe('0 100');
  });

  it.each([undefined, Number.NaN, Number.POSITIVE_INFINITY])('缺失或非法分值不可伪装为有效得分：%s', value => {
    act(() => root.render(<SingleCardReviewReadingFlowScoreRing activeItemId="relevance" ariaLabel="分值" items={[{ id: 'relevance', label: '切题度', value }]} />));
    expect(container.querySelector('[data-reading-score-ring-value]')?.textContent).toBe('缺失');
    expect(container.querySelector<HTMLButtonElement>('button')?.disabled).toBe(true);
    expect(container.querySelector('[data-reading-score-ring]')).toBeNull();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it('零贡献正常定位在轨道起点，缺失贡献不绘制点', () => {
    act(() => root.render(<SingleCardReviewReadingFlowContribution activeItemId="relevance" ariaLabel="贡献" items={[{ id: 'relevance', label: '切题度', value: 0, maxValue: 15 }, { id: 'clarity', label: '清晰度', maxValue: 15 }]} />));
    const zero = container.querySelector('[data-reading-contribution-select="relevance"]');
    const missing = container.querySelector('[data-reading-contribution-select="clarity"]');
    expect(zero?.querySelector<HTMLElement>('i')?.style.left).toBe('0%');
    expect(missing?.querySelector('i')).toBeNull();
    expect(missing?.textContent).toContain('缺失');
  });
});
