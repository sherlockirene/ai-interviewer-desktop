// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { WindowsApplicationFrame } from '../WindowsApplicationFrame';

const setWindowMaximized = (maximized: boolean) => {
  Object.defineProperty(window, 'App', {
    configurable: true,
    value: {
      window: {
        onMaximizedChange: vi.fn(() => () => undefined),
        isMaximized: vi.fn().mockResolvedValue(maximized),
        close: vi.fn(),
        minimize: vi.fn(),
        toggleMaximize: vi.fn().mockResolvedValue(maximized),
      },
    },
  });
};

describe('WindowsApplicationFrame', () => {
  afterEach(() => {
    Reflect.deleteProperty(window, 'App');
  });

  it('在普通窗口为应用外框提供细边框和圆角', () => {
    setWindowMaximized(false);

    const { container } = render(
      <WindowsApplicationFrame>Application content</WindowsApplicationFrame>
    );
    const frame = container.querySelector('[data-windows-app-frame]');

    expect(frame?.className).toContain('rounded-[12px]');
    expect(frame?.className).toContain('border-[var(--ui-border)]/70');
  });

  it('窗口最大化后移除圆角和外框边线', async () => {
    setWindowMaximized(true);

    const { container } = render(
      <WindowsApplicationFrame>Application content</WindowsApplicationFrame>
    );
    const frame = container.querySelector('[data-windows-app-frame]');

    await waitFor(() => {
      expect(frame?.className).toContain('rounded-none');
      expect(frame?.className).toContain('border-0');
    });
  });
});
