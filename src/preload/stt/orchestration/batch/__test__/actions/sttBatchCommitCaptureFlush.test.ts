import { expect, it, vi } from 'vitest';
import { createSttBatchCommitPreviewActions } from '../../actions/commitPreviewActions';

it('句窗收尾先交付采集尾音再冻结本轮识别输入', async () => {
  /** 中文：音频 2 在采集器内部等待交付，收尾后必须并入第一轮。 */
  const liveAudio = [1];
  const runCommitTranscription = vi.fn().mockResolvedValue('问题');
  const actions = createSttBatchCommitPreviewActions({
    isListening: () => true,
    getSessionMode: () => 'sentence_window_commit',
    onlineVadFlush: () => [],
    getTimelineCursorMs: () => 0,
    getTimelineChunks: () => [],
    eventDrivenEnabled: () => false,
    enqueueRefineTask: vi.fn(),
    appendCloudSegment: vi.fn(),
    drainRefineQueue: async () => undefined,
    flushCapturePendingAudio: async () => { liveAudio.push(2); },
    getCloudSnapshot: () => ({
      audio: new Uint8Array(liveAudio),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
      mimeType: 'audio/wav',
      source: 'system',
    }),
    getSentenceWindowConfig: () => ({ windowSeconds: 60, trimLeadingSilence: true, minSpeechMs: 300 }),
    runtimeState: {
      resampleStats: { inputSampleRate: 16_000, normalizedSampleRate: 16_000, resampledFrames: 0, droppedFrames: 0 },
      stablePrefixEndMs: 0,
    },
    sampleRate: 16_000,
    scheduler: { runCommitTranscription, cancelRequests: vi.fn() },
    resetCaptureBuffers: vi.fn(),
    resetRefineRuntimeState: vi.fn(),
    emitTelemetryReset: vi.fn(),
  });

  await actions.commitNow();
  expect(runCommitTranscription.mock.calls[0]?.[0].preferredInput.audio).toEqual(new Uint8Array([1, 2]));
});

it('识别失败后先重试原始音频，不覆盖新一轮采集', async () => {
  /** 中文：首轮和失败后采集到的后续音频必须分别保留。 */
  const liveAudio = [1, 2];
  const runCommitTranscription = vi.fn().mockResolvedValueOnce(undefined).mockResolvedValueOnce('第一题');
  const actions = createSttBatchCommitPreviewActions({
    isListening: () => true,
    getSessionMode: () => 'sentence_window_commit',
    onlineVadFlush: () => [], getTimelineCursorMs: () => 0, getTimelineChunks: () => [],
    eventDrivenEnabled: () => false, enqueueRefineTask: vi.fn(), appendCloudSegment: vi.fn(),
    drainRefineQueue: async () => undefined,
    getCloudSnapshot: () => ({ audio: new Uint8Array(liveAudio), format: { sampleRate: 16000, channels: 1, bitDepth: 16 }, mimeType: 'audio/wav', source: 'system' }),
    getSentenceWindowConfig: () => ({ windowSeconds: 60, trimLeadingSilence: true, minSpeechMs: 300 }),
    runtimeState: { resampleStats: { inputSampleRate: 16000, normalizedSampleRate: 16000, resampledFrames: 0, droppedFrames: 0 }, stablePrefixEndMs: 0 },
    sampleRate: 16000, scheduler: { runCommitTranscription, cancelRequests: vi.fn() },
    resetCaptureBuffers: () => { liveAudio.length = 0; },
    resetRefineRuntimeState: vi.fn(), emitTelemetryReset: vi.fn(),
  });
  await expect(actions.commitNow()).resolves.toBeUndefined();
  liveAudio.push(3, 4);
  await expect(actions.commitNow()).resolves.toBe('第一题');
  expect(runCommitTranscription.mock.calls[1]?.[0].preferredInput.audio).toEqual(new Uint8Array([1, 2]));
  expect(liveAudio).toEqual([3, 4]);
});

it('等待采集器尾音期间取消后不继续发起识别', async () => {
  let finishFlush: (() => void) | undefined;
  const flushCapturePendingAudio = vi.fn(() => new Promise<void>(resolve => { finishFlush = resolve; }));
  const runCommitTranscription = vi.fn().mockResolvedValue('不应发送');
  const resetCaptureBuffers = vi.fn();
  const actions = createSttBatchCommitPreviewActions({
    isListening: () => true, getSessionMode: () => 'sentence_window_commit',
    onlineVadFlush: () => [], getTimelineCursorMs: () => 0, getTimelineChunks: () => [],
    eventDrivenEnabled: () => false, enqueueRefineTask: vi.fn(), appendCloudSegment: vi.fn(),
    drainRefineQueue: async () => undefined, flushCapturePendingAudio,
    getCloudSnapshot: () => ({ audio: new Uint8Array([1, 2]), format: { sampleRate: 16000, channels: 1, bitDepth: 16 }, mimeType: 'audio/wav', source: 'system' }),
    getSentenceWindowConfig: () => ({ windowSeconds: 60, trimLeadingSilence: true, minSpeechMs: 300 }),
    runtimeState: { resampleStats: { inputSampleRate: 16000, normalizedSampleRate: 16000, resampledFrames: 0, droppedFrames: 0 }, stablePrefixEndMs: 0 },
    sampleRate: 16000, scheduler: { runCommitTranscription, cancelRequests: vi.fn() },
    resetCaptureBuffers, resetRefineRuntimeState: vi.fn(), emitTelemetryReset: vi.fn(),
  });
  const commit = actions.commitNow();
  actions.cancel();
  finishFlush?.();
  await commit;
  expect(runCommitTranscription).not.toHaveBeenCalled();
  expect(resetCaptureBuffers).not.toHaveBeenCalled();
});
