import { describe, expect, it, vi } from 'vitest';
import {
  cloudSnapshotRef,
  cloudTrackInstanceMock,
  createSession,
  createTestSttBatchController as createSttBatchController,
  createTestSttRoute,
  createTestWavPcm16,
  refineQueueFactoryMock,
  refineQueueInstanceMock,
  setupSttBatchControllerTestEnv,
} from '../testkit/batchController.testkit';
describe('createSttBatchController debug refine', () => {
  setupSttBatchControllerTestEnv();

  it('supports debugRefineNow by enqueuing only stable prefix range', async () => {
    const { session } = createSession();
    const windowPcm = new Int16Array(16_000 * 10);
    cloudSnapshotRef.current = {
      audio: createTestWavPcm16(windowPcm),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    };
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

    await controller.start();
    const refineQueueOptions = refineQueueFactoryMock.mock.calls[0]?.[0] as
      | {
          applyPatch: (
            task: {
              id?: string;
              startMs?: number;
              endMs?: number;
              samples?: Int16Array;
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
        id: 'seed',
        startMs: 0,
        endMs: 2_000,
        samples: new Int16Array(32_000),
      },
      {
        kind: 'replace',
        startMs: 0,
        endMs: 2_000,
        samples: new Int16Array(16_000),
      }
    );
    refineQueueInstanceMock.enqueue.mockClear();

    await controller.debugRefineNow?.();

    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        startMs: 0,
        endMs: 1_000,
        samples: expect.any(Int16Array),
      })
    );
    const task = refineQueueInstanceMock.enqueue.mock.calls[0]?.[0] as
      | { samples: Int16Array }
      | undefined;
    expect(task?.samples.length).toBe(16_000);
    expect(cloudTrackInstanceMock.appendSegment).not.toHaveBeenCalled();
    expect(refineQueueInstanceMock.drain).toHaveBeenCalled();
  });

  it('throws no_stable_audio when debugRefineNow is called without stable prefix', async () => {
    const { session } = createSession();
    cloudSnapshotRef.current = {
      audio: createTestWavPcm16(new Int16Array(16_000)),
      format: {
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
      mimeType: 'audio/wav',
      source: 'system',
    };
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
    await controller.start();
    refineQueueInstanceMock.enqueue.mockClear();

    await expect(controller.debugRefineNow?.()).rejects.toMatchObject({
      code: 'retryable',
      reason: 'no_stable_audio',
    });
    expect(refineQueueInstanceMock.enqueue).not.toHaveBeenCalled();
  });
});
