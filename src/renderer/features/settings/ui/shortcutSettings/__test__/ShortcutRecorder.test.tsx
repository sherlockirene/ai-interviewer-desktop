// @vitest-environment jsdom
// 中文：实际录制控件的按键、打字保护和生命周期回归，不调用原生注册。
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ensureStorybookAppMock } from 'renderer/dev/storybook/ensureStorybookAppMock';
import { ShortcutRecorder } from '../ShortcutRecorder';

beforeEach(() => {
  ensureStorybookAppMock(window);
  window.App.shortcut.setContext = vi.fn().mockResolvedValue(undefined);
});
afterEach(cleanup);

it.each([
  [{ key: '！', code: 'Digit1', shiftKey: true, ctrlKey: true }, 'Ctrl+Shift+1'],
  [{ key: '+', code: 'Equal', shiftKey: true, metaKey: true }, 'Mod+Shift+='],
  [{ key: ' ', code: 'Space', metaKey: true }, 'Mod+Space'],
  [{ key: 'k', code: 'KeyK', metaKey: true, ctrlKey: true }, 'Mod+Ctrl+K'],
])('按键按统一规则录制，不保存输入法字符：%j', (input, expected) => {
  const onChange = vi.fn();
  render(<ShortcutRecorder value="Mod+K" onChange={onChange} />);
  const button = screen.getByRole('button');
  fireEvent.click(button);
  fireEvent.keyDown(button, input);
  expect(onChange).toHaveBeenCalledWith(expected);
});

it.each([
  { key: '！', code: 'Digit1', shiftKey: true },
  { key: 'a', code: 'KeyA' },
  { key: 'å', code: 'KeyA', altKey: true },
])('拒绝日常打字组合并允许继续录制：%j', input => {
  const onChange = vi.fn();
  render(<ShortcutRecorder value="Mod+K" onChange={onChange} />);
  const button = screen.getByRole('button');
  fireEvent.click(button);
  fireEvent.keyDown(button, input);
  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getByRole('alert').textContent).toMatch(/Command|Ctrl/);
  fireEvent.keyDown(button, { key: 'k', code: 'KeyK', metaKey: true });
  expect(onChange).toHaveBeenCalledWith('Mod+K');
});

it('组合输入事件不结束录制或保存', () => {
  const onChange = vi.fn();
  render(<ShortcutRecorder value="Mod+K" onChange={onChange} />);
  const button = screen.getByRole('button');
  fireEvent.click(button);
  fireEvent.keyDown(button, { key: 'Process', code: 'KeyK', isComposing: true });
  expect(onChange).not.toHaveBeenCalled();
  expect(window.App.shortcut.setContext).not.toHaveBeenLastCalledWith({ isRecordingShortcut: false });
});

it('录制时卸载会清理主进程录制上下文', () => {
  const view = render(<ShortcutRecorder value="Mod+K" onChange={vi.fn()} />);
  fireEvent.click(screen.getByRole('button'));
  view.unmount();
  expect(window.App.shortcut.setContext).toHaveBeenLastCalledWith({ isRecordingShortcut: false });
});

it('录制上下文接口失败时退出录制并显示提示', async () => {
  window.App.shortcut.setContext = vi.fn().mockRejectedValue(new Error('IPC unavailable'));
  render(<ShortcutRecorder value="Mod+K" onChange={vi.fn()} />);
  const button = screen.getByRole('button');
  fireEvent.click(button);
  await waitFor(() => expect(button.getAttribute('data-recording')).toBe('false'));
  expect(screen.getByRole('alert').textContent).toMatch(/录制|record/i);
});
