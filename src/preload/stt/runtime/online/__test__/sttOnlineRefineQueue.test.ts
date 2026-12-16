import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createSttOnlineRefineQueue,
  type SttOnlineRefineTask,
} from '../refineQueue';

const createTask = (
  id: string,
  startMs = 0,
  endMs = 200
): SttOnlineRefineTask => {
  return {
    id,
    startMs,
    endMs,
    samples: new Int16Array([100, 200, 300]),
  };
};

afterEach(() => {
  vi.useRealTimers();
});

describe('refineQueue', () => {
  it('processes tasks sequentially and applies analyzer patches', async () => {
    const calls: string[] = [];
    const applied: string[] = [];
    const queue = createSttOnlineRefineQueue({
      timeoutMs: 50,
      maxPending: 8,
      analyze: async task => {
        calls.push(task.id);
        return {
          kind: 'replace',
          startMs: task.startMs,
          endMs: task.endMs,
          samples: task.samples,
        };
      },
      applyPatch: (task, patch) => {
        applied.push(`${task.id}:${patch.kind}`);
      },
    });

    queue.enqueue(createTask('a'));
    queue.enqueue(createTask('b'));
    await queue.drain();

    expect(calls).toEqual(['a', 'b']);
    expect(applied).toEqual(['a:replace', 'b:replace']);
    expect(queue.getStats()).toEqual(
      expect.objectContaining({
        pending: 0,
        processed: 2,
        dropped: 0,
      })
    );
  });

  it('falls back to noop patch on timeout', async () => {
    vi.useFakeTimers();
    const applied: Array<{ id: string; kind: string; reason?: string }> = [];
    const queue = createSttOnlineRefineQueue({
      timeoutMs: 30,
      maxPending: 8,
      analyze: () => new Promise(() => undefined),
      applyPatch: (task, patch) => {
        applied.push({
          id: task.id,
          kind: patch.kind,
          reason: patch.kind === 'noop' ? patch.reason : undefined,
        });
      },
    });

    queue.enqueue(createTask('timeout'));
    await vi.advanceTimersByTimeAsync(50);
    await queue.drain();

    expect(applied).toEqual([
      {
        id: 'timeout',
        kind: 'noop',
        reason: 'timeout',
      },
    ]);
    expect(queue.getStats()).toEqual(
      expect.objectContaining({
        timeouts: 1,
      })
    );
  });

  it('drops oldest pending task when backpressure limit is reached', async () => {
    const applied: string[] = [];
    const queue = createSttOnlineRefineQueue({
      timeoutMs: 50,
      maxPending: 1,
      analyze: async task => {
        await Promise.resolve();
        return {
          kind: 'replace',
          startMs: task.startMs,
          endMs: task.endMs,
          samples: task.samples,
        };
      },
      applyPatch: task => {
        applied.push(task.id);
      },
    });

    queue.enqueue(createTask('a'));
    queue.enqueue(createTask('b'));
    queue.enqueue(createTask('c'));
    await queue.drain();

    expect(applied).toEqual(['a', 'c']);
    expect(queue.getStats()).toEqual(
      expect.objectContaining({
        dropped: 1,
      })
    );
  });

  it('processes high-volume queue without repeated shift operations', async () => {
    const originalShift = Array.prototype.shift;
    let taskShiftCalls = 0;
    Array.prototype.shift = function patchedShift() {
      const first = this[0];
      if (
        first &&
        typeof first === 'object' &&
        'id' in (first as Record<string, unknown>) &&
        'samples' in (first as Record<string, unknown>) &&
        (first as { samples?: unknown }).samples instanceof Int16Array
      ) {
        taskShiftCalls += 1;
      }
      return originalShift.call(this);
    };

    try {
      const applied: string[] = [];
      const queue = createSttOnlineRefineQueue({
        timeoutMs: 50,
        maxPending: 256,
        analyze: async task => {
          return {
            kind: 'replace',
            startMs: task.startMs,
            endMs: task.endMs,
            samples: task.samples,
          };
        },
        applyPatch: task => {
          applied.push(task.id);
        },
      });

      for (let index = 0; index < 120; index += 1) {
        queue.enqueue(createTask(`task-${index}`));
      }
      await queue.drain();

      expect(applied.length).toBe(120);
      expect(taskShiftCalls).toBe(0);
    } finally {
      Array.prototype.shift = originalShift;
    }
  });

  it('clears pending queue and aborts running task without applying stale patch', async () => {
    vi.useFakeTimers();
    const applied: string[] = [];
    const queue = createSttOnlineRefineQueue({
      timeoutMs: 500,
      maxPending: 8,
      analyze: (task, signal) =>
        new Promise(resolve => {
          setTimeout(() => {
            if (signal.aborted) {
              return;
            }
            resolve({
              kind: 'replace',
              startMs: task.startMs,
              endMs: task.endMs,
              samples: task.samples,
            });
          }, 200);
        }),
      applyPatch: task => {
        applied.push(task.id);
      },
    });

    queue.enqueue(createTask('running'));
    queue.enqueue(createTask('pending-a'));
    queue.enqueue(createTask('pending-b'));
    queue.clear({ abortRunning: true });
    await vi.advanceTimersByTimeAsync(800);
    await queue.drain();

    expect(applied).toEqual([]);
    expect(queue.getStats().pending).toBe(0);
  });
});
