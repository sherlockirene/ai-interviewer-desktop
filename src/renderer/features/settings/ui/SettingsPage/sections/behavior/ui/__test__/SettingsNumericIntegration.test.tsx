// @vitest-environment jsdom
// 中文：正式数值控件边界回归，保存动作只接收合法值。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import i18n from 'i18n';
import { SettingsNumberInput } from '../SettingsNumberInput';
import { readFileSync } from 'node:fs';
afterEach(cleanup);
beforeEach(async () => { await i18n.changeLanguage('zh-CN'); });
it('uses one formal style for continuous and stepped controls', () => {
  const css = readFileSync('src/renderer/globals.css', 'utf8');
  expect(css).toContain('.settings-number-stepper');
  expect(css).toContain('.settings-number-control[data-input-width="two-digits"]');
  expect(css).toContain('width: 2ch;');
  expect(css).toContain('--settings-range-progress');
  expect(css).toContain('.parameter-step-node:hover span');
});
it('steps decimals once and disables actions at the boundary', () => {
  const save = vi.fn();
  const props = { ariaLabel: '秒', className: 'input', min: 0.2, max: 0.4, step: 0.1, value: 0.3, onValueChange: save };
  const { rerender } = render(<SettingsNumberInput {...props} />);
  fireEvent.click(screen.getByRole('button', { name: '秒 +' }));
  expect(save).toHaveBeenCalledExactlyOnceWith(0.4);
  rerender(<SettingsNumberInput {...props} value={0.4} />);
  expect((screen.getByRole('button', { name: '秒 +' }) as HTMLButtonElement).disabled).toBe(true);
});
it('does not apply empty or off-step drafts and resets on blur', () => {
  const save = vi.fn();
  render(<SettingsNumberInput ariaLabel="窗口" className="input" min={10} max={60} step={1} value={30} onValueChange={save} />);
  const input = screen.getByRole('spinbutton');
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: '' } });
  expect(save).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: '30.5' } });
  expect(save).not.toHaveBeenCalled();
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByRole('status').textContent).toContain('10');
  expect(screen.getByRole('status').textContent).toContain('步长 1');
  fireEvent.blur(input);
  expect((input as HTMLInputElement).value).toBe('30');
});
