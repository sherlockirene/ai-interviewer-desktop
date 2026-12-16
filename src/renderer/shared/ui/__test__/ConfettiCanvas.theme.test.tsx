// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { ConfettiCanvas } from '../ConfettiCanvas';

let root: Root;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('礼花读取中央色表且更换颜色不重启动画或触发结束动作', async () => {
  const fills: string[] = [];
  const clear = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: clear, save: vi.fn(), restore: vi.fn(), translate: vi.fn(),
    rotate: vi.fn(), fillRect: vi.fn(), beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(),
    set fillStyle(value: string) { fills.push(value); },
  } as unknown as CanvasRenderingContext2D);
  let frame: FrameRequestCallback = () => {};
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => { frame = cb; return 1; });
  const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  vi.spyOn(Math, 'random').mockReturnValue(0);
  const host = document.createElement('div');
  host.style.setProperty('--chart-1', '#246b55');
  document.body.append(host);
  root = createRoot(host);
  const complete = vi.fn();
  act(() => root.render(<ConfettiCanvas active={false} onComplete={complete} />));
  act(() => root.render(<ConfettiCanvas active onComplete={complete} />));
  const canvas = host.querySelector('canvas');
  act(() => frame(performance.now()));
  expect(fills).toContain('#246b55');
  fills.length = 0;
  await act(async () => {
    host.style.setProperty('--chart-1', '#8dcbb5');
    await Promise.resolve();
  });
  act(() => frame(performance.now()));
  expect(fills).toContain('#8dcbb5');
  expect(host.querySelector('canvas')).toBe(canvas);
  expect(cancel).not.toHaveBeenCalled();
  expect(complete).not.toHaveBeenCalled();
});
