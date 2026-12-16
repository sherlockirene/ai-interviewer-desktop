// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { WindowsTitleBar } from '../WindowsTitleBar';

describe('WindowsTitleBar', () => {
  it('renders branded window controls and forwards their actions', () => {
    const onMinimize = vi.fn();
    const onToggleMaximize = vi.fn();
    const onClose = vi.fn();

    const { container } = render(
      <WindowsTitleBar
        appName="AI Interviewer"
        isMaximized={false}
        onClose={onClose}
        onMinimize={onMinimize}
        onToggleMaximize={onToggleMaximize}
        text={{
          minimize: '最小化',
          maximize: '最大化',
          restore: '还原',
          close: '关闭',
        }}
      />
    );

    const titleBar = container.querySelector(
      '[data-testid="windows-titlebar-drag-region"]'
    );
    expect(titleBar).not.toBeNull();
    expect(titleBar?.className).not.toContain('border-b');
    expect(container.querySelector('[data-testid="windows-titlebar-logo"]')).not.toBeNull();
    expect(screen.getByText('AI Interviewer')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '最小化' }));
    fireEvent.click(screen.getByRole('button', { name: '最大化' }));
    fireEvent.click(screen.getByRole('button', { name: '关闭' }));

    expect(onMinimize).toHaveBeenCalledOnce();
    expect(onToggleMaximize).toHaveBeenCalledOnce();
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('reflects restore state and lets the drag region toggle maximization on double click', () => {
    const onToggleMaximize = vi.fn();

    const { container } = render(
      <WindowsTitleBar
        appName="AI Interviewer"
        isMaximized
        onClose={vi.fn()}
        onMinimize={vi.fn()}
        onToggleMaximize={onToggleMaximize}
        text={{
          minimize: '最小化',
          maximize: '最大化',
          restore: '还原',
          close: '关闭',
        }}
      />
    );

    expect(screen.getByRole('button', { name: '还原' })).toBeTruthy();
    fireEvent.doubleClick(
      container.querySelector('[data-testid="windows-titlebar-drag-region"]')!
    );
    expect(onToggleMaximize).toHaveBeenCalledOnce();
  });
});
