// @vitest-environment jsdom
// 中文：导览点击必须先让用户看见指针移动和按压，再触发真实控件。
import { afterEach, expect, it, vi } from 'vitest';
import { clickWithStageGuide } from '../stageInteraction';

afterEach(() => {
  vi.useRealTimers();
});

it('moves the visible cursor before clicking and holds a readable press', async () => {
  vi.useFakeTimers();
  const element = document.createElement('button');
  element.getBoundingClientRect = () =>
    ({ left: 240, top: 180, width: 120, height: 40 }) as DOMRect;
  const click = vi.spyOn(element, 'click');
  const updates: Array<{ x: number; y: number; visible: boolean; pressing: boolean }> = [];
  const controller = new AbortController();
  const action = clickWithStageGuide(element, controller.signal, cursor => updates.push(cursor));

  expect(click).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(100);
  expect(updates.at(-1)).toMatchObject({ x: 300, y: 200, visible: true, pressing: false });
  await vi.advanceTimersByTimeAsync(639);
  expect(click).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(updates.at(-1)).toMatchObject({ x: 300, y: 200, visible: true, pressing: true });
  await vi.advanceTimersByTimeAsync(149);
  expect(click).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(click).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(280);
  await expect(action).resolves.toBe(true);
});

it('cancels the pending click when the user takes over during cursor travel', async () => {
  vi.useFakeTimers();
  const element = document.createElement('button');
  element.getBoundingClientRect = () =>
    ({ left: 240, top: 180, width: 120, height: 40 }) as DOMRect;
  const click = vi.spyOn(element, 'click');
  const updates: Array<{ x: number; y: number; visible: boolean; pressing: boolean }> = [];
  const controller = new AbortController();
  const action = clickWithStageGuide(element, controller.signal, cursor => updates.push(cursor));

  await vi.advanceTimersByTimeAsync(200);
  controller.abort();

  await expect(action).resolves.toBe(false);
  expect(click).not.toHaveBeenCalled();
  expect(updates.at(-1)?.visible).toBe(false);
});
