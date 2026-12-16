import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  DEMO_VARIANTS,
  createPerformanceIsolationDemoRuntime,
} from '../performanceIsolationDemoStore';

describe('PerformanceIsolationDemoRuntime', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('让三种模式消费同一份增量并产生一致的最终输出', () => {
    vi.useFakeTimers();
    const runtime = createPerformanceIsolationDemoRuntime({
      /** 中文：原始模拟增量之间的时间间隔。 */
      rawIntervalMs: 10,
      /** 中文：页面快照交付之间的时间间隔。 */
      deliveryIntervalMs: 30,
      /** 中文：本次模拟流的最长持续时间。 */
      durationMs: 100,
    });

    runtime.start();
    vi.advanceTimersByTime(250);

    const snapshots = DEMO_VARIANTS.map(variant =>
      runtime.getSnapshot(variant)
    );

    expect(snapshots.every(snapshot => snapshot.phase === 'completed')).toBe(true);
    expect(new Set(snapshots.map(snapshot => snapshot.text)).size).toBe(1);
    expect(snapshots[0]?.text.length).toBeGreaterThan(0);
    expect(snapshots[0]?.rawDeltaCount).toBeGreaterThan(0);
    expect(snapshots[0]?.deliveredSnapshotCount).toBeGreaterThan(0);
  });

  it('按变体键通知订阅者，不把一个键的更新广播给另一个键', () => {
    vi.useFakeTimers();
    const runtime = createPerformanceIsolationDemoRuntime({
      /** 中文：缩短测试时间但保留多个交付窗口。 */
      rawIntervalMs: 5,
      /** 中文：页面快照交付间隔。 */
      deliveryIntervalMs: 20,
      /** 中文：测试流持续时间。 */
      durationMs: 60,
    });
    const baselineListener = vi.fn();
    const isolatedListener = vi.fn();

    runtime.subscribe('baseline', baselineListener);
    runtime.subscribe('isolated', isolatedListener);
    runtime.start();
    vi.advanceTimersByTime(80);

    expect(baselineListener).toHaveBeenCalled();
    expect(isolatedListener).toHaveBeenCalled();
    expect(runtime.getSnapshot('baseline').text).toBe(
      runtime.getSnapshot('isolated').text
    );
  });

  it('停止后清理模拟定时器并保持停止状态', () => {
    vi.useFakeTimers();
    const runtime = createPerformanceIsolationDemoRuntime({
      /** 中文：让停止动作发生在自动完成之前。 */
      rawIntervalMs: 10,
      /** 中文：页面快照交付间隔。 */
      deliveryIntervalMs: 30,
      /** 中文：足够长的模拟流持续时间。 */
      durationMs: 1000,
    });

    runtime.start();
    vi.advanceTimersByTime(80);
    runtime.stop();
    const stoppedSnapshot = runtime.getSnapshot('baseline');

    vi.advanceTimersByTime(2000);

    expect(stoppedSnapshot.phase).toBe('stopped');
    expect(runtime.getSnapshot('baseline')).toEqual(stoppedSnapshot);
    expect(runtime.getSnapshot('isolated')).toMatchObject({
      phase: 'stopped',
      text: stoppedSnapshot.text,
    });
  });
});
