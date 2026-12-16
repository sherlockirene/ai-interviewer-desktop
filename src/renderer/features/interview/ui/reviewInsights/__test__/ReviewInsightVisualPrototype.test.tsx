// 中文：单卡复盘视觉原型的状态和单表面约束测试。
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ReviewInsightVisualPrototype } from '../__storybooks__/ReviewInsightVisualPrototype';

describe('review insight visual prototype', () => {
  it('ready 状态复用真实单卡复盘组件，只保留原有结果布局', () => {
    const html = renderToString(
      <ReviewInsightVisualPrototype state="ready" />
    );

    expect(html).toContain('data-review-visual-prototype');
    expect(html).toContain('data-review-visual-production-state="ready"');
    expect(html).toContain('data-review-insight-surface');
    expect(html).toContain('data-single-card-overview');
  });

  it('empty 状态提供可理解的生成入口，而不是空白结果区', () => {
    const html = renderToString(
      <ReviewInsightVisualPrototype state="empty" />
    );

    expect(html).toContain('data-review-visual-empty');
    expect(html).toMatch(/还没有可展示的复盘|No review to display yet/);
    expect(html).toContain('开始生成复盘');
    expect(html).not.toContain('data-review-visual-error');
  });

  it('generating 状态复用真实生产组件的过程骨架', () => {
    const html = renderToString(
      <ReviewInsightVisualPrototype state="generating" />
    );

    expect(html).toContain('data-review-visual-production-state="generating"');
    expect(html).toContain('data-review-insight-skeleton');
    expect(html).not.toContain('data-review-visual-empty');
    expect(html).not.toContain('data-review-visual-error');
  });

  it('partial 状态复用真实复盘组件并保留已有正文', () => {
    const html = renderToString(
      <ReviewInsightVisualPrototype state="partial" />
    );

    expect(html).toContain('data-review-visual-production-state="partial"');
    expect(html).toContain('回答方向正确');
    expect(html).toContain('data-candidate-dimension-workspace');
  });

  it('error 状态没有可用正文时提供清晰的重试入口', () => {
    const html = renderToString(
      <ReviewInsightVisualPrototype state="error" />
    );

    expect(html).toContain('data-review-visual-error');
    expect(html).toMatch(/这次没有生成可用复盘|No usable review was generated/);
    expect(html).toContain('重试复盘');
    expect(html).not.toContain('data-single-card-overview');
  });
});
