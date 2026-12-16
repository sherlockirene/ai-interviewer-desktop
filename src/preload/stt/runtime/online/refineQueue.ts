// Async refine queue for online STT segment correction with timeout fallback.
export type SttOnlineRefineTask = {
  id: string;
  startMs: number;
  endMs: number;
  timelineEndMs?: number;
  samples: Int16Array;
};

export type SttOnlineRefinePatch =
  | {
      kind: 'replace';
      startMs: number;
      endMs: number;
      samples: Int16Array;
    }
  | {
      kind: 'drop';
      startMs: number;
      endMs: number;
    }
  | {
      kind: 'noop';
      reason?: 'timeout' | 'analyze_failed' | 'no_output';
    };

type SttOnlineRefineQueueOptions = {
  timeoutMs: number;
  maxPending: number;
  analyze: (
    task: SttOnlineRefineTask,
    signal: AbortSignal
  ) => Promise<SttOnlineRefinePatch>;
  applyPatch: (task: SttOnlineRefineTask, patch: SttOnlineRefinePatch) => void;
};

type SttOnlineRefineQueueClearOptions = {
  abortRunning?: boolean;
};

type SttOnlineRefineQueueStats = {
  pending: number;
  processed: number;
  dropped: number;
  failed: number;
  timeouts: number;
};

export const createSttOnlineRefineQueue = (
  options: SttOnlineRefineQueueOptions
) => {
  const timeoutMs = Math.max(1, Math.floor(options.timeoutMs));
  const maxPending = Math.max(1, Math.floor(options.maxPending));
  const pending: SttOnlineRefineTask[] = [];
  let pendingHead = 0;
  const idleWaiters: Array<() => void> = [];
  const stats = {
    processed: 0,
    dropped: 0,
    failed: 0,
    timeouts: 0,
  };
  let running = false;
  let runningController: AbortController | null = null;
  let generation = 0;

  const getPendingSize = (): number => {
    return pending.length - pendingHead;
  };

  const compactPending = (): void => {
    if (pendingHead <= 0) {
      return;
    }
    if (pendingHead < 64 && pendingHead * 2 < pending.length) {
      return;
    }
    pending.splice(0, pendingHead);
    pendingHead = 0;
  };

  const dequeuePending = (): SttOnlineRefineTask | undefined => {
    if (pendingHead >= pending.length) {
      pending.length = 0;
      pendingHead = 0;
      return undefined;
    }
    const task = pending[pendingHead];
    pendingHead += 1;
    compactPending();
    return task;
  };

  const dropOldestPending = (): boolean => {
    if (pendingHead >= pending.length) {
      pending.length = 0;
      pendingHead = 0;
      return false;
    }
    pendingHead += 1;
    compactPending();
    return true;
  };

  const clearPending = (): void => {
    pending.length = 0;
    pendingHead = 0;
  };

  const notifyIfIdle = () => {
    if (running || getPendingSize() > 0) {
      return;
    }
    for (const resolve of idleWaiters.splice(0)) {
      resolve();
    }
  };

  const processTask = async (task: SttOnlineRefineTask): Promise<void> => {
    const controller = new AbortController();
    runningController = controller;
    const taskGeneration = generation;
    let timeoutTriggered = false;
    let rejectTimeout: ((error: Error) => void) | null = null;
    const timeoutPromise = new Promise<SttOnlineRefinePatch>((_, reject) => {
      rejectTimeout = reject;
    });
    const timer = setTimeout(() => {
      timeoutTriggered = true;
      controller.abort();
      rejectTimeout?.(new Error('refine_timeout'));
    }, timeoutMs);
    try {
      const patch = await Promise.race([
        options.analyze(task, controller.signal),
        timeoutPromise,
      ]);
      if (taskGeneration === generation) {
        options.applyPatch(task, patch);
      }
    } catch {
      if (timeoutTriggered || controller.signal.aborted) {
        stats.timeouts += 1;
        if (taskGeneration === generation) {
          options.applyPatch(task, { kind: 'noop', reason: 'timeout' });
        }
      } else {
        stats.failed += 1;
        if (taskGeneration === generation) {
          options.applyPatch(task, { kind: 'noop', reason: 'analyze_failed' });
        }
      }
    } finally {
      clearTimeout(timer);
      stats.processed += 1;
      if (runningController === controller) {
        runningController = null;
      }
    }
  };

  const runNext = () => {
    if (running) {
      return;
    }
    const task = dequeuePending();
    if (!task) {
      notifyIfIdle();
      return;
    }
    running = true;
    void processTask(task).finally(() => {
      running = false;
      runNext();
    });
  };

  return {
    enqueue: (task: SttOnlineRefineTask): void => {
      while (getPendingSize() >= maxPending) {
        dropOldestPending();
        stats.dropped += 1;
      }
      pending.push(task);
      runNext();
    },
    drain: async (): Promise<void> => {
      if (!running && getPendingSize() === 0) {
        return;
      }
      await new Promise<void>(resolve => {
        idleWaiters.push(resolve);
      });
    },
    getStats: (): SttOnlineRefineQueueStats => {
      return {
        pending: getPendingSize(),
        processed: stats.processed,
        dropped: stats.dropped,
        failed: stats.failed,
        timeouts: stats.timeouts,
      };
    },
    clear: (options?: SttOnlineRefineQueueClearOptions): void => {
      clearPending();
      generation += 1;
      if (options?.abortRunning) {
        runningController?.abort();
      }
      notifyIfIdle();
    },
  };
};
