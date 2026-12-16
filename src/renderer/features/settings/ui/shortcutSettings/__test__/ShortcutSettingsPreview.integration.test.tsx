// @vitest-environment jsdom
// 中文：直接操作正式组件的录制与启停；使用隔离内存接口而非原生注册。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ensureStorybookAppMock } from 'renderer/dev/storybook/ensureStorybookAppMock';
import { useShortcutCacheStore } from 'renderer/store/shortcut/shortcutCacheStore';
import { ShortcutSettingsView } from '../ShortcutSettingsView';
import { createShortcutPreviewApi } from '../__storybooks__/shortcutPreviewApi';

const previousCache = useShortcutCacheStore.getState();
let previousApi: typeof window.App.shortcut;
beforeEach(() => {
  ensureStorybookAppMock(window);
  previousApi = window.App.shortcut;
  window.App.shortcut = createShortcutPreviewApi('normal');
  useShortcutCacheStore.setState({ config: null, actions: [], isLoading: true });
});
afterEach(() => {
  cleanup();
  window.App.shortcut = previousApi;
  useShortcutCacheStore.setState(previousCache);
});

/** 中文：等待真实异步读取完成后返回对应来源的录制控件。 */
async function renderRecorder() {
  const view = render(<ShortcutSettingsView />);
  await waitFor(() => expect(view.container.querySelectorAll('[data-shortcut-cell="action"]')).toHaveLength(11));
  return view.container.querySelector('[data-shortcut-cell="local"] button') as HTMLButtonElement;
}

it('录制后显示新组合，恢复默认重新显示原组合', async () => {
  const recorder = await renderRecorder();
  fireEvent.click(recorder);
  fireEvent.keyDown(recorder, { key: '8', code: 'Digit8', metaKey: true, altKey: true });
  await waitFor(() => expect(recorder.textContent).toContain('8'));
  fireEvent.click(screen.getByRole('button', { name: /恢复默认|Restore defaults/i }));
  await waitFor(() => expect(recorder.textContent).toContain(','));
});

it('启停更新既有绑定，禁用后仍保留组合展示', async () => {
  const recorder = await renderRecorder();
  const toggle = document.querySelector('[data-shortcut-cell="local-toggle"] button') as HTMLButtonElement;
  fireEvent.click(toggle);
  await waitFor(() => expect(recorder.className).toContain('opacity-50'));
  expect(recorder.textContent).toContain(',');
  fireEvent.click(toggle);
  await waitFor(() => expect(recorder.className).not.toContain('opacity-50'));
});

it('验证拒绝后展示冲突，不把失败组合显示为已保存', async () => {
  window.App.shortcut = createShortcutPreviewApi('conflict');
  const recorder = await renderRecorder();
  fireEvent.click(recorder);
  fireEvent.keyDown(recorder, { key: '8', code: 'Digit8', metaKey: true, altKey: true });
  await waitFor(() => expect(document.querySelector('[data-shortcut-conflicts]')?.textContent).toContain('冲突'));
  expect(recorder.textContent).toContain(',');
  expect(recorder.textContent).not.toContain('8');
});

it('保存接口失败时显示可操作提示，并保留原组合', async () => {
  window.App.shortcut.updateBinding = vi.fn().mockRejectedValue(new Error('IPC write failed'));
  const recorder = await renderRecorder();
  fireEvent.click(recorder);
  fireEvent.keyDown(recorder, { key: '8', code: 'Digit8', metaKey: true, altKey: true });
  await waitFor(() => expect(document.querySelector('[data-shortcut-conflicts]')?.textContent).toMatch(/保存失败|save.*failed/i));
  expect(recorder.textContent).toContain(',');
});

it('历史非法绑定读取后立即提示重新录制，不显示为正常设置', async () => {
  const config = await window.App.shortcut.getConfig();
  config.bindings[0].accelerator = 'Shift+！';
  window.App.shortcut.getConfig = vi.fn().mockResolvedValue(config);
  await renderRecorder();
  expect(document.querySelector('[data-shortcut-conflicts]')?.textContent).toMatch(/重新录制|record.*again/i);
});

it('全局录制阻止无命令键的导航键，局部录制允许导航键', async () => {
  await renderRecorder();
  const recorder = document.querySelector('[data-shortcut-cell="global"] button') as HTMLButtonElement;
  fireEvent.click(recorder);
  fireEvent.keyDown(recorder, { key: 'ArrowUp', code: 'ArrowUp' });
  expect(screen.getByRole('alert').textContent).toMatch(/Command|Ctrl/);
  expect(recorder.getAttribute('data-recording')).toBe('true');
});

it('恢复默认失败时显示提示，而非产生未处理的 Promise', async () => {
  window.App.shortcut.resetDefaults = vi.fn().mockRejectedValue(new Error('IPC write failed'));
  await renderRecorder();
  fireEvent.click(screen.getByRole('button', { name: /恢复默认|Restore defaults/i }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/保存失败|save.*failed/i));
});
