import { describe, expect, it, vi } from 'vitest';
import {
  baseChunk,
  createSession,
  createTestSttBatchController as createSttBatchController,
  createTestSttRoute,
  refineQueueFactoryMock,
  refineQueueInstanceMock,
  setupSttBatchControllerTestEnv,
} from '../testkit/batchController.testkit';
describe('createSttBatchController refine telemetry', () => {
  setupSttBatchControllerTestEnv();

  it('emits refine running state from queue stats in level telemetry', async () => {
    const { session, emitChunk } = createSession();
    const emitLevel = vi.fn();
    refineQueueInstanceMock.getStats.mockReturnValueOnce({
      pending: 2,
      processed: 5,
      dropped: 0,
      failed: 0,
      timeouts: 0,
    });
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));

    await controller.start();
    emitChunk(baseChunk);

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        refine: expect.objectContaining({
          state: 'running',
        }),
      })
    );
  });

  it('keeps refine running state visible briefly after queue drains', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-08T00:00:00.000Z'));
    try {
      const { session, emitChunk } = createSession();
      const emitLevel = vi.fn();
      refineQueueInstanceMock.getStats
        .mockReturnValueOnce({
          pending: 1,
          processed: 0,
          dropped: 0,
          failed: 0,
          timeouts: 0,
        })
        .mockReturnValue({
          pending: 0,
          processed: 1,
          dropped: 0,
          failed: 0,
          timeouts: 0,
        });
      const controller = createSttBatchController({
        session: session as any,
        eventHandlers: {
          emitPartial: vi.fn(),
          emitFinal: vi.fn(),
          emitError: vi.fn(),
          emitLevel,
          handlePartial: vi.fn(),
          handleFinal: vi.fn(),
          handleError: vi.fn(),
          handleLevel: vi.fn(),
        },
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      });
      controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
      await controller.start();

      emitChunk(baseChunk);
      expect(emitLevel).toHaveBeenLastCalledWith(
        expect.objectContaining({
          refine: expect.objectContaining({
            state: 'running',
          }),
        })
      );

      vi.setSystemTime(new Date('2026-03-08T00:00:00.300Z'));
      emitChunk(baseChunk);
      expect(emitLevel).toHaveBeenLastCalledWith(
        expect.objectContaining({
          refine: expect.objectContaining({
            state: 'running',
          }),
        })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not keep refine degraded state forever after a transient timeout', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-08T00:00:00.000Z'));
    try {
      const { session, emitChunk } = createSession();
      const emitLevel = vi.fn();
      const controller = createSttBatchController({
        session: session as any,
        eventHandlers: {
          emitPartial: vi.fn(),
          emitFinal: vi.fn(),
          emitError: vi.fn(),
          emitLevel,
          handlePartial: vi.fn(),
          handleFinal: vi.fn(),
          handleError: vi.fn(),
          handleLevel: vi.fn(),
        },
        reserveApiBaseUrl: 'http://localhost:8787',
        reserveAmount: 1,
        reserveExpiresInSeconds: 300,
      });
      controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
      await controller.start();
      const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
        | {
            applyPatch: (
              task: { timelineEndMs?: number },
              patch: { kind: 'noop'; reason?: 'timeout' | 'analyze_failed' | 'no_output' }
            ) => void;
          }
        | undefined;
      if (!refineQueueOptions) {
        throw new Error('Refine queue options not captured');
      }

      refineQueueOptions.applyPatch({}, { kind: 'noop', reason: 'timeout' });
      emitChunk(baseChunk);
      expect(emitLevel).toHaveBeenLastCalledWith(
        expect.objectContaining({
          refine: expect.objectContaining({
            state: 'degraded',
          }),
        })
      );

      vi.setSystemTime(new Date('2026-03-08T00:00:03.000Z'));
      emitChunk(baseChunk);
      expect(emitLevel).toHaveBeenLastCalledWith(
        expect.objectContaining({
          refine: expect.objectContaining({
            state: 'idle',
          }),
        })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('emits refine patched telemetry immediately after patch apply without waiting next chunk', async () => {
    const { session } = createSession();
    const emitLevel = vi.fn();
      const controller = createSttBatchController({
        session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    await controller.start();

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: {
              id?: string;
              startMs?: number;
              endMs?: number;
              samples?: Int16Array;
              timelineEndMs?: number;
            },
            patch:
              | { kind: 'replace'; startMs: number; endMs: number; samples: Int16Array }
              | { kind: 'drop'; startMs: number; endMs: number }
              | { kind: 'noop'; reason?: 'timeout' | 'analyze_failed' | 'no_output' }
          ) => void;
        }
      | undefined;
    if (!refineQueueOptions) {
      throw new Error('Refine queue options not captured');
    }

    refineQueueOptions.applyPatch(
      {
        id: 'seg-1',
        startMs: 1_000,
        endMs: 1_500,
        samples: new Int16Array([0, 1, 2]),
      },
      {
        kind: 'replace',
        startMs: 1_000,
        endMs: 1_500,
        samples: new Int16Array([1, 2, 3]),
      }
    );

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        refine: expect.objectContaining({
          state: 'patched',
          patch: expect.objectContaining({
            kind: 'unchanged',
            startMs: 1_000,
            endMs: 1_500,
          }),
        }),
      })
    );
  });

  it('emits unchanged patch kind when refine replace keeps identical pcm samples', async () => {
    const { session } = createSession();
    const emitLevel = vi.fn();
      const controller = createSttBatchController({
        session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    await controller.start();

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: {
              id: string;
              startMs: number;
              endMs: number;
              samples: Int16Array;
              timelineEndMs?: number;
            },
            patch:
              | { kind: 'replace'; startMs: number; endMs: number; samples: Int16Array }
              | { kind: 'drop'; startMs: number; endMs: number }
              | { kind: 'noop'; reason?: 'timeout' | 'analyze_failed' | 'no_output' }
          ) => void;
        }
      | undefined;
    if (!refineQueueOptions) {
      throw new Error('Refine queue options not captured');
    }

    refineQueueOptions.applyPatch(
      {
        id: 'seg-1',
        startMs: 1_000,
        endMs: 1_500,
        samples: new Int16Array([7, 8, 9, 10]),
      },
      {
        kind: 'replace',
        startMs: 1_000,
        endMs: 1_500,
        samples: new Int16Array([7, 8, 9, 10]),
      }
    );

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        refine: expect.objectContaining({
          state: 'patched',
          patch: expect.objectContaining({
            kind: 'unchanged',
            startMs: 1_000,
            endMs: 1_500,
          }),
        }),
      })
    );
  });

  it('emits drop patch kind when refine replace shrinks duration significantly', async () => {
    const { session } = createSession();
    const emitLevel = vi.fn();
      const controller = createSttBatchController({
        session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel,
        handlePartial: vi.fn(),
        handleFinal: vi.fn(),
        handleError: vi.fn(),
        handleLevel: vi.fn(),
      },
      reserveApiBaseUrl: 'http://localhost:8787',
      reserveAmount: 1,
      reserveExpiresInSeconds: 300,
    });
    controller.setExecutionRoute?.(createTestSttRoute('tencent-asr'));
    await controller.start();

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: {
              id: string;
              startMs: number;
              endMs: number;
              samples: Int16Array;
              timelineEndMs?: number;
            },
            patch:
              | { kind: 'replace'; startMs: number; endMs: number; samples: Int16Array }
              | { kind: 'drop'; startMs: number; endMs: number }
              | { kind: 'noop'; reason?: 'timeout' | 'analyze_failed' | 'no_output' }
          ) => void;
        }
      | undefined;
    if (!refineQueueOptions) {
      throw new Error('Refine queue options not captured');
    }

    refineQueueOptions.applyPatch(
      {
        id: 'seg-1',
        startMs: 2_000,
        endMs: 3_000,
        samples: new Int16Array(16_000),
      },
      {
        kind: 'replace',
        startMs: 2_000,
        endMs: 3_000,
        samples: new Int16Array(800),
      }
    );

    expect(emitLevel).toHaveBeenCalledWith(
      expect.objectContaining({
        refine: expect.objectContaining({
          state: 'patched',
          patch: expect.objectContaining({
            kind: 'drop',
            startMs: 2_000,
            endMs: 3_000,
          }),
        }),
      })
    );
  });
});
