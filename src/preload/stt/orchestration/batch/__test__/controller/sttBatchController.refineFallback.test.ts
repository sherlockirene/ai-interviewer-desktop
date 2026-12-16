// Fallback refine scheduling tests for batchController.
import { describe, expect, it, vi } from 'vitest';
import {
  baseChunk,
  cloudSnapshotRef,
  cloudTrackInstanceMock,
  createSession,
  createTestSttBatchController as createSttBatchController,
  createTestSttRoute,
  createTestWavPcm16,
  refineQueueInstanceMock,
  setupSttBatchControllerTestEnv,
  vadStateMachineInstanceMock,
} from '../testkit/batchController.testkit';
describe('createSttBatchController fallback refine scheduling', () => {
  setupSttBatchControllerTestEnv();

  it('runs fallback refine enqueue by interval when event-driven is disabled', async () => {
    vi.useFakeTimers();
    try {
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
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array([200, 100, -50, 0])),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };
      cloudTrackInstanceMock.getBufferedSeconds.mockReturnValue(2);
      cloudTrackInstanceMock.getTailPcm.mockReturnValue(
        new Int16Array([200, 100, -50, 0])
      );

      await controller.start({
        sttTuningConfig: {
          eventDrivenEnabled: false,
          fallbackIntervalSec: 2,
          minUnrefinedSec: 1,
        },
      });
      expect(refineQueueInstanceMock.enqueue).not.toHaveBeenCalled();

      vi.advanceTimersByTime(2_100);

      expect(refineQueueInstanceMock.enqueue).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips fallback refine enqueue right after event-driven refine enqueue', async () => {
    vi.useFakeTimers();
    try {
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
      cloudTrackInstanceMock.getBufferedSeconds.mockReturnValue(10);
      cloudTrackInstanceMock.getTailPcm.mockReturnValue(
        new Int16Array(16_000 * 5)
      );
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array(16_000 * 10)),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };
      (
        vadStateMachineInstanceMock.process as unknown as {
          mockReturnValueOnce: (
            value: Array<{ startMs: number; endMs: number; durationMs: number }>
          ) => void;
        }
      ).mockReturnValueOnce([{ startMs: 0, endMs: 1, durationMs: 1 }]);

      await controller.start({
        sttTuningConfig: {
          eventDrivenEnabled: true,
          fallbackIntervalSec: 2,
          minUnrefinedSec: 1,
          refineSliceSec: 5,
        },
      });
      emitChunk(baseChunk);
      expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);

      vi.advanceTimersByTime(2_100);
      expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows fallback refine after long event-driven starvation without patch', async () => {
    vi.useFakeTimers();
    try {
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
      cloudTrackInstanceMock.getBufferedSeconds.mockReturnValue(10);
      cloudTrackInstanceMock.getTailPcm.mockReturnValue(
        new Int16Array(16_000 * 5)
      );
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array(16_000 * 10)),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };
      (
        vadStateMachineInstanceMock.process as unknown as {
          mockReturnValue: (
            value: Array<{ startMs: number; endMs: number; durationMs: number }>
          ) => void;
        }
      ).mockReturnValue([{ startMs: 0, endMs: 1, durationMs: 1 }]);

      await controller.start({
        sttTuningConfig: {
          eventDrivenEnabled: true,
          fallbackIntervalSec: 2,
          minUnrefinedSec: 1,
          refineSliceSec: 5,
        },
      });

      emitChunk(baseChunk);
      expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledTimes(1);

      for (let index = 0; index < 4; index += 1) {
        vi.advanceTimersByTime(2_100);
        emitChunk(baseChunk);
      }

      expect(refineQueueInstanceMock.enqueue.mock.calls.length).toBeGreaterThan(5);
    } finally {
      vi.useRealTimers();
    }
  });

  it('limits fallback refine enqueue samples by refineSliceSec', async () => {
    vi.useFakeTimers();
    try {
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
      cloudTrackInstanceMock.getBufferedSeconds.mockReturnValue(10);
      cloudTrackInstanceMock.getTailPcm.mockImplementation(
        ((sampleCount: number) => new Int16Array(sampleCount).fill(1)) as any
      );
      cloudSnapshotRef.current = {
        audio: createTestWavPcm16(new Int16Array(16_000 * 10)),
        format: {
          sampleRate: 16_000,
          channels: 1,
          bitDepth: 16,
        },
        mimeType: 'audio/wav',
        source: 'system',
      };
      await controller.start({
        sttTuningConfig: {
          eventDrivenEnabled: false,
          fallbackIntervalSec: 2,
          minUnrefinedSec: 1,
          refineSliceSec: 3,
        },
      });

      vi.advanceTimersByTime(2_100);

      const firstTask = refineQueueInstanceMock.enqueue.mock.calls[0]?.[0] as
        | { samples: Int16Array }
        | undefined;
      expect(firstTask).toBeDefined();
      expect(firstTask?.samples.length).toBe(16_000 * 3);
    } finally {
      vi.useRealTimers();
    }
  });
});
