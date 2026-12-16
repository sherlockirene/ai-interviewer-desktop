// @vitest-environment jsdom
// 中文：核对分组阅读布局保留真实数据、可访问选择与完整改写。
import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ ariaLabel, option }: { ariaLabel: string; option?: { xAxis?: { axisLabel?: { fontSize?: number } } } }) => (
    <div aria-label={ariaLabel} data-reading-axis-font-size={option?.xAxis?.axisLabel?.fontSize} />
  ),
}));

import meta from '../SingleCardReviewReadingFlow.stories';

describe('SingleCardReviewReadingFlow grouped reading', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const Story = meta.component;
    if (!Story) throw new Error('Story component is required');
    act(() => root.render(<Story />));
  });

  afterEach(() => {
    act(() => root.unmount());
    document.body.removeChild(container);
  });

  it('摘要以三张同级卡分组结论、题目理解和焦点，期望能力归入题目理解', () => {
    const group = container.querySelector('[data-reading-summary-group]');
    expect(group).toBeTruthy();
    expect(group?.querySelectorAll(':scope > [data-reading-summary-card]')).toHaveLength(3);
    expect(group?.querySelector('[data-review-narrative-summary]')?.textContent).toContain('回答方向正确');
    expect(group?.querySelector('[data-reading-summary-card="focus"]')?.textContent).toContain('个人行动与结果证据');
    for (const capability of ['目标对齐', '利益协调', '执行推进', '复盘改进']) {
      expect(group?.querySelector('[data-reading-summary-card="intent"]')?.textContent).toContain(capability);
    }
  });

  it('诊断四项和两种改写各自使用同级卡片，短改写随维度变化', () => {
    const details = container.querySelector('[data-reading-review-details]');
    const selector = details?.querySelector('[data-reading-dimension-selector]');
    expect(selector?.tagName).toBe('FIELDSET');
    expect(selector?.querySelectorAll('[data-reading-dimension-select]')).toHaveLength(5);

    const diagnostics = details?.querySelector('[data-reading-diagnostic-grid]');
    expect(diagnostics?.querySelectorAll('[data-candidate-diagnosis-entry]')).toHaveLength(4);
    expect(diagnostics?.querySelector('[data-candidate-dimension-workspace]')).toBeTruthy();

    const rewrites = details?.querySelector('[data-reading-rewrite-grid]');
    expect(rewrites?.querySelectorAll('[data-reading-material-card]')).toHaveLength(2);
    expect(rewrites?.querySelector('[data-dimension-rewrite]')?.textContent).toContain('返工率下降约三成');
    expect(rewrites?.querySelector('[data-full-rewrite]')?.textContent).toContain('项目交付前');
    expect(container.querySelectorAll('[data-dimension-rewrite]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-full-rewrite]')).toHaveLength(1);
    expect(details?.querySelector('[data-candidate-dimension-workspace]')?.textContent).not.toContain('返工率下降约三成');

    const initialFullRewrite = rewrites?.querySelector('[data-full-rewrite]')?.textContent;
    act(() => details?.querySelector<HTMLButtonElement>('[data-reading-dimension-select="clarity"]')?.click());
    expect(rewrites?.querySelector('[data-full-rewrite]')?.textContent).toBe(initialFullRewrite);
    expect(details?.querySelector('[data-candidate-dimension-workspace] h4')?.textContent).toBe('清晰度');
  });

  it('五维得分环使用自适应矢量绘图，保留五个分值和选中图例', () => {
    const plot = container.querySelector('[data-reading-score-ring-plot]');
    expect(plot?.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 240 240');
    expect(plot?.querySelectorAll('[data-reading-score-ring]')).toHaveLength(5);
    expect(plot?.querySelector('[data-reading-score-ring="relevance"]')?.getAttribute('stroke-dasharray')).toBe('80 100');
    expect(plot?.querySelector('[data-reading-score-ring="substantiation"]')?.getAttribute('stroke-dasharray')).toBe('55 100');
    expect(container.querySelector('[data-reading-score-ring-value]')?.textContent).toBe('55');
    expect(container.querySelectorAll('[data-score-ring-select]')).toHaveLength(5);
  });

  it('点击贡献图仍同步三环、得分图例和诊断，不另建评分状态', () => {
    const selection = container.querySelector<HTMLButtonElement>('[data-reading-contribution-select="relevance"]');
    expect(selection).toBeTruthy();
    act(() => selection?.click());
    expect(container.querySelector('[data-radar-active-score]')?.textContent).toBe('80');
    expect(container.querySelector('[data-reading-score-ring-value]')?.textContent).toBe('80');
    expect(container.querySelector('[data-candidate-dimension-workspace] h4')?.textContent).toBe('切题度');
    expect(container.querySelector('[data-score-ring-select="relevance"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('改进杠杆的坐标文字使用可读基准字号，而不是9px', () => {
    expect(container.querySelector('[data-reading-axis-font-size]')?.getAttribute('data-reading-axis-font-size')).toBe('14');
  });
});
