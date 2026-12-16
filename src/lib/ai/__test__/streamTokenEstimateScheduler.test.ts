import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStreamTokenEstimateScheduler } from '../streamTokenEstimateScheduler';

describe('streamTokenEstimateScheduler', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('在同一时间窗口内把 A/B/C/D 合并成一个批次', () => {
    vi.useFakeTimers();
    const batches: Array<{ text: string; reasoning?: string }> = [];
    const scheduler = createStreamTokenEstimateScheduler({
      onFlush: batch => batches.push(batch),
    });

    scheduler.append({ text: 'A' });
    scheduler.append({ text: 'B' });
    scheduler.append({ text: 'C' });
    scheduler.append({ text: 'D' });

    expect(batches).toEqual([]);
    vi.advanceTimersByTime(199);
    expect(batches).toEqual([]);

    vi.advanceTimersByTime(1);

    expect(batches).toEqual([{ text: 'ABCD' }]);
  });

  it('大批量文本仍遵守 200ms 最短间隔', () => {
    vi.useFakeTimers();
    const batches: Array<{ text: string; reasoning?: string }> = [];
    const scheduler = createStreamTokenEstimateScheduler({
      onFlush: batch => batches.push(batch),
    });

    scheduler.append({ text: 'A'.repeat(1024) });

    expect(batches).toHaveLength(0);
    vi.advanceTimersByTime(199);
    expect(batches).toHaveLength(0);

    vi.advanceTimersByTime(1);

    expect(batches).toEqual([{ text: 'A'.repeat(1024) }]);
  });

  it('取消后不会刷新待处理批次', () => {
    vi.useFakeTimers();
    const onFlush = vi.fn();
    const scheduler = createStreamTokenEstimateScheduler({ onFlush });

    scheduler.append({ text: 'pending' });
    scheduler.cancel();
    vi.advanceTimersByTime(1000);

    expect(onFlush).not.toHaveBeenCalled();
  });

  it('手动刷新后重新开始新的时间窗口', () => {
    vi.useFakeTimers();
    const batches: Array<{ text: string; reasoning?: string }> = [];
    const scheduler = createStreamTokenEstimateScheduler({
      onFlush: batch => batches.push(batch),
    });

    scheduler.append({ text: 'first' });
    scheduler.flush();
    scheduler.append({ text: 'second' });

    expect(batches).toEqual([{ text: 'first' }]);
    vi.advanceTimersByTime(199);
    expect(batches).toHaveLength(1);
    vi.advanceTimersByTime(1);

    expect(batches).toEqual([{ text: 'first' }, { text: 'second' }]);
  });
});
