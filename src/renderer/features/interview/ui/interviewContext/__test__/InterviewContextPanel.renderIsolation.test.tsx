// @vitest-environment jsdom
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { collapsedRenderCount } = vi.hoisted(() => ({
  collapsedRenderCount: { value: 0 },
}));

vi.mock('../InterviewContextPanelCollapsed', () => ({
  InterviewContextPanelCollapsed: () => {
    collapsedRenderCount.value += 1;
    return <div data-testid="collapsed-context-panel" />;
  },
}));

import { InterviewContextPanel } from '../InterviewContextPanel';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

describe('InterviewContextPanel render isolation', () => {
  afterEach(() => {
    for (const root of mountedRoots.splice(0)) {
      act(() => {
        root.unmount();
      });
    }
    collapsedRenderCount.value = 0;
  });

  it('无关父级更新时跳过上下文子树重新渲染', () => {
    const container = document.createElement('div');
    const root = createRoot(container);
    mountedRoots.push(root);
    const onToggleCollapse = vi.fn();
    const props = {
      collapsed: true,
      sessionTitle: '演示会话',
      resumeStatus: 'idle' as const,
      jobStatus: 'idle' as const,
      onToggleCollapse,
    };

    const Parent = ({ tick }: { tick: number }) => (
      <div data-unrelated-render={tick}>
        <InterviewContextPanel {...props} />
      </div>
    );

    act(() => {
      root.render(<Parent tick={0} />);
    });
    act(() => {
      root.render(<Parent tick={1} />);
    });

    expect(collapsedRenderCount.value).toBe(1);
  });
});
