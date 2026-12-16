// 中文：验证标题实验覆盖四类报告、完整度环安全留白与三种吸顶布局。
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ReviewInsightHeaderOptions } from '../ReviewInsightHeaderOptions.stories';

const roots: Root[] = [];
const styles = readFileSync(
  resolve(process.cwd(), 'src/renderer/experimentalStories/reviewInsightHeaderOptions.css'),
  'utf8'
);

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

describe('复盘与评分标题实验', () => {
  it.each(['balanced', 'separated', 'compact'] as const)(
    '%s 方案保留四类标题的完整度与全部既有操作',
    layout => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(<ReviewInsightHeaderOptions layout={layout} />));

    expect(container.querySelectorAll('[data-review-header-preview]')).toHaveLength(4);
    expect(container.textContent).toContain('单题复盘');
    expect(container.textContent).toContain('整轮复盘报告');
    expect(container.textContent).toContain('单题评分');
    expect(container.textContent).toContain('整轮评分报告');
    expect(container.querySelectorAll('[data-review-header-ring]')).toHaveLength(4);
    expect(container.querySelectorAll('.rhl-metric--completeness')).toHaveLength(4);
    expect(
      Array.from(
        container.querySelectorAll('.rhl-metric-label'),
        label => label.textContent?.trim()
      )
    ).toEqual(Array(4).fill('洞察完整度'));
    expect(container.querySelectorAll('.rhl-metric--count')).toHaveLength(
      layout === 'separated' ? 0 : 2
    );
    expect(
      container.querySelector(
        '[data-review-header-preview="candidate-session"] [data-review-header-context]'
      )?.textContent
    ).toContain('本轮共 9 题 · 已复盘 8 题');
    expect(
      container.querySelector(
        '[data-review-header-preview="interviewer-session"] [data-review-header-context]'
      )?.textContent
    ).toContain('本轮共 9 题 · 8 题纳入评分');
    expect(container.querySelectorAll('[data-review-header-action]')).toHaveLength(4);
    expect(
      Array.from(
        container.querySelectorAll('[data-review-header-action]'),
        action => action.textContent?.trim()
      )
    ).toEqual(['重新生成复盘', '重新生成整轮', '重新评分', '重新生成整轮评分']);
    expect(container.querySelectorAll('[data-review-header-sticky]')).toHaveLength(4);
    }
  );

  it('圆环为中心数字预留可见内边距，吸顶容器有独立滚动区域', () => {
    expect(styles).toMatch(/\.rhl-ring\s*\{[^}]*width:\s*52px/s);
    expect(styles).toMatch(/\.rhl-ring\s*\{[^}]*height:\s*52px/s);
    expect(styles).toMatch(/\.rhl-ring\s*\{[^}]*flex:\s*0 0 52px/s);
    expect(styles).toMatch(/\.rhl-ring \[data-completeness-ring\] circle\s*\{[^}]*stroke-width:\s*2\.25/s);
    expect(styles).toMatch(/\.rhl-ring \.candidate-card-ready-completeness__value\s*\{[^}]*font-size:\s*var\(--ui-font-size-11px\)/s);
    expect(styles).toMatch(/\.rhl-preview\s*\{[^}]*overflow:\s*auto/s);
    expect(styles).toMatch(/\.rhl-header\s*\{[^}]*position:\s*sticky/s);
    expect(styles).toMatch(/\[data-review-header-options="separated"\] \.rhl-header-metrics\s*\{[^}]*border-left:\s*1px solid/s);
  });

  it('B 方案主操作按钮使用跟随主题变化的语义色', () => {
    expect(styles).toMatch(
      /\[data-review-header-options="separated"\] \.rhl-header-tools > button\s*\{[^}]*background:\s*var\(--ui-action\)/s
    );
    expect(styles).toMatch(
      /\[data-review-header-options="separated"\] \.rhl-header-tools > button\s*\{[^}]*color:\s*var\(--ui-action-foreground\)/s
    );
    expect(styles).toMatch(
      /\[data-review-header-options="separated"\] \.rhl-header-tools > button:hover\s*\{[^}]*background:\s*var\(--ui-action-hover\)/s
    );
  });

  it('紧凑方案仅吸顶标题，题目上下文在滚动正文开头', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(<ReviewInsightHeaderOptions layout="compact" />));

    expect(container.querySelectorAll('.rhl-context--external')).toHaveLength(4);
    expect(container.querySelectorAll('[data-review-header-sticky] .rhl-context')).toHaveLength(0);
    expect(container.querySelector('[data-review-header-options="compact"]')).toBeTruthy();
  });
});
