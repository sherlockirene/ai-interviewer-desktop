// Preview and commit behavior tests for batchController.
import { describe, expect, it, vi } from 'vitest';
import {
  baseChunk,
  cloudSnapshotRef,
  cloudTrackInstanceMock,
  createSession,
  createTestSttBatchController as createSttBatchController,
  createTestSttRoute,
  refineQueueInstanceMock,
  runCommitTranscriptionMock,
  setupSttBatchControllerTestEnv,
  vadStateMachineInstanceMock,
} from '../testkit/batchController.testkit';
describe('createSttBatchController preview and commit', () => {
  setupSttBatchControllerTestEnv();

  it('plays preview audio from cloud snapshot only', async () => {
    const { session } = createSession();
    const play = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn();
    const addEventListener = vi.fn();
    const audioConstructor = vi.fn().mockImplementation(() => ({
      currentTime: 0,
      play,
      pause,
      addEventListener,
    }));
    globalThis.Audio = audioConstructor as unknown as typeof Audio;
    cloudSnapshotRef.current = {
      audio: new Uint8Array([1, 2, 3, 4]),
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
    await controller.previewNow?.({
      mode: 'play',
      startSeconds: 2,
    });
    await controller.previewNow?.({
      mode: 'pause',
    });

    expect(audioConstructor).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    expect(pause).toHaveBeenCalledTimes(1);
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it('prefers cloud-track snapshot for preview in tencent mode', async () => {
    const { session } = createSession();
    const play = vi.fn().mockResolvedValue(undefined);
    const audioConstructor = vi.fn().mockImplementation(() => ({
      currentTime: 0,
      play,
      pause: vi.fn(),
      addEventListener: vi.fn(),
    }));
    globalThis.Audio = audioConstructor as unknown as typeof Audio;
    cloudSnapshotRef.current = {
      audio: new Uint8Array([1, 2, 3, 4]),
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

    await controller.previewNow?.({ mode: 'play' });

    expect(cloudTrackInstanceMock.getSnapshot).toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('releases previous preview before throwing empty_audio on cleared snapshot', async () => {
    const { session } = createSession();
    const play = vi.fn().mockResolvedValue(undefined);
    const pause = vi.fn();
    const audioConstructor = vi.fn().mockImplementation(() => ({
      currentTime: 0,
      play,
      pause,
      addEventListener: vi.fn(),
    }));
    globalThis.Audio = audioConstructor as unknown as typeof Audio;
    cloudSnapshotRef.current = {
      audio: new Uint8Array([1, 2, 3, 4]),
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

    await controller.previewNow?.({ mode: 'play' });
    cloudSnapshotRef.current = null;

    await expect(
      controller.previewNow?.({
        mode: 'play',
      })
    ).rejects.toMatchObject({
      code: 'retryable',
      reason: 'empty_audio',
    });
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('passes cloud-track snapshot into commit preferredInput', async () => {
    const { session } = createSession();
    cloudSnapshotRef.current = {
      audio: new Uint8Array([9, 9, 9]),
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
    cloudTrackInstanceMock.reset.mockClear();
    vadStateMachineInstanceMock.reset.mockClear();

    await controller.commitNow();

    expect(runCommitTranscriptionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        preferredInput: cloudSnapshotRef.current,
      })
    );
    expect(cloudTrackInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(vadStateMachineInstanceMock.reset).toHaveBeenCalledTimes(1);
  });

  it('does not run commit transcription when cloud snapshot is empty', async () => {
    const { session } = createSession();
    cloudSnapshotRef.current = null;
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
    cloudTrackInstanceMock.reset.mockClear();
    vadStateMachineInstanceMock.reset.mockClear();

    await controller.commitNow();

    expect(runCommitTranscriptionMock).not.toHaveBeenCalled();
    expect(cloudTrackInstanceMock.reset).toHaveBeenCalledTimes(1);
    expect(vadStateMachineInstanceMock.reset).toHaveBeenCalledTimes(1);
  });

  it('drains refine queue before commit transcription', async () => {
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

    await controller.start();
    emitChunk(baseChunk);
    await controller.commitNow();

    expect(refineQueueInstanceMock.drain).toHaveBeenCalledTimes(1);
    expect(refineQueueInstanceMock.drain.mock.invocationCallOrder[0]).toBeLessThan(
      runCommitTranscriptionMock.mock.invocationCallOrder[0] ??
        Number.MAX_SAFE_INTEGER
    );
  });

  it('appends emitted online VAD segments into cloud track', async () => {
    const { session, emitChunk } = createSession();
    (
      vadStateMachineInstanceMock.process as unknown as {
        mockReturnValueOnce: (value: Array<{
          startMs: number;
          endMs: number;
          durationMs: number;
        }>) => void;
      }
    ).mockReturnValueOnce([{ startMs: 0, endMs: 1, durationMs: 1 }]);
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
    emitChunk({
      ...baseChunk,
      data: new Int16Array([0, 0, 0, 0]),
    });

    expect(cloudTrackInstanceMock.appendSegment).toHaveBeenCalled();
    const appendedSamples = cloudTrackInstanceMock.appendSegment.mock.calls[0]?.[0];
    expect(appendedSamples).toBeInstanceOf(Int16Array);
    expect(refineQueueInstanceMock.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        samples: expect.any(Int16Array),
      })
    );
  });
});
