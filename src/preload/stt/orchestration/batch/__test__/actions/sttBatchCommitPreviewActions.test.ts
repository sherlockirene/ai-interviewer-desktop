// Tests for commit/preview/debug actions runtime.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSttBatchCommitPreviewActions } from '../../actions/commitPreviewActions';

const createSnapshot = () => ({
  audio: new Uint8Array([1, 2, 3]),
  format: { sampleRate: 16_000, channels: 1, bitDepth: 16 as const },
  mimeType: 'audio/wav' as const,
  source: 'system' as const,
});

describe('commitPreviewActions', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('commits with flushed segments and resets runtime', async () => {
    const runCommitTranscription = vi.fn().mockResolvedValue(undefined);
    const resetCaptureBuffers = vi.fn();
    const resetRefineRuntimeState = vi.fn();
    const emitTelemetryReset = vi.fn();

    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [{ startMs: 0, endMs: 100 }],
      getTimelineCursorMs: () => 100,
      getTimelineChunks: () => [
        { startMs: 0, endMs: 100, samples: new Int16Array([1, 2, 3, 4]) },
      ],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      drainRefineQueue: vi.fn().mockResolvedValue(undefined),
      getCloudSnapshot: () => createSnapshot(),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription,
        cancelRequests: vi.fn(),
      },
      resetCaptureBuffers,
      resetRefineRuntimeState,
      emitTelemetryReset,
    });

    await actions.commitNow();

    expect(runCommitTranscription).toHaveBeenCalledTimes(1);
    expect(resetCaptureBuffers).toHaveBeenCalledTimes(1);
    expect(resetRefineRuntimeState).toHaveBeenCalledTimes(1);
    expect(emitTelemetryReset).toHaveBeenCalledTimes(1);
  });

  it('flushes VAD segments directly to cloud on commit when silero refine is disabled', async () => {
    const runCommitTranscription = vi.fn().mockResolvedValue(undefined);
    const enqueueRefineTask = vi.fn();
    const appendCloudSegment = vi.fn();
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [{ startMs: 0, endMs: 100 }],
      getTimelineCursorMs: () => 100,
      getTimelineChunks: () => [
        { startMs: 0, endMs: 100, samples: new Int16Array([1, 2, 3, 4]) },
      ],
      eventDrivenEnabled: () => true,
      enqueueRefineTask,
      appendCloudSegment,
      drainRefineQueue: vi.fn().mockResolvedValue(undefined),
      clearRefineQueue: vi.fn(),
      getCloudSnapshot: () => createSnapshot(),
      getSileroRefineEnabled: () => false,
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription,
        cancelRequests: vi.fn(),
      },
      resetCaptureBuffers: vi.fn(),
      resetRefineRuntimeState: vi.fn(),
      emitTelemetryReset: vi.fn(),
    });

    await actions.commitNow();

    expect(appendCloudSegment).toHaveBeenCalledTimes(1);
    expect(enqueueRefineTask).not.toHaveBeenCalled();
    expect(runCommitTranscription).toHaveBeenCalledTimes(1);
  });

  it('skips commit when not listening', async () => {
    const runCommitTranscription = vi.fn().mockResolvedValue(undefined);
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => false,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [],
      getTimelineCursorMs: () => 0,
      getTimelineChunks: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      drainRefineQueue: vi.fn().mockResolvedValue(undefined),
      getCloudSnapshot: () => createSnapshot(),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription,
        cancelRequests: vi.fn(),
      },
      resetCaptureBuffers: vi.fn(),
      resetRefineRuntimeState: vi.fn(),
      emitTelemetryReset: vi.fn(),
    });
    await actions.commitNow();
    expect(runCommitTranscription).not.toHaveBeenCalled();
  });

  it('waits for refine drain completion within sendRefineWaitMs before commit', async () => {
    vi.useFakeTimers();
    const runCommitTranscription = vi.fn().mockResolvedValue(undefined);
    let resolveDrain: (() => void) | undefined;
    const drainRefineQueue = vi.fn().mockImplementation(
      () =>
        new Promise<void>(resolve => {
          resolveDrain = resolve;
        })
    );
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [],
      getTimelineCursorMs: () => 0,
      getTimelineChunks: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      drainRefineQueue,
      getSendRefineWaitMs: () => 200,
      getCloudSnapshot: () => createSnapshot(),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription,
        cancelRequests: vi.fn(),
      },
      resetCaptureBuffers: vi.fn(),
      resetRefineRuntimeState: vi.fn(),
      emitTelemetryReset: vi.fn(),
    });

    const commitPromise = actions.commitNow();
    await vi.advanceTimersByTimeAsync(100);
    expect(runCommitTranscription).not.toHaveBeenCalled();

    if (resolveDrain) {
      resolveDrain();
    }
    await commitPromise;

    expect(drainRefineQueue).toHaveBeenCalledTimes(1);
    expect(runCommitTranscription).toHaveBeenCalledTimes(1);
  });

  it('continues commit when refine drain exceeds sendRefineWaitMs timeout', async () => {
    vi.useFakeTimers();
    const runCommitTranscription = vi.fn().mockResolvedValue(undefined);
    const drainRefineQueue = vi
      .fn()
      .mockImplementation(() => new Promise<void>(() => undefined));
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [],
      getTimelineCursorMs: () => 0,
      getTimelineChunks: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      drainRefineQueue,
      getSendRefineWaitMs: () => 120,
      getCloudSnapshot: () => createSnapshot(),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription,
        cancelRequests: vi.fn(),
      },
      resetCaptureBuffers: vi.fn(),
      resetRefineRuntimeState: vi.fn(),
      emitTelemetryReset: vi.fn(),
    });

    const commitPromise = actions.commitNow();
    await vi.advanceTimersByTimeAsync(130);
    await commitPromise;

    expect(drainRefineQueue).toHaveBeenCalledTimes(1);
    expect(runCommitTranscription).toHaveBeenCalledTimes(1);
  });

  it('clears buffers and refine queue immediately when clearNow is called', async () => {
    const clearRefineQueue = vi.fn();
    const resetCaptureBuffers = vi.fn();
    const resetRefineRuntimeState = vi.fn();
    const emitTelemetryReset = vi.fn();
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [],
      getTimelineCursorMs: () => 0,
      getTimelineChunks: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      drainRefineQueue: vi.fn().mockResolvedValue(undefined),
      clearRefineQueue,
      getCloudSnapshot: () => createSnapshot(),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription: vi.fn().mockResolvedValue(undefined),
        cancelRequests: vi.fn(),
      },
      resetCaptureBuffers,
      resetRefineRuntimeState,
      emitTelemetryReset,
    });

    await actions.clearNow();

    expect(clearRefineQueue).toHaveBeenCalledTimes(1);
    expect(resetCaptureBuffers).toHaveBeenCalledTimes(1);
    expect(resetRefineRuntimeState).toHaveBeenCalledTimes(1);
    expect(emitTelemetryReset).toHaveBeenCalledTimes(1);
  });

  it('still resets capture buffers when discard pending audio fails on clearNow', async () => {
    const clearRefineQueue = vi.fn();
    const resetCaptureBuffers = vi.fn();
    const resetRefineRuntimeState = vi.fn();
    const emitTelemetryReset = vi.fn();
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [],
      getTimelineCursorMs: () => 0,
      getTimelineChunks: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      drainRefineQueue: vi.fn().mockResolvedValue(undefined),
      clearRefineQueue,
      getCloudSnapshot: () => createSnapshot(),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription: vi.fn().mockResolvedValue(undefined),
        cancelRequests: vi.fn(),
      },
      discardCapturePendingAudio: vi
        .fn()
        .mockRejectedValue(new Error('discard_failed')),
      resetCaptureBuffers,
      resetRefineRuntimeState,
      emitTelemetryReset,
    });

    await expect(actions.clearNow()).resolves.toBeUndefined();
    expect(clearRefineQueue).toHaveBeenCalledTimes(1);
    expect(resetCaptureBuffers).toHaveBeenCalledTimes(1);
    expect(resetRefineRuntimeState).toHaveBeenCalledTimes(1);
    expect(emitTelemetryReset).toHaveBeenCalledTimes(1);
  });

  it('enqueues one pending-tail refine before commit when silero refine is enabled', async () => {
    const enqueueRefineTask = vi.fn();
    const runCommitTranscription = vi.fn().mockResolvedValue(undefined);
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [],
      getTimelineCursorMs: () => 0,
      getTimelineChunks: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask,
      appendCloudSegment: vi.fn(),
      drainRefineQueue: vi.fn().mockResolvedValue(undefined),
      clearRefineQueue: vi.fn(),
      getCloudSnapshot: () => createSnapshot(),
      getCloudTotalSamples: () => 16_000,
      getCloudTailPcm: sampleCount => new Int16Array(sampleCount).fill(120),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      getSileroRefineEnabled: () => true,
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 200,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription,
        cancelRequests: vi.fn(),
      },
      resetCaptureBuffers: vi.fn(),
      resetRefineRuntimeState: vi.fn(),
      emitTelemetryReset: vi.fn(),
    });

    await actions.commitNow();

    expect(enqueueRefineTask).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'manual',
        appendToCloud: false,
        range: expect.objectContaining({
          startMs: 200,
        }),
      })
    );
    expect(runCommitTranscription).toHaveBeenCalledTimes(1);
  });

  it('still resets capture buffers when discard pending audio fails after commit', async () => {
    const runCommitTranscription = vi.fn().mockResolvedValue(undefined);
    const resetCaptureBuffers = vi.fn();
    const resetRefineRuntimeState = vi.fn();
    const emitTelemetryReset = vi.fn();
    const actions = createSttBatchCommitPreviewActions({
      isListening: () => true,
      getSessionMode: () => 'sentence_window_commit',
      onlineVadFlush: () => [],
      getTimelineCursorMs: () => 0,
      getTimelineChunks: () => [],
      eventDrivenEnabled: () => false,
      enqueueRefineTask: vi.fn(),
      appendCloudSegment: vi.fn(),
      drainRefineQueue: vi.fn().mockResolvedValue(undefined),
      clearRefineQueue: vi.fn(),
      getCloudSnapshot: () => createSnapshot(),
      getSentenceWindowConfig: () => ({
        windowSeconds: 60,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      }),
      runtimeState: {
        resampleStats: {
          inputSampleRate: 16_000,
          normalizedSampleRate: 16_000,
          resampledFrames: 0,
          droppedFrames: 0,
        },
        stablePrefixEndMs: 0,
      },
      sampleRate: 16_000,
      scheduler: {
        runCommitTranscription,
        cancelRequests: vi.fn(),
      },
      discardCapturePendingAudio: vi
        .fn()
        .mockRejectedValue(new Error('discard_failed')),
      resetCaptureBuffers,
      resetRefineRuntimeState,
      emitTelemetryReset,
    });

    await expect(actions.commitNow()).resolves.toBeUndefined();
    expect(runCommitTranscription).toHaveBeenCalledTimes(1);
    expect(resetCaptureBuffers).toHaveBeenCalledTimes(1);
    expect(resetRefineRuntimeState).toHaveBeenCalledTimes(1);
    expect(emitTelemetryReset).toHaveBeenCalledTimes(1);
  });
});
