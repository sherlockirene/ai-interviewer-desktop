/** @vitest-environment jsdom */
// 中文：确保 Windows 使用已有标题栏插槽，macOS 保留安全区域。
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { WindowToolbarSlot } from 'renderer/app/WindowToolbarSlot';
import { InterviewToolbarPlacement } from '../InterviewToolbarPlacement';

afterEach(() => { Reflect.deleteProperty(window, 'App'); });

describe('InterviewToolbarPlacement', () => {
  it('将 Windows 工具栏挂载到标题栏插槽', () => {
    Object.defineProperty(window, 'App', { configurable: true, value: { runtime: { platform: 'win32' } } });
    const slot = document.createElement('div');
    document.body.appendChild(slot);
    const { unmount } = render(<WindowToolbarSlot.Provider value={slot}><InterviewToolbarPlacement><button type="button">窗口工具</button></InterviewToolbarPlacement></WindowToolbarSlot.Provider>);
    expect(slot.contains(screen.getByRole('button', { name: '窗口工具' }))).toBe(true);
    unmount();
    expect(slot.childElementCount).toBe(0);
    slot.remove();
  });
  it('在 macOS 预留系统窗口按钮区域', () => {
    Object.defineProperty(window, 'App', { configurable: true, value: { runtime: { platform: 'darwin' } } });
    const { container } = render(<InterviewToolbarPlacement><span>工具</span></InterviewToolbarPlacement>);
    expect(container.querySelector('.interview-toolbar-mac')).toBeTruthy();
  });
});
