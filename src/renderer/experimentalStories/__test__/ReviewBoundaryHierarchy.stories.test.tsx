// @vitest-environment jsdom
// 中文：验证边界对比 Story 必须使用生产复盘区组合组件和外层卡片。
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
const reviewBoundaryStyles = readFileSync(
  'src/renderer/experimentalStories/reviewBoundaryHierarchy.css',
  'utf8'
);
vi.mock('renderer/shared/ui/primitives/charts/ChartFrame', () => ({
  ChartFrame: ({ ariaLabel }: { ariaLabel: string }) => (
    <div aria-label={ariaLabel} data-testid="review-chart" />
  ),
}));
import meta from '../ReviewBoundaryHierarchy.stories';

describe('ReviewBoundaryHierarchy story', () => {
  it('用报告式标题层级和完整图表面板取代重复竖线与悬空绘图区', () => {
    expect(reviewBoundaryStyles).not.toMatch(
      /\[data-review-section-header\] > div:first-child\s*\{\s*border-left-width:\s*2px/
    );
    expect(reviewBoundaryStyles).not.toMatch(
      /\[data-review-provenance\]\s*\{[^}]*border-left:\s*2px/s
    );
    expect(reviewBoundaryStyles).toMatch(
      /\[data-single-card-chart\]\s*\{[^}]*border:\s*1px solid/s
    );
    expect(reviewBoundaryStyles).toMatch(
      /\[data-session-report-chart\]\s*\{[^}]*border:\s*1px solid/s
    );
    expect(reviewBoundaryStyles).toMatch(
      /\[data-session-review-card\]\s*\[data-review-insight-surface\]\s*>\s*p\s*\{[^}]*ui-review-area-session-surface/s
    );
  });

  it('以同一份生产组件展示单题与整轮报告，并保留两类真实图表', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const StoryComponent = meta.component;

    if (!StoryComponent) {
      throw new Error('ReviewBoundaryHierarchy story component is required');
    }

    act(() => {
      root.render(<StoryComponent />);
    });

    expect(container.querySelector('[data-review-report-story]')).toBeTruthy();
    expect(
      container.querySelectorAll('[data-review-boundary-option]')
    ).toHaveLength(0);
    expect(
      container.querySelectorAll('section[data-card-review-card]')
    ).toHaveLength(1);
    expect(container.querySelectorAll('[data-session-review-card]')).toHaveLength(1);
    expect(container.querySelectorAll('[data-review-section-header]')).toHaveLength(2);
    expect(container.querySelector('[data-single-card-overview]')).toBeTruthy();
    expect(
      container.querySelectorAll('[data-single-card-chart]').length
    ).toBeGreaterThan(0);
    expect(container.querySelector('[data-session-report-overview]')).toBeTruthy();
    expect(
      container.querySelectorAll('[data-session-report-chart]').length
    ).toBeGreaterThan(0);

    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  });
});
