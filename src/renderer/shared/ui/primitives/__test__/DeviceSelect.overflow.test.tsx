// 中文：设备名过长时悬停或键盘聚焦可查看完整文字，离开后恢复。
// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { DeviceSelect } from '../DeviceSelect';

it('长设备名在悬停时滚动并在离开后复位', () => {
  render(<DeviceSelect ariaLabel="音频设备" value="one" options={[{ id: 'one', label: '长设备名称测试' }]} onChange={vi.fn()} />);
  const button = screen.getByRole('button', { name: '音频设备' });
  const viewport = button.querySelector<HTMLElement>('[data-device-label-viewport]')!;
  const text = viewport.querySelector<HTMLElement>('[data-device-label-text]')!;
  Object.defineProperty(viewport, 'clientWidth', { value: 80 });
  Object.defineProperty(text, 'scrollWidth', { value: 180 });
  fireEvent.mouseEnter(button);
  expect(text.style.transform).toBe('translateX(-100px)');
  fireEvent.mouseLeave(button);
  expect(text.style.transform).toBe('translateX(0px)');
  fireEvent.focus(button);
  expect(text.style.transform).toBe('translateX(-100px)');
  fireEvent.blur(button);
  expect(text.style.transform).toBe('translateX(0px)');
});

it('下拉选项按自身宽度滚动，短名称不移动', () => {
  render(<DeviceSelect ariaLabel="设备" value="one" options={[{ id: 'one', label: '短名称' }, { id: 'two', label: '另一条很长的设备名称' }]} onChange={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '设备' }));
  const options = screen.getAllByRole('option');
  const shortViewport = options[0]!.querySelector<HTMLElement>('[data-device-label-viewport]')!;
  const shortText = shortViewport.querySelector<HTMLElement>('[data-device-label-text]')!;
  Object.defineProperty(shortViewport, 'clientWidth', { value: 80 });
  Object.defineProperty(shortText, 'scrollWidth', { value: 50 });
  fireEvent.mouseEnter(options[0]!);
  expect(shortText.style.transform).toBe('translateX(0px)');
  const longViewport = options[1]!.querySelector<HTMLElement>('[data-device-label-viewport]')!;
  const longText = longViewport.querySelector<HTMLElement>('[data-device-label-text]')!;
  Object.defineProperty(longViewport, 'clientWidth', { value: 80 });
  Object.defineProperty(longText, 'scrollWidth', { value: 200 });
  fireEvent.mouseEnter(options[1]!);
  expect(longText.style.transform).toBe('translateX(-120px)');
  fireEvent.mouseLeave(options[1]!);
  expect(longText.style.transform).toBe('translateX(0px)');
});
