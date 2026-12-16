// 面试者整轮复盘 Ready Story 的可验收入口测试。
// @vitest-environment jsdom
import 'renderer/__test__/useChineseTestLanguage';
import { createElement, type ComponentType } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import * as sessionStories from '../__storybooks__/CandidateSessionReviewInsight.stories';

const roots: ReturnType<typeof createRoot>[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  document.body.innerHTML = '';
});

describe('candidate session review story', () => {
  it('导出可实际渲染的整轮复盘 Ready 瀑布流', () => {
    expect(sessionStories).toHaveProperty('Ready');
    expect(sessionStories).toHaveProperty('default.component');

    const meta = sessionStories.default as {
      /** Story 实际渲染组件。 */ component: ComponentType<object>;
      /** Story 默认控件参数。 */ args: object;
      /** Storybook 左侧导航路径。 */ title: string;
    };
    const ready = sessionStories.Ready as { /** Ready 状态参数。 */ args: object };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(createElement(meta.component, { ...meta.args, ...ready.args })));

    expect(meta.title).toBe('Renderer/Interview/SessionReviewReady/Candidate');
    expect(container.querySelectorAll('[data-session-report-chart]')).toHaveLength(5);
    expect(container.textContent).toContain('整轮复盘');
    expect(container.querySelector('[data-session-study-plan]')).toBeTruthy();
  });
});
