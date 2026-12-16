import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AiRawResultDelta } from '../../types';
import {
  createAiStreamDeliveryScheduler,
  type AiStreamPresentationPolicy,
} from '../aiStreamDeliveryScheduler';

const policy: AiStreamPresentationPolicy = {
  /** 中文：测试中开启公共页面交付节流。 */
  enabled: true,
  /** 中文：测试使用较长间隔，便于观察中间批次是否被合并。 */
  contentBaseIntervalMs: 100,
  /** 中文：测试中的 reasoning 交付间隔。 */
  reasoningBaseIntervalMs: 100,
};

const flushMicrotasks = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

describe('aiStreamDeliveryScheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(performance, 'now').mockReturnValue(100);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('合并高频原始增量，并只在公共交付节奏上投影', async () => {
    const snapshots: string[] = [];
    const projected: AiRawResultDelta[] = [];
    const scheduler = createAiStreamDeliveryScheduler({
      requestKey: 'request-1',
      policy,
      project: delta => {
        projected.push(delta);
        return delta.text;
      },
      onDelivery: snapshot => snapshots.push(snapshot),
    });

    scheduler.append({ text: 'A' });
    scheduler.append({ text: 'B' });
    scheduler.append({ text: 'C' });

    expect(projected).toHaveLength(1);
    expect(snapshots).toEqual(['A']);

    vi.advanceTimersByTime(99);
    await flushMicrotasks();
    expect(snapshots).toEqual(['A']);

    vi.advanceTimersByTime(1);
    await flushMicrotasks();
    expect(projected).toHaveLength(2);
    expect(projected[1]).toEqual({ text: 'BC' });
    expect(snapshots).toEqual(['A', 'BC']);
    expect(scheduler.getStats()).toEqual({
      requestKey: 'request-1',
      rawDeltaCount: 3,
      deliveredSnapshotCount: 2,
      firstDeliveryLatencyMs: 0,
      lastDeltaAt: expect.any(Number),
    });
  });

  it('首个有效增量不等待估算出的时间间隔', () => {
    vi.mocked(performance.now).mockReturnValue(0);
    const snapshots: string[] = [];
    const scheduler = createAiStreamDeliveryScheduler({
      requestKey: 'request-first-snapshot',
      policy,
      project: delta => delta.text,
      onDelivery: snapshot => snapshots.push(snapshot),
    });

    scheduler.append({ text: '首个有效内容' });

    expect(snapshots).toEqual(['首个有效内容']);
  });

  it('只在首次页面快照交付时记录首个交付延迟', () => {
    const scheduler = createAiStreamDeliveryScheduler({
      requestKey: 'request-first-delivery-latency',
      policy,
      project: delta => delta.text,
      onDelivery: vi.fn(),
    });

    scheduler.append({ text: 'A' });
    scheduler.append({ text: 'B' });

    expect(scheduler.getStats()).toMatchObject({
      /** 中文：首个快照在调度器创建后的同一时间点交付。 */
      firstDeliveryLatencyMs: 0,
    });
  });

  it('记录最后一次收到原始增量的时间，供终态性能复用', () => {
    vi.setSystemTime(new Date(1_000));
    const scheduler = createAiStreamDeliveryScheduler({
      requestKey: 'request-last-delta-time',
      policy,
      project: delta => delta.text,
      onDelivery: vi.fn(),
    });

    scheduler.append({ text: 'A' });
    vi.setSystemTime(new Date(1_200));
    scheduler.append({ text: 'B' });

    expect(scheduler.getStats()).toMatchObject({
      /** 中文：终态统计应保留最后一次原始增量的绝对时间。 */
      lastDeltaAt: 1_200,
    });
  });

  it('超大增量立即交付且不重复', () => {
    const snapshots: string[] = [];
    const largeText = 'x'.repeat(4097);
    const scheduler = createAiStreamDeliveryScheduler({
      requestKey: 'request-large-delta',
      policy,
      project: delta => delta.text,
      onDelivery: snapshot => snapshots.push(snapshot),
    });

    scheduler.append({ text: largeText });

    expect(snapshots).toEqual([largeText]);
    expect(scheduler.getStats()).toEqual({
      requestKey: 'request-large-delta',
      rawDeltaCount: 1,
      deliveredSnapshotCount: 1,
      firstDeliveryLatencyMs: 0,
      lastDeltaAt: expect.any(Number),
    });
  });

  it('flush 交付终态批次，cancel 后不再投影迟到增量', () => {
    const snapshots: string[] = [];
    const scheduler = createAiStreamDeliveryScheduler({
      requestKey: 'request-2',
      policy,
      project: delta => delta.text,
      onDelivery: snapshot => snapshots.push(snapshot),
    });

    scheduler.append({ text: 'A' });
    scheduler.append({ text: 'B' });
    scheduler.flush();
    scheduler.cancel();
    scheduler.append({ text: 'C' });
    scheduler.flush();

    expect(snapshots).toEqual(['A', 'B']);
  });
});
