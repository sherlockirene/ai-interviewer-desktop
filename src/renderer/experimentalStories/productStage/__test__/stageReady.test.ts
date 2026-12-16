// 中文：正式侧栏先渲染、会话后加载时仍应等待目标，而不是初始化失败。
import { afterEach, expect, it, vi } from 'vitest';
import { waitForStageReady } from '../stageReady';
afterEach(() => vi.useRealTimers());
it('waits for the session list after the sidebar shell is ready', async () => {
  vi.useFakeTimers();
  let session: string | undefined;
  const result = waitForStageReady(() => session, new AbortController().signal);
  const check = expect(result).resolves.toBe('demo-session');
  session = 'demo-session';
  await vi.advanceTimersByTimeAsync(100);
  await check;
});
it('rejects cancellation and clears its scheduled work', async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const result = waitForStageReady(() => undefined, controller.signal);
  const check = expect(result).rejects.toThrow('stage_cancelled');
  controller.abort();
  await check;
  expect(vi.getTimerCount()).toBe(0);
});
