// @vitest-environment jsdom
// 正式 Provider 外壳的主题接线；仅模拟系统明暗，保留真实设置 Store。
import { act } from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSettingsStore } from '../../store/settings/useSettingsStore';
import { AppProviders } from '../AppProviders';

let dark = false;
const listeners = new Set<() => void>();
let mediaDescriptor: PropertyDescriptor | undefined;
beforeEach(async () => {
  await useSettingsStore.persist.rehydrate();
  useSettingsStore.setState({ themePreferences: { mode: 'system', accent: 'blue' } });
  dark = false;
  mediaDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({
    get matches() { return dark; },
    addEventListener: (_event: string, callback: () => void) => listeners.add(callback),
    removeEventListener: (_event: string, callback: () => void) => listeners.delete(callback),
  }) });
});
afterEach(() => {
  cleanup();
  listeners.clear();
  if (mediaDescriptor) Object.defineProperty(window, 'matchMedia', mediaDescriptor);
  else Reflect.deleteProperty(window, 'matchMedia');
});

describe('正式应用主题同步', () => {
  it('系统模式应用到文档根，动态跟随变化而不重建输入节点', async () => {
    const view = render(<AppProviders><input aria-label="输入" defaultValue="保留" /></AppProviders>);
    const input = await view.findByLabelText('输入') as HTMLInputElement;
    input.focus();
    expect(document.documentElement.dataset.themeMode).toBe('light');
    expect(document.documentElement.dataset.themeAccent).toBe('blue');
    act(() => { dark = true; for (const listener of listeners) listener(); });
    expect(document.documentElement.dataset.themeMode).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(view.getByLabelText('输入')).toBe(input);
    expect(document.activeElement).toBe(input);
  });
  it('手动明暗忽略系统变化，并随设置偏好同步原生控件色系', () => {
    render(<AppProviders>内容</AppProviders>);
    act(() => { useSettingsStore.getState().setThemePreferences({ mode: 'light', accent: 'violet' }); });
    act(() => { dark = true; for (const listener of listeners) listener(); });
    expect(document.documentElement.dataset.themeMode).toBe('light');
    expect(document.documentElement.dataset.themeAccent).toBe('violet');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
  it('卸载清理系统订阅并恢复原文档外观', async () => {
    expect(typeof window.matchMedia).toBe('function');
    const original = document.documentElement.dataset.themeMode;
    const view = render(<AppProviders>内容</AppProviders>);
    await waitFor(() => expect(listeners.size).toBe(1));
    view.unmount();
    expect(listeners.size).toBe(0);
    expect(document.documentElement.dataset.themeMode).toBe(original);
  });
});
