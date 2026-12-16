// @vitest-environment jsdom
// 中文：设置页保留公共工具栏、状态栏，并使用已有设置操作。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { WindowToolbarSlot } from 'renderer/app/WindowToolbarSlot';
import { SettingsWindowChrome } from '../ui/SettingsWindowChrome';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('在同一窗口工具栏显示返回、通知与窗口操作，并保留底部状态', () => {
  render(<MemoryRouter><SettingsWindowChrome statusBar={<span>实时状态</span>} notification={<button type="button">消息历史</button>}><div>设置内容</div></SettingsWindowChrome></MemoryRouter>);
  const toolbar = screen.getByTestId('quick-controls');
  expect(toolbar.textContent).toContain('消息历史');
  expect(toolbar.querySelector('[data-testid="settings-back"]')).not.toBeNull();
  expect(toolbar.querySelector('[data-testid="opacity-toggle"]')).not.toBeNull();
  expect(toolbar.querySelector('[data-testid="always-on-top-toggle"]')).not.toBeNull();
  expect(screen.getByText('设置内容')).toBeTruthy();
  expect(screen.getByText('实时状态')).toBeTruthy();
  expect(screen.getByText('实时状态').parentElement?.className).toContain('status-bar-layer');
  fireEvent.click(screen.getByTestId('opacity-toggle'));
  expect(screen.getByRole('slider')).toBeTruthy();
});

it('在 Windows 标题栏插槽显示唯一窗口工具栏', () => {
  vi.stubGlobal('App', { runtime: { platform: 'win32' } });
  const slot = document.createElement('div');
  document.body.append(slot);
  render(<MemoryRouter><WindowToolbarSlot.Provider value={slot}><SettingsWindowChrome statusBar={<span>状态</span>} notification={<span>通知</span>}><div>设置</div></SettingsWindowChrome></WindowToolbarSlot.Provider></MemoryRouter>);
  expect(slot.querySelectorAll('[data-testid="quick-controls"]')).toHaveLength(1);
  expect(screen.getAllByTestId('settings-back')).toHaveLength(1);
  slot.remove();
});
