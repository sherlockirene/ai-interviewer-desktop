// Edge-guard and telemetry tests for STT refine patch flow.
import { describe, expect, it, vi } from 'vitest';
import {
  baseChunk,
  cloudTrackInstanceMock,
  createSession,
  createTestSttBatchController as createSttBatchController,
  createTestSttRoute,
  refineQueueFactoryMock,
  setupSttBatchControllerTestEnv,
} from '../testkit/batchController.testkit';
describe('createSttBatchController refine patch edge and telemetry', () => {
  setupSttBatchControllerTestEnv();

  it('skips refine patch on right-edge protection window', async () => {
    const { session, emitChunk } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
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
    // Start the controller so isListening becomes true and chunks are processed
    await controller.start();

    // Emit a chunk so timelineCursorMs advances beyond the default
    // rightEdgeProtectionSec (3s). Without enough cursor, the guard
    // condition (cursorMs > protectionMs) won't trigger.
    emitChunk({
      ...baseChunk,
      data: new Int16Array(160_000),
    });

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: { timelineEndMs?: number },
            patch: {
              kind: 'replace' | 'drop';
              startMs: number;
              endMs: number;
              samples?: Int16Array;
            }
          ) => void;
        }
      | undefined;
    if (!refineQueueOptions) {
      throw new Error('Refine queue options not captured');
    }
    refineQueueOptions.applyPatch(
      {
        timelineEndMs: 9_700,
      },
      {
        kind: 'replace',
        startMs: 100,
        endMs: 200,
        samples: new Int16Array([1, 2, 3]),
      }
    );

    expect(cloudTrackInstanceMock.replaceRange).not.toHaveBeenCalled();
    expect(cloudTrackInstanceMock.dropRange).not.toHaveBeenCalled();
  });

  it('uses configured right-edge protection seconds for refine patch gating', async () => {
    const { session, emitChunk } = createSession();
    const controller = createSttBatchController({
      session: session as any,
      eventHandlers: {
        emitPartial: vi.fn(),
        emitFinal: vi.fn(),
        emitError: vi.fn(),
        emitLevel: vi.fn(),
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
    await controller.start({
      sttTuningConfig: {
        rightEdgeProtectionSec: 0.2,
      },
    });
    emitChunk({
      ...baseChunk,
      data: new Int16Array(160_000),
    });
    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: { id: string; timelineEndMs?: number },
            patch: {
              kind: 'replace';
              startMs: number;
              endMs: number;
              samples: Int16Array;
            }
          ) => void;
        }
      | undefined;
    if (!refineQueueOptions) {
      throw new Error('Refine queue options not captured');
    }

    refineQueueOptions.applyPatch(
      {
        id: 'task-a',
        timelineEndMs: 9_500,
      },
      {
        kind: 'replace',
        startMs: 100,
        endMs: 200,
        samples: new Int16Array([1, 2]),
      }
    );

    expect(cloudTrackInstanceMock.replaceRange).toHaveBeenCalled();
  });

  it('uses tuning patchHighlightMs to control patched-state visibility', async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-03-08T00:00:00.000Z'));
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
      await controller.start({
        sttTuningConfig: {
          patchHighlightMs: 150,
        },
      });
      const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
        | {
            applyPatch: (
              task: { id: string; timelineEndMs?: number },
              patch: {
                kind: 'replace';
                startMs: number;
                endMs: number;
                samples: Int16Array;
              }
            ) => void;
          }
        | undefined;
      if (!refineQueueOptions) {
        throw new Error('Refine queue options not captured');
      }
      refineQueueOptions.applyPatch(
        {
          id: 'task-b',
        },
        {
          kind: 'replace',
          startMs: 100,
          endMs: 300,
          samples: new Int16Array([1, 2]),
        }
      );

      emitChunk(baseChunk);
      expect(emitLevel).toHaveBeenLastCalledWith(
        expect.objectContaining({
          refine: expect.objectContaining({
            state: 'patched',
          }),
        })
      );
      vi.setSystemTime(new Date('2026-03-08T00:00:00.300Z'));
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

  it('advances cloud track version when refine patch mutates cloud range', async () => {
    const { session, emitChunk } = createSession();
    const emitLevel = vi.fn();
    cloudTrackInstanceMock.replaceRange.mockReturnValue(true);
    cloudTrackInstanceMock.dropRange.mockReturnValue(true);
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
    await controller.start({
      sttTuningConfig: {
        rightEdgeProtectionSec: 0.2,
      },
    });
    emitChunk({
      ...baseChunk,
      data: new Int16Array(160_000),
    });
    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: { id: string; timelineEndMs?: number },
            patch:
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
          ) => void;
        }
      | undefined;
    if (!refineQueueOptions) {
      throw new Error('Refine queue options not captured');
    }

    refineQueueOptions.applyPatch(
      {
        id: 'task-c',
        timelineEndMs: 9_500,
      },
      {
        kind: 'replace',
        startMs: 100,
        endMs: 200,
        samples: new Int16Array([1, 2, 3]),
      }
    );

    const lastTelemetry = emitLevel.mock.calls[emitLevel.mock.calls.length - 1]?.[0] as
      | { cloudTrackVersion?: number }
      | undefined;
    expect(lastTelemetry?.cloudTrackVersion ?? 0).toBeGreaterThanOrEqual(1);
  });
});
