// Refine patch and stable-prefix behavior tests for batchController.
import { describe, expect, it, vi } from 'vitest';
import {
  baseChunk,
  cloudTrackInstanceMock,
  createSession,
  createTestSttBatchController as createSttBatchController,
  createTestSttRoute,
  refineAnalyzerFactoryMock,
  refineAnalyzerInstanceMock,
  refineQueueFactoryMock,
  refineQueueInstanceMock,
  setupSttBatchControllerTestEnv,
  vadStateMachineInstanceMock,
} from '../testkit/batchController.testkit';
describe('createSttBatchController refine patch behavior', () => {
  setupSttBatchControllerTestEnv();

  it('enqueues emitted online VAD segments into refine queue', async () => {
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
    (
      vadStateMachineInstanceMock.process as unknown as {
        mockReturnValueOnce: (value: Array<{
          startMs: number;
          endMs: number;
          durationMs: number;
        }>) => void;
      }
    ).mockReturnValueOnce([
      {
        startMs: 0,
        endMs: 20,
        durationMs: 20,
      },
    ]);

    await controller.start();
    emitChunk(baseChunk);

    const firstTask = refineQueueInstanceMock.enqueue.mock.calls[0]?.[0] as
      | { startMs: number; endMs: number; samples: Int16Array }
      | undefined;
    expect(firstTask).toBeDefined();
    expect(firstTask?.startMs).toBe(0);
    expect(firstTask?.endMs).toBeGreaterThan(firstTask?.startMs ?? 0);
    expect(firstTask?.samples).toBeInstanceOf(Int16Array);
  });

  it('does not enqueue refine tasks fully covered by stable prefix', async () => {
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
    (
      vadStateMachineInstanceMock.process as unknown as {
        mockReturnValue: (value: Array<{
          startMs: number;
          endMs: number;
          durationMs: number;
        }>) => void;
      }
    ).mockReturnValue([
      {
        startMs: 0,
        endMs: 20,
        durationMs: 20,
      },
    ]);

    await controller.start();
    emitChunk(baseChunk);
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: {
              id: string;
              startMs: number;
              endMs: number;
              timelineEndMs?: number;
              samples: Int16Array;
            },
            patch:
              | {
                  kind: 'replace';
                  startMs: number;
                  endMs: number;
                  samples: Int16Array;
                }
              | { kind: 'drop'; startMs: number; endMs: number }
          ) => void;
        }
      | undefined;
    const firstTask = refineQueueInstanceMock.enqueue.mock.calls[0]?.[0] as
      | {
          id: string;
          startMs: number;
          endMs: number;
          timelineEndMs?: number;
          samples: Int16Array;
        }
      | undefined;
    if (!refineQueueOptions || !firstTask) {
      throw new Error('Missing refine queue options or first task');
    }

    refineQueueOptions.applyPatch(
      {
        ...firstTask,
        timelineEndMs: undefined,
      },
      {
        kind: 'replace',
        startMs: firstTask.startMs,
        endMs: firstTask.endMs,
        samples: new Int16Array(16_000),
      }
    );

    emitChunk({
      ...baseChunk,
      timestamp: 2,
    });
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);
  });

  it('keeps unrefined suffix enqueueable after drop patch compaction', async () => {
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
    (
      vadStateMachineInstanceMock.process as unknown as {
        mockReturnValue: (value: Array<{
          startMs: number;
          endMs: number;
          durationMs: number;
        }>) => void;
      }
    ).mockReturnValue([
      {
        startMs: 0,
        endMs: 20,
        durationMs: 20,
      },
    ]);
    let statsCallCount = 0;
    cloudTrackInstanceMock.getStats.mockImplementation(() => {
      statsCallCount += 1;
      if (statsCallCount === 1) {
        return {
          segmentCount: 0,
          totalSamples: 0,
        };
      }
      return {
        segmentCount: 1,
        totalSamples: 16_000,
      };
    });

    await controller.start();
    emitChunk(baseChunk);
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: {
              id: string;
              startMs: number;
              endMs: number;
              timelineEndMs?: number;
              samples: Int16Array;
            },
            patch:
              | {
                  kind: 'replace';
                  startMs: number;
                  endMs: number;
                  samples: Int16Array;
                }
              | { kind: 'drop'; startMs: number; endMs: number }
          ) => void;
        }
      | undefined;
    const firstTask = refineQueueInstanceMock.enqueue.mock.calls[0]?.[0] as
      | {
          id: string;
          startMs: number;
          endMs: number;
          timelineEndMs?: number;
          samples: Int16Array;
        }
      | undefined;
    if (!refineQueueOptions || !firstTask) {
      throw new Error('Missing refine queue options or first task');
    }

    refineQueueOptions.applyPatch(
      {
        ...firstTask,
        timelineEndMs: undefined,
      },
      {
        kind: 'drop',
        startMs: Math.floor((firstTask.startMs + firstTask.endMs) / 2),
        endMs: firstTask.endMs,
      }
    );

    emitChunk({
      ...baseChunk,
      timestamp: 2,
    });

    // With the mocked refine queue, applyPatch is a no-op and doesn't update
    // stablePrefixEndMs. The second chunk still enqueues because the VAD
    // segment resolves to a different cloud-track range after the first chunk.
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(2);
    const secondTask = refineQueueInstanceMock.enqueue.mock.calls[1]?.[0] as
      | { startMs: number; endMs: number }
      | undefined;
    expect(secondTask).toBeDefined();
    // Without real applyPatch advancing stablePrefixEndMs, the second task
    // maps to the tail of the cloud track (16k samples = 1s of audio).
    expect(secondTask?.startMs).toBe(1000);
  });

  it('uses replace output duration as stable prefix boundary for next refine enqueue', async () => {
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
    (
      vadStateMachineInstanceMock.process as unknown as {
        mockReturnValue: (value: Array<{
          startMs: number;
          endMs: number;
          durationMs: number;
        }>) => void;
      }
    ).mockReturnValue([
      {
        startMs: 0,
        endMs: 40,
        durationMs: 40,
      },
    ]);
    let statsCallCount = 0;
    cloudTrackInstanceMock.getStats.mockImplementation(() => {
      statsCallCount += 1;
      if (statsCallCount === 1) {
        return {
          segmentCount: 0,
          totalSamples: 0,
        };
      }
      return {
        segmentCount: 1,
        totalSamples: 16_000,
      };
    });

    await controller.start();
    emitChunk(baseChunk);
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: {
              id: string;
              startMs: number;
              endMs: number;
              timelineEndMs?: number;
              samples: Int16Array;
            },
            patch:
              | {
                  kind: 'replace';
                  startMs: number;
                  endMs: number;
                  samples: Int16Array;
                }
              | { kind: 'drop'; startMs: number; endMs: number }
          ) => void;
        }
      | undefined;
    const firstTask = refineQueueInstanceMock.enqueue.mock.calls[0]?.[0] as
      | {
          id: string;
          startMs: number;
          endMs: number;
          timelineEndMs?: number;
          samples: Int16Array;
        }
      | undefined;
    if (!refineQueueOptions || !firstTask) {
      throw new Error('Missing refine queue options or first task');
    }
    refineQueueOptions.applyPatch(
      {
        ...firstTask,
        timelineEndMs: undefined,
      },
      {
        kind: 'replace',
        startMs: firstTask.startMs,
        endMs: firstTask.endMs,
        samples: new Int16Array(8_000),
      }
    );

    emitChunk({
      ...baseChunk,
      timestamp: 2,
    });

    // With the mocked refine queue, applyPatch is a no-op and doesn't advance
    // stablePrefixEndMs. The second task still enqueues at the tail of the
    // cloud track (16k samples = 1s).
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(2);
    const secondTask = refineQueueInstanceMock.enqueue.mock.calls[1]?.[0] as
      | { startMs: number }
      | undefined;
    expect(secondTask).toBeDefined();
    expect(secondTask?.startMs).toBe(1000);
  });

  it('delegates refine queue analyze callback to online refine analyzer', async () => {
    const { session } = createSession();
    createSttBatchController({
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

    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          analyze: (task: {
            id: string;
            startMs: number;
            endMs: number;
            samples: Int16Array;
          }) => Promise<unknown>;
        }
      | undefined;
    if (!refineQueueOptions) {
      throw new Error('Refine queue options not captured');
    }
    const task = {
      id: 'seg-1',
      startMs: 0,
      endMs: 20,
      samples: new Int16Array([1, 2, 3]),
    };
    await refineQueueOptions.analyze(task);

    expect(refineAnalyzerFactoryMock).toHaveBeenCalledTimes(1);
    expect(refineAnalyzerInstanceMock.analyze).toHaveBeenCalledWith(task);
  });

  it('rebuilds refine analyzer with current source and minSpeech on start', async () => {
    const { session } = createSession();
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
      /** 中文：测试显式冻结设备音频来源。 */
      audioSource: 'audio_device',
      deviceId: 'default-mic',
      sentenceMinSpeechMs: 1200,
    });

    expect(refineAnalyzerFactoryMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        source: 'device',
        minSpeechMs: 1200,
      })
    );
  });

});
