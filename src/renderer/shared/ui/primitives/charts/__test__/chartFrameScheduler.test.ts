// 图表帧队列必须分帧、替换过时工作，并允许取消。
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { scheduleChartFrame } from '../chartFrameScheduler';

let nextId = 0;
const frames = new Map<number, FrameRequestCallback>();
const tick = () => {
  const pending = [...frames.values()];
  frames.clear();
  for (const callback of pending) callback(0);
};
beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(++nextId, callback);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});
afterEach(() => {
  frames.clear();
  vi.unstubAllGlobals();
});

it('每帧最多更新一个图表', () => {
  const a = vi.fn(),
    b = vi.fn();
  scheduleChartFrame({}, a);
  scheduleChartFrame({}, b);
  expect(a).not.toHaveBeenCalled();
  tick();
  expect(a).toHaveBeenCalledOnce();
  expect(b).not.toHaveBeenCalled();
  tick();
  expect(b).toHaveBeenCalledOnce();
});

it('同一图表只保留最新工作，旧取消函数不能取消新工作', () => {
  const key = {},
    old = vi.fn(),
    latest = vi.fn();
  const cancelOld = scheduleChartFrame(key, old);
  scheduleChartFrame(key, latest);
  cancelOld();
  tick();
  expect(old).not.toHaveBeenCalled();
  expect(latest).toHaveBeenCalledOnce();
});

it('取消最后一项会取消动画帧，不执行迟到任务', () => {
  const work = vi.fn();
  const cancel = scheduleChartFrame({}, work);
  cancel();
  expect(frames.size).toBe(0);
  tick();
  expect(work).not.toHaveBeenCalled();
});

it('一项失败也不会阻止下一帧处理其他图表', () => {
  const next = vi.fn();
  scheduleChartFrame({}, () => {
    throw new Error('绘图失败');
  });
  scheduleChartFrame({}, next);
  expect(tick).toThrow('绘图失败');
  tick();
  expect(next).toHaveBeenCalledOnce();
});
