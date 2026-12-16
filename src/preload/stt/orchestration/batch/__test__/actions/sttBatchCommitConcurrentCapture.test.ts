import { describe, expect, it, vi } from 'vitest';

import { createSttBatchCommitPreviewActions } from '../../actions/commitPreviewActions';

describe('句窗识别期间的对方音频', () => {
  it('识别第一段时继续采集的音频留在下一段缓冲中', async () => {
    /** 中文：模拟当前采集缓冲；测试通过公开收尾入口观察剩余音频。 */
    const liveAudio = [1, 2];
    let finishTranscription: ((text: string) => void) | undefined;
    const runCommitTranscription = vi.fn(
      () =>
        new Promise<string>(resolve => {
          finishTranscription = resolve;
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
      drainRefineQueue: async () => undefined,
      getCloudSnapshot: () => ({
        audio: new Uint8Array(liveAudio),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'system',
      }),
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
      scheduler: { runCommitTranscription, cancelRequests: vi.fn() },
      resetCaptureBuffers: () => {
        liveAudio.length = 0;
      },
      resetRefineRuntimeState: vi.fn(),
      emitTelemetryReset: vi.fn(),
    });

    const firstCommit = actions.commitNow();
    await vi.waitFor(() => expect(runCommitTranscription).toHaveBeenCalledOnce());
    liveAudio.push(3, 4);
    const duplicateCommit = actions.commitNow();
    finishTranscription?.('第一题');

    await expect(firstCommit).resolves.toBe('第一题');
    await expect(duplicateCommit).resolves.toBe('第一题');
    expect(runCommitTranscription).toHaveBeenCalledOnce();
    expect(liveAudio).toEqual([3, 4]);
  });

  it('等待本轮语音精炼期间的新音频留给下一轮', async () => {
    /** 中文：当前轮与边界之后输入分别保存，避免后续音频被旧轮清理。 */
    const liveAudio = [1, 2];
    const nextAudio: number[] = [];
    let boundaryActive = false;
    let finishRefine: (() => void) | undefined;
    const drainRefineQueue = vi.fn(
      () =>
        new Promise<void>(resolve => {
          finishRefine = resolve;
        })
    );
    const runCommitTranscription = vi.fn().mockResolvedValue('第一题');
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
      getCloudSnapshot: () => ({
        audio: new Uint8Array(liveAudio),
        format: { sampleRate: 16_000, channels: 1, bitDepth: 16 },
        mimeType: 'audio/wav',
        source: 'system',
      }),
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
      /** 中文：边界期间采集继续，切换完成后将新音频放回活动缓冲。 */
      beginCaptureHandoff: () => {
        boundaryActive = true;
        return () => {
          liveAudio.push(...nextAudio);
          boundaryActive = false;
        };
      },
      resetCaptureBuffers: () => {
        liveAudio.length = 0;
      },
      resetRefineRuntimeState: vi.fn(),
      emitTelemetryReset: vi.fn(),
    });

    const firstCommit = actions.commitNow();
    await vi.waitFor(() => expect(drainRefineQueue).toHaveBeenCalledOnce());
    (boundaryActive ? nextAudio : liveAudio).push(3, 4);
    // 中文：精炼结果仍属于当前轮，必须纳入提交快照。
    liveAudio.push(5);
    finishRefine?.();

    await expect(firstCommit).resolves.toBe('第一题');
    expect(liveAudio).toEqual([3, 4]);
    expect(runCommitTranscription.mock.calls[0][0].preferredInput.audio).toEqual(
      new Uint8Array([1, 2, 5])
    );
  });
});
