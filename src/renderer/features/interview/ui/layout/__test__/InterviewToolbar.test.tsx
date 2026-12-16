/** @vitest-environment jsdom */
// 中文：验证工具栏保留通知、置顶与透明度操作。
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InterviewToolbar } from '../InterviewToolbar';

describe('InterviewToolbar', () => {
  it('保留通知和置顶，展开透明度并分发更改', () => {
    const opacity = vi.fn();
    const pin = vi.fn();
    render(<InterviewToolbar opacityPercent={80} isAlwaysOnTop={false} onOpacityChange={opacity} onToggleAlwaysOnTop={pin} notification={<button type="button">通知中心</button>} />);
    expect(screen.getByText('通知中心')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Pin on top|置顶/ }));
    expect(pin).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: /Transparency|透明度/ }));
    fireEvent.change(screen.getByRole('slider'), { target: { value: '70' } });
    expect(opacity).toHaveBeenCalledWith(70);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('slider')).toBeNull();
  });
});
