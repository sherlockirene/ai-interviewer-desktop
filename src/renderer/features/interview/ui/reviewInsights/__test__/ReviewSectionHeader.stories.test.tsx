// 章节标题 Story 回归测试：四类报告均展示完整度、主题动作并可在独立区域吸顶。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { ReviewSectionHeaderMatrix } from '../__storybooks__/ReviewSectionHeader.stories';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.replaceChildren();
});

describe('ReviewSectionHeader Story', () => {
  it('四类标题均保留完整度、操作、上下文与吸顶滚动区域', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);

    act(() => root.render(<ReviewSectionHeaderMatrix />));

    const headers = container.querySelectorAll('[data-review-section-header]');
    expect(headers).toHaveLength(4);
    expect(container.querySelectorAll('[data-result-completeness]')).toHaveLength(4);
    expect(
      container.querySelectorAll('[data-review-section-completeness-label]')
    ).toHaveLength(4);
    expect(
      Array.from(
        container.querySelectorAll('[data-review-section-completeness-label]'),
        label => label.textContent?.trim()
      )
    ).toEqual(Array(4).fill('洞察完整度'));
    expect(
      Array.from(headers, header => header.querySelector('h3')?.textContent)
    ).toEqual(['单题复盘', '整轮复盘报告', '单题评分', '整轮评分报告']);
    expect(
      Array.from(headers, header =>
        header.querySelector('[data-review-section-action]')?.textContent?.trim()
      )
    ).toEqual(['重新生成复盘', '重新生成整轮', '重新评分', '重新生成整轮评分']);
    expect(
      container.querySelectorAll('[data-review-header-scroll-area]')
    ).toHaveLength(4);
    for (const header of headers) {
      expect(header.className).toContain('sticky');
      expect(header.className).toContain('top-0');
      expect(header.className).toContain('z-20');
    }
    expect(
      container.querySelector('[data-review-header-scroll-area="candidate-session"]')
        ?.textContent
    ).toContain('本轮共 9 题 · 已聚合 8 题');
    expect(
      container.querySelector('[data-review-header-scroll-area="interviewer-session"]')
        ?.textContent
    ).toContain('本轮共 9 题 · 8 题纳入评分');
  });
});
