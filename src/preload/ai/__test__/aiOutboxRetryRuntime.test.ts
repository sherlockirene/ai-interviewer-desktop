// Unit tests for durable AI outbox retry timer orchestration.
import { describe, expect, it, vi } from 'vitest';

import { createAiOutboxRetryRuntime } from '../aiOutboxRetryRuntime';

describe('aiOutboxRetryRuntime', () => {
  it('并发安排退避只保留一个定时器，停止后没有遗留', async () => {
    vi.useFakeTimers();
    try {
      const state = () => ({
        pendingCount: 1,
        reconcilePendingCount: 0,
        dueCount: 0,
        nextAttemptAt: Date.now() + 60_000,
      });
      const runtime = createAiOutboxRetryRuntime({
        getEgressReportState: state,
        getUsageSettlementState: state,
        flushPendingEgressReports: vi.fn(async () => undefined),
        flushPendingSettleReports: vi.fn(async () => undefined),
      });
      await Promise.all([runtime.kick(), runtime.kick()]);
      expect(vi.getTimerCount()).toBe(1);
      runtime.stop();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([1, 2])('停止后重新启动不会让旧的第 %i 次读取覆盖新调度', async (delayedRead) => {
    vi.useFakeTimers();
    try {
      const state = {
        pendingCount: 1,
        reconcilePendingCount: 0,
        dueCount: 0,
        nextAttemptAt: Date.now() + 60_000,
      };
      /** 中文：首轮调度的状态读取延迟到新生命周期完成后才返回。 */
      let release = (_state: typeof state) => {};
      let reads = 0;
      const scheduleTimer = vi.fn((handler: () => void, delay: number) =>
        setTimeout(handler, delay)
      );
      const runtime = createAiOutboxRetryRuntime({
        getEgressReportState: () => {
          reads += 1;
          if (reads === delayedRead) {
            return new Promise<typeof state>(resolve => { release = resolve; });
          }
          return state;
        },
        getUsageSettlementState: () => state,
        flushPendingEgressReports: vi.fn(async () => undefined),
        flushPendingSettleReports: vi.fn(async () => undefined),
        setTimeoutFn: scheduleTimer,
      });
      const oldKick = runtime.kick();
      // 中文：分别覆盖 kick 的入口读取和 scheduleNext 的调度读取。
      await vi.waitFor(() => expect(reads).toBe(delayedRead));
      runtime.stop();
      await runtime.kick();
      runtime.start();
      await vi.waitFor(() => expect(vi.getTimerCount()).toBe(1));
      release(state);
      await oldKick;
      expect(vi.getTimerCount()).toBe(1);
      expect(scheduleTimer).toHaveBeenCalledOnce();
      runtime.stop();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('并发唤醒共享同一次补报，不重复发送历史记录', async () => {
    let release = () => {};
    const pending = new Promise<void>(resolve => { release = resolve; });
    const flushPendingEgressReports = vi.fn(() => pending);
    const flushPendingSettleReports = vi.fn(async () => undefined);
    const runtime = createAiOutboxRetryRuntime({
      getEgressReportState: () => ({ pendingCount: 1, reconcilePendingCount: 0, dueCount: 1 }),
      getUsageSettlementState: () => ({ pendingCount: 0, reconcilePendingCount: 0, dueCount: 0 }),
      flushPendingEgressReports,
      flushPendingSettleReports,
      setTimeoutFn: vi.fn(() => 1 as unknown as ReturnType<typeof setTimeout>),
      clearTimeoutFn: vi.fn(),
    });
    const first = runtime.kick();
    const second = runtime.kick();
    await vi.waitFor(() => expect(flushPendingEgressReports).toHaveBeenCalledOnce());
    release();
    await Promise.all([first, second]);
    expect(flushPendingEgressReports).toHaveBeenCalledOnce();
    expect(flushPendingSettleReports).toHaveBeenCalledOnce();
    runtime.stop();
  });
  it('flushes immediately when any outbox item is due', async () => {
    const flushPendingEgressReports = vi.fn(async () => undefined);
    const flushPendingSettleReports = vi.fn(async () => undefined);
    const runtime = createAiOutboxRetryRuntime({
      getEgressReportState: () => ({
        pendingCount: 1,
        reconcilePendingCount: 0,
        dueCount: 1,
      }),
      getUsageSettlementState: () => ({
        pendingCount: 0,
        reconcilePendingCount: 0,
        dueCount: 0,
      }),
      flushPendingEgressReports,
      flushPendingSettleReports,
      setTimeoutFn: vi.fn(
        (_handler: () => void, _timeout: number) =>
          1 as unknown as ReturnType<typeof setTimeout>
      ),
      clearTimeoutFn: vi.fn(),
    });

    await runtime.kick();

    expect(flushPendingEgressReports).toHaveBeenCalledTimes(1);
    expect(flushPendingSettleReports).toHaveBeenCalledTimes(1);
  });

  it('continues flushing independent lanes after one lane fails', async () => {
    const flushPendingEgressReports = vi.fn(async () => {
      throw new Error('egress report is offline');
    });
    const flushPendingCancelReports = vi.fn(async () => undefined);
    const flushPendingSettleReports = vi.fn(async () => undefined);
    const runtime = createAiOutboxRetryRuntime({
      getEgressReportState: () => ({
        pendingCount: 1,
        reconcilePendingCount: 0,
        dueCount: 1,
      }),
      getUsageCancelState: () => ({
        pendingCount: 1,
        reconcilePendingCount: 0,
        dueCount: 1,
      }),
      getUsageSettlementState: () => ({
        pendingCount: 1,
        reconcilePendingCount: 0,
        dueCount: 1,
      }),
      flushPendingEgressReports,
      flushPendingCancelReports,
      flushPendingSettleReports,
      setTimeoutFn: vi.fn(
        (_handler: () => void, _timeout: number) =>
          1 as unknown as ReturnType<typeof setTimeout>
      ),
      clearTimeoutFn: vi.fn(),
    });

    await runtime.kick();

    expect(flushPendingEgressReports).toHaveBeenCalledTimes(1);
    expect(flushPendingCancelReports).toHaveBeenCalledTimes(1);
    expect(flushPendingSettleReports).toHaveBeenCalledTimes(1);
  });

  it('schedules a wake-up for the earliest nextAttemptAt', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      const setTimeoutFn = vi.fn(
        (_handler: () => void, _timeout: number) =>
          1 as unknown as ReturnType<typeof setTimeout>
      );
      const clearTimeoutFn = vi.fn();
      const runtime = createAiOutboxRetryRuntime({
        getEgressReportState: () => ({
          pendingCount: 1,
          reconcilePendingCount: 0,
          dueCount: 0,
          nextAttemptAt: 40_000,
        }),
        getUsageSettlementState: () => ({
          pendingCount: 1,
          reconcilePendingCount: 0,
          dueCount: 0,
          nextAttemptAt: 25_000,
        }),
        flushPendingEgressReports: vi.fn(async () => undefined),
        flushPendingSettleReports: vi.fn(async () => undefined),
        setTimeoutFn,
        clearTimeoutFn,
      });

      await runtime.kick();

      expect(setTimeoutFn).toHaveBeenCalledWith(expect.any(Function), 15_000);
      runtime.stop();
      expect(clearTimeoutFn).toHaveBeenCalledWith(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not schedule a wake-up after stop while state read is in flight', async () => {
    let resolveEgressState: (state: {
      pendingCount: number;
      reconcilePendingCount: number;
      dueCount: number;
      nextAttemptAt?: number;
    }) => void = () => {
      throw new Error('egress state resolver was not registered');
    };
    const setTimeoutFn = vi.fn(
      (_handler: () => void, _timeout: number) =>
        1 as unknown as ReturnType<typeof setTimeout>
    );
    let egressReadCount = 0;
    const retryState = {
      pendingCount: 1,
      reconcilePendingCount: 0,
      dueCount: 0,
      nextAttemptAt: Date.now() + 10_000,
    };
    const runtime = createAiOutboxRetryRuntime({
      getEgressReportState: () => {
        egressReadCount += 1;
        if (egressReadCount > 1) {
          return retryState;
        }
        return new Promise(resolve => {
          resolveEgressState = resolve;
        });
      },
      getUsageSettlementState: () => ({
        pendingCount: 0,
        reconcilePendingCount: 0,
        dueCount: 0,
      }),
      flushPendingEgressReports: vi.fn(async () => undefined),
      flushPendingSettleReports: vi.fn(async () => undefined),
      setTimeoutFn,
      clearTimeoutFn: vi.fn(),
    });

    const kickPromise = runtime.kick();
    runtime.stop();
    resolveEgressState(retryState);
    await kickPromise;

    expect(setTimeoutFn).not.toHaveBeenCalled();
  });
});
