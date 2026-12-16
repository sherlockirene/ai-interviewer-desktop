// Timer runtime for waking deferred AI outbox retries when backoff expires.

type OutboxRetryState = {
  pendingCount: number;
  reconcilePendingCount: number;
  dueCount: number;
  nextAttemptAt?: number;
};

type MaybePromise<T> = T | Promise<T>;
type TimerHandle = ReturnType<typeof setTimeout>;

type OutboxRetryRuntimeOptions = {
  getEgressReportState: () => MaybePromise<OutboxRetryState>;
  getUsageCancelState?: () => MaybePromise<OutboxRetryState>;
  getUsageSettlementState: () => MaybePromise<OutboxRetryState>;
  flushPendingEgressReports: () => Promise<void>;
  flushPendingCancelReports?: () => Promise<void>;
  flushPendingSettleReports: () => Promise<void>;
  onEgressReportStateChange?: (listener: () => void) => () => void;
  onUsageCancelStateChange?: (listener: () => void) => () => void;
  onUsageSettlementStateChange?: (listener: () => void) => () => void;
  setTimeoutFn?: (handler: () => void, timeout: number) => TimerHandle;
  clearTimeoutFn?: (handle: TimerHandle) => void;
};

const resolveNextAttemptAt = (
  egressState: OutboxRetryState,
  cancelState: OutboxRetryState,
  settlementState: OutboxRetryState
): number | undefined => {
  const candidates = [
    egressState.nextAttemptAt,
    cancelState.nextAttemptAt,
    settlementState.nextAttemptAt,
  ].filter((value): value is number => typeof value === 'number');
  if (candidates.length === 0) {
    return undefined;
  }
  return Math.min(...candidates);
};

export const createAiOutboxRetryRuntime = (
  options: OutboxRetryRuntimeOptions
) => {
  const setTimeoutFn = options.setTimeoutFn ?? setTimeout;
  const clearTimeoutFn = options.clearTimeoutFn ?? clearTimeout;
  let retryTimer: TimerHandle | null = null;
  /** 中文：定时器调度代次；新的唤醒或停止使旧异步读取失效。 */
  let retryScheduleGeneration = 0;
  let flushInFlight: Promise<void> | null = null;
  let stopped = false;
  const subscriptions: Array<() => void> = [];

  const clearRetryTimer = (): void => {
    retryScheduleGeneration += 1;
    if (!retryTimer) {
      return;
    }
    clearTimeoutFn(retryTimer);
    retryTimer = null;
  };

  const readStates = async (): Promise<{
    egressState: OutboxRetryState;
    cancelState: OutboxRetryState;
    settlementState: OutboxRetryState;
  }> => ({
    egressState: await options.getEgressReportState(),
    cancelState: (await options.getUsageCancelState?.()) ?? {
      pendingCount: 0,
      reconcilePendingCount: 0,
      dueCount: 0,
    },
    settlementState: await options.getUsageSettlementState(),
  });

  const scheduleNext = async (): Promise<void> => {
    clearRetryTimer();
    /** 中文：只有本轮读取仍拥有调度权时，才能安装下一次重试定时器。 */
    const generation = retryScheduleGeneration;
    if (stopped) {
      return;
    }
    const { egressState, cancelState, settlementState } = await readStates();
    if (stopped || generation !== retryScheduleGeneration) {
      return;
    }
    const hasDueItems =
      egressState.dueCount > 0 ||
      cancelState.dueCount > 0 ||
      settlementState.dueCount > 0;
    const nextAttemptAt = resolveNextAttemptAt(
      egressState,
      cancelState,
      settlementState
    );
    if (!hasDueItems && typeof nextAttemptAt !== 'number') {
      return;
    }
    const delayMs = hasDueItems
      ? 1_000
      : Math.max(0, Number(nextAttemptAt) - Date.now());
    retryTimer = setTimeoutFn(() => {
      retryTimer = null;
      void kick();
    }, delayMs);
  };

  const flushDue = async (): Promise<void> => {
    const flushLane = async (
      flushPendingReports: (() => Promise<void>) | undefined
    ): Promise<void> => {
      try {
        await flushPendingReports?.();
      } catch {
        // One outbox lane must not starve the others; each lane owns its
        // retry state and will be scheduled again by its backoff metadata.
      }
    };

    await flushLane(options.flushPendingEgressReports);
    await flushLane(options.flushPendingCancelReports);
    await flushLane(options.flushPendingSettleReports);
  };

  function kick(): Promise<void> {
    clearRetryTimer();
    /** 中文：停止或更新唤醒后，旧入口读取不得覆盖新的重试安排。 */
    const generation = retryScheduleGeneration;
    if (stopped) {
      return Promise.resolve();
    }
    return readStates().then(
      ({ egressState, cancelState, settlementState }) => {
        if (stopped || generation !== retryScheduleGeneration) {
          return;
        }
        const hasDueItems =
          egressState.dueCount > 0 ||
          cancelState.dueCount > 0 ||
          settlementState.dueCount > 0;
        if (!hasDueItems) {
          return scheduleNext();
        }
        if (flushInFlight) {
          return flushInFlight;
        }
        flushInFlight = flushDue()
          .catch(() => undefined)
          .finally(() => {
            flushInFlight = null;
            void scheduleNext();
          });
        return flushInFlight;
      }
    );
  }

  const handleStateChange = (): void => {
    void kick();
  };

  const start = (): void => {
    stopped = false;
    subscriptions.push(
      options.onEgressReportStateChange?.(handleStateChange) ??
        (() => undefined),
      options.onUsageCancelStateChange?.(handleStateChange) ??
        (() => undefined),
      options.onUsageSettlementStateChange?.(handleStateChange) ??
        (() => undefined)
    );
    void kick();
  };

  const stop = (): void => {
    stopped = true;
    clearRetryTimer();
    for (const unsubscribe of subscriptions.splice(0)) {
      unsubscribe();
    }
  };

  return {
    kick,
    start,
    stop,
  };
};
