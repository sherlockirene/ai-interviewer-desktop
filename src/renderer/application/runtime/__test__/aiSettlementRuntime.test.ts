// Unit tests for AI settlement runtime notification bootstrap.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const notifyMock = vi.fn();
const dismissByDedupeKeyMock = vi.fn();
const onUsageSettlementStateChangeMock = vi.fn();
const onEgressReportStateChangeMock = vi.fn();
const getWindowLoggerMock = vi.fn(() => ({
  warn: vi.fn(),
}));

vi.mock('../bootstrap/notificationRuntime', () => ({
  getNotificationRuntime: () => ({
    center: {
      notify: (...args: unknown[]) => notifyMock(...args),
      dismissByDedupeKey: (...args: unknown[]) =>
        dismissByDedupeKeyMock(...args),
    },
  }),
}));

vi.mock('../factories/runtimeHelpers', () => ({
  getWindowLogger: () => getWindowLoggerMock(),
}));

describe('aiSettlementRuntime', () => {
  beforeEach(async () => {
    notifyMock.mockReset();
    dismissByDedupeKeyMock.mockReset();
    onUsageSettlementStateChangeMock.mockReset();
    onEgressReportStateChangeMock.mockReset();
    getWindowLoggerMock.mockClear();
    const module = await import('../bootstrap/aiSettlementRuntime');
    module.resetAiSettlementRuntimeForStories();
    const globalWindow = (globalThis as { window?: { App?: unknown } }).window;
    if (globalWindow) {
      globalWindow.App = undefined;
    }
  });

  it('emits a reconcile pending notification when pending items exist', async () => {
    (globalThis as { window?: { App?: unknown } }).window = {
      App: {
        ai: {
          getUsageSettlementState: async () => ({
            pendingCount: 0,
            reconcilePendingCount: 2,
          }),
          onUsageSettlementStateChange: onUsageSettlementStateChangeMock,
        },
      },
    };
    const module = await import('../bootstrap/aiSettlementRuntime');

    await module.checkAiSettlementRuntime();

    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({
      code: 'usage_reconcile_pending',
      reason: 'usage_reconcile_pending',
    });
  });

  it('emits an egress reconcile pending notification when egress reports need reconciliation', async () => {
    (globalThis as { window?: { App?: unknown } }).window = {
      App: {
        ai: {
          getUsageSettlementState: async () => ({
            pendingCount: 0,
            reconcilePendingCount: 0,
            dueCount: 0,
          }),
          getEgressReportState: async () => ({
            pendingCount: 0,
            reconcilePendingCount: 1,
            dueCount: 0,
          }),
          onUsageSettlementStateChange: onUsageSettlementStateChangeMock,
          onEgressReportStateChange: onEgressReportStateChangeMock,
        },
      },
    };
    const module = await import('../bootstrap/aiSettlementRuntime');

    await module.checkAiSettlementRuntime();

    expect(notifyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'egress_report_reconcile_pending',
        reason: 'egress_report_reconcile_pending',
      })
    );
  });

  it('does nothing when no reconcile pending items exist', async () => {
    (globalThis as { window?: { App?: unknown } }).window = {
      App: {
        ai: {
          getUsageSettlementState: async () => ({
            pendingCount: 1,
            reconcilePendingCount: 0,
            dueCount: 1,
          }),
          getEgressReportState: async () => ({
            pendingCount: 0,
            reconcilePendingCount: 0,
            dueCount: 0,
          }),
          onUsageSettlementStateChange: onUsageSettlementStateChangeMock,
          onEgressReportStateChange: onEgressReportStateChangeMock,
        },
      },
    };
    const module = await import('../bootstrap/aiSettlementRuntime');

    await module.checkAiSettlementRuntime();

    expect(notifyMock).not.toHaveBeenCalled();
    expect(dismissByDedupeKeyMock).toHaveBeenCalledWith(
      'ai:usage_reconcile_pending'
    );
  });

  it('emits a recovered notification when reconcile pending clears', async () => {
    const getUsageSettlementStateMock = vi
      .fn()
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 1,
      })
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 0,
      });
    (globalThis as { window?: { App?: unknown } }).window = {
      App: {
        ai: {
          getUsageSettlementState: getUsageSettlementStateMock,
          onUsageSettlementStateChange: onUsageSettlementStateChangeMock,
        },
      },
    };
    const module = await import('../bootstrap/aiSettlementRuntime');

    await module.checkAiSettlementRuntime();
    await module.checkAiSettlementRuntime();

    expect(notifyMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        code: 'usage_reconcile_pending',
      })
    );
    expect(notifyMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        code: 'usage_reconcile_recovered',
      })
    );
  });

  it('suppresses repeated recovered notifications within the cooldown window', async () => {
    const nowSpy = vi
      .spyOn(Date, 'now')
      .mockReturnValueOnce(1_000)
      .mockReturnValueOnce(5_000);
    const getUsageSettlementStateMock = vi
      .fn()
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 1,
      })
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 0,
      })
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 2,
      })
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 0,
      });
    (globalThis as { window?: { App?: unknown } }).window = {
      App: {
        ai: {
          getUsageSettlementState: getUsageSettlementStateMock,
          onUsageSettlementStateChange: onUsageSettlementStateChangeMock,
        },
      },
    };
    const module = await import('../bootstrap/aiSettlementRuntime');

    await module.checkAiSettlementRuntime();
    await module.checkAiSettlementRuntime();
    await module.checkAiSettlementRuntime();
    await module.checkAiSettlementRuntime();

    const recoveredNotifications = notifyMock.mock.calls.filter(
      ([input]) =>
        (input as { code?: string } | undefined)?.code ===
        'usage_reconcile_recovered'
    );

    expect(recoveredNotifications).toHaveLength(1);
    nowSpy.mockRestore();
  });

  it('re-checks settlement state when auth becomes authenticated', async () => {
    const listeners: Array<
      (state: { session: { status: string } }) => void
    > = [];
    (globalThis as { window?: { App?: unknown } }).window = {
      App: {
        ai: {
          getUsageSettlementState: vi
            .fn()
            .mockResolvedValueOnce({
              pendingCount: 0,
              reconcilePendingCount: 0,
            })
            .mockResolvedValueOnce({
              pendingCount: 1,
              reconcilePendingCount: 1,
            }),
          onUsageSettlementStateChange: onUsageSettlementStateChangeMock,
        },
      },
    };
    const authService = {
      subscribe: (
        listener: (state: { session: { status: string } }) => void
      ): (() => void) => {
        listeners.push(listener);
        listener({ session: { status: 'anonymous' } });
        return () => undefined;
      },
    };
    const module = await import('../bootstrap/aiSettlementRuntime');

    module.startAiSettlementRuntime(
      authService as Parameters<typeof module.startAiSettlementRuntime>[0]
    );
    await vi.waitFor(() => {
      expect(dismissByDedupeKeyMock).toHaveBeenCalledWith(
        'ai:usage_reconcile_pending'
      );
    });

    listeners[0]?.({ session: { status: 'authenticated' } });

    await vi.waitFor(() => {
      expect(notifyMock).toHaveBeenCalledTimes(1);
    });
    expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({
      code: 'usage_reconcile_pending',
    });
  });

  it('re-checks settlement state when outbox status changes', async () => {
    type UsageSettlementStateListener = (snapshot: {
      pendingCount: number;
      reconcilePendingCount: number;
    }) => void;
    const getUsageSettlementStateMock = vi
      .fn()
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 0,
      })
      .mockResolvedValueOnce({
        pendingCount: 0,
        reconcilePendingCount: 1,
      });
    onUsageSettlementStateChangeMock.mockImplementation(listener => {
      return () => undefined;
    });
    (globalThis as { window?: { App?: unknown } }).window = {
      App: {
        ai: {
          getUsageSettlementState: getUsageSettlementStateMock,
          onUsageSettlementStateChange: onUsageSettlementStateChangeMock,
        },
      },
    };
    const authService = {
      subscribe: (
        listener: (state: { session: { status: string } }) => void
      ): (() => void) => {
        listener({ session: { status: 'authenticated' } });
        return () => undefined;
      },
    };
    const module = await import('../bootstrap/aiSettlementRuntime');

    module.startAiSettlementRuntime(
      authService as Parameters<typeof module.startAiSettlementRuntime>[0]
    );
    await vi.waitFor(() => {
      expect(getUsageSettlementStateMock).toHaveBeenCalledTimes(1);
    });

    const registeredListener =
      onUsageSettlementStateChangeMock.mock.calls[0]?.[0] as
        | UsageSettlementStateListener
        | undefined;
    if (!registeredListener) {
      throw new Error('expected settlement listener to be registered');
    }
    registeredListener({
      pendingCount: 0,
      reconcilePendingCount: 1,
    });

    await vi.waitFor(() => {
      expect(getUsageSettlementStateMock).toHaveBeenCalledTimes(2);
    });
    expect(notifyMock).toHaveBeenCalledWith(
      expect.objectContaining({
        code: 'usage_reconcile_pending',
      })
    );
  });
});
