// @vitest-environment jsdom
// 中文：锁定数值原型的可访问交互，不写正式设置或调用服务。
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { SettingsNumericControlsPreview } from '../__storybooks__/SettingsNumericControlsPreview';

afterEach(cleanup);

it('能力未知时没有虚构上限，处理中禁用全部数值动作', () => {
  const result = render(<SettingsNumericControlsPreview state="unknown" />);
  expect(screen.queryByRole('slider', { name: '最大生成长度' })).toBeNull();
  expect(screen.queryByLabelText('自定义上下文上限')).toBeNull();
  result.rerender(<SettingsNumericControlsPreview state="busy" />);
  expect((screen.getByRole('slider', { name: '悬浮层透明度' }) as HTMLInputElement).matches(':disabled')).toBe(true);
  expect((screen.getByRole('button', { name: '采集窗口 +' }) as HTMLButtonElement).matches(':disabled')).toBe(true);
});

it('连续滑块显示准确值，并允许键盘访问', () => {
  render(<SettingsNumericControlsPreview />);
  const slider = screen.getByRole('slider', { name: '悬浮层透明度' });
  expect(slider.getAttribute('min')).toBe('20');
  expect(slider.getAttribute('max')).toBe('100');
  fireEvent.change(slider, { target: { value: '70' } });
  expect(screen.getByTestId('opacity-value').textContent).toBe('70%');
});

it('Token 沿用原有档位选择，不增加精确输入框', () => {
  render(<SettingsNumericControlsPreview />);
  fireEvent.click(screen.getByRole('button', { name: '最大生成长度：16384' }));
  expect(screen.getByRole('slider', { name: '最大生成长度' }).getAttribute('aria-valuetext')).toBe('16384');
  expect(screen.getAllByRole('spinbutton')).toHaveLength(1);
});

it('自定义开关关闭时不显示上下文滑块，打开后显示', () => {
  render(<SettingsNumericControlsPreview />);
  expect(screen.queryByRole('slider', { name: '上下文上限' })).toBeNull();
  fireEvent.click(screen.getByLabelText('自定义上下文上限'));
  expect(screen.getByRole('slider', { name: '上下文上限' })).toBeTruthy();
});

it('精确步进器按实际秒数递增，非法草稿就地提示', () => {
  render(<SettingsNumericControlsPreview />);
  fireEvent.click(screen.getByRole('button', { name: '采集窗口 +' }));
  const input = screen.getByRole('spinbutton', { name: '采集窗口' });
  expect((input as HTMLInputElement).value).toBe('31');
  fireEvent.change(input, { target: { value: '61' } });
  expect(screen.getByRole('alert').textContent).toContain('10–60');
  fireEvent.blur(input);
  expect((input as HTMLInputElement).value).toBe('31');
});
