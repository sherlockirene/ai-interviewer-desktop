// Replay floating controls component behavior tests.
// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReplayFloatingControls } from '../ReplayFloatingControls';

const mountedRoots: Array<ReturnType<typeof createRoot>> = [];

const renderControls = (props?: {
  onExpandReplayList?: () => void;
  onCreateSession?: () => void;
}) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  const onExpandReplayList = props?.onExpandReplayList ?? vi.fn();
  const onCreateSession = props?.onCreateSession ?? vi.fn();

  act(() => {
    root.render(
      <ReplayFloatingControls
        expandLabel="展开复盘列表"
        createLabel="创建面试会话"
        onExpandReplayList={onExpandReplayList}
        onCreateSession={onCreateSession}
      />
    );
  });

  return {
    container,
    onExpandReplayList,
    onCreateSession,
  };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('ReplayFloatingControls', () => {
  it('renders collapsed replay controls with accessible labels', () => {
    const { container } = renderControls();

    expect(
      container.querySelector('[data-testid="replay-floating-controls"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="展开复盘列表"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="创建面试会话"]')
    ).not.toBeNull();
  });

  it('dispatches expand and create callbacks from separate buttons', () => {
    const { container, onExpandReplayList, onCreateSession } = renderControls();

    const expandButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="展开复盘列表"]'
    );
    const createButton = container.querySelector<HTMLButtonElement>(
      '[aria-label="创建面试会话"]'
    );

    act(() => {
      expandButton?.click();
      createButton?.click();
    });

    expect(onExpandReplayList).toHaveBeenCalledTimes(1);
    expect(onCreateSession).toHaveBeenCalledTimes(1);
  });
});
