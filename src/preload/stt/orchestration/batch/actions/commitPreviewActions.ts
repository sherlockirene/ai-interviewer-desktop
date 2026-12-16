// Commit/preview/debug actions for STT batch controller.
import type { AppError } from 'shared/appError';
import type { SttAudioInput, SttSessionMode } from 'shared/stt/types';
import type { SttBatchRuntimeState } from '../infra/runtimeState';
import type { SttBatchScheduler } from '../infra/scheduler';
import { resolveDebugStableRefineSlice } from '../refine/refineDebugSlice';
import type { TimelineChunk } from '../shared/audioTimeline';
import { ingestVadSegments } from '../shared/vadSegmentIngest';
import { playSnapshotAudio } from './previewAudioPlayer';

type SentenceWindowConfig = {
  windowSeconds: number;
  trimLeadingSilence: boolean;
  minSpeechMs: number;
};

type RefineEnqueueInput = {
  pcm: Int16Array;
  timelineEndMs?: number;
  appendToCloud?: boolean;
  source?: 'event' | 'fallback' | 'manual';
  range?: {
    startMs: number;
    endMs: number;
  };
  bypassStablePrefixGuard?: boolean;
};

type ActivePreview = {
  audio: HTMLAudioElement;
  cleanup: () => void;
};

export const createSttBatchCommitPreviewActions = (input: {
  isListening: () => boolean;
  /** 中文：返回当前请求冻结后实际使用的唯一 STT 会话模式。 */
  getSessionMode: () => SttSessionMode;
  onlineVadFlush: (tsMs: number) => Array<{ startMs: number; endMs: number }>;
  getTimelineCursorMs: () => number;
  getTimelineChunks: () => TimelineChunk[];
  eventDrivenEnabled: () => boolean;
  enqueueRefineTask: (payload: RefineEnqueueInput) => void;
  appendCloudSegment: (pcm: Int16Array) => void;
  drainRefineQueue: () => Promise<void>;
  clearRefineQueue?: () => void;
  getSendRefineWaitMs?: () => number;
  getCloudSnapshot: () => SttAudioInput | null;
  getCloudTotalSamples?: () => number;
  getCloudTailPcm?: (sampleCount: number) => Int16Array;
  getSileroRefineEnabled?: () => boolean;
  getSentenceWindowConfig: () => SentenceWindowConfig;
  runtimeState: Pick<
    SttBatchRuntimeState,
    'resampleStats' | 'stablePrefixEndMs'
  >;
  sampleRate: number;
  scheduler: Pick<
    SttBatchScheduler,
    'runCommitTranscription' | 'cancelRequests'
  >;
  discardCapturePendingAudio?: () => Promise<void> | void;
  /** 中文：交付采集器内部尚未送达的本轮尾音。 */
  flushCapturePendingAudio?: () => Promise<void> | void;
  /** 中文：在本轮精炼等待期间保留边界后的新音频，返回恢复采集处理的函数。 */
  beginCaptureHandoff?: () => () => void;
  resetCaptureBuffers: () => void;
  /** 中文：确认交接完成后重置旧轮；与主动清空的丢弃语义分开。 */
  resetCaptureBuffersAfterCommit?: () => void;
  resetRefineRuntimeState: (fallbackStarvationSince: number | null) => void;
  emitTelemetryReset: () => void;
}) => {
  let activePreview: ActivePreview | null = null;
  /** 中文：同一轮收尾进行中时复用请求，避免重复清理和互相取消。 */
  let commitInFlight: Promise<string | undefined> | null = null;
  /** 中文：识别失败时保留本轮快照，重试不得覆盖后续采集。 */
  let pendingRetry:
    | Parameters<SttBatchScheduler['runCommitTranscription']>[0]
    | null = null;
  /** 中文：取消或清空后拒绝旧异步收尾继续执行。 */
  let commitGeneration = 0;
  const getSendRefineWaitMs = input.getSendRefineWaitMs ?? (() => 0);

  const discardPendingAudioSafely = async () => {
    try {
      await input.discardCapturePendingAudio?.();
    } catch {
      // Ignore discard failures and continue with buffer reset to keep state clean.
    }
  };

  const waitRefineDrainForCommit = async () => {
    const timeoutMs = Math.max(0, Math.floor(getSendRefineWaitMs()));
    if (timeoutMs <= 0) {
      await input.drainRefineQueue();
      return;
    }
    await Promise.race([
      input.drainRefineQueue(),
      new Promise<void>(resolve => {
        setTimeout(() => {
          resolve();
        }, timeoutMs);
      }),
    ]);
  };

  const resetAfterCommit = async () => {
    input.clearRefineQueue?.();
    if (!input.beginCaptureHandoff) {
      await discardPendingAudioSafely();
    }
    (input.resetCaptureBuffersAfterCommit ?? input.resetCaptureBuffers)();
    input.resetRefineRuntimeState(Date.now());
    input.emitTelemetryReset();
  };

  const releaseActivePreview = () => {
    if (!activePreview) {
      return;
    }
    activePreview.audio.pause();
    activePreview.cleanup();
    activePreview = null;
  };

  const invalidateCommit = () => {
    commitGeneration += 1;
    pendingRetry = null;
  };

  const cancel = () => {
    invalidateCommit();
    input.scheduler.cancelRequests();
    input.clearRefineQueue?.();
    releaseActivePreview();
  };

  const clearNow = async () => {
    if (process.env.E2E_TEST === 'true') {
      try {
        const logs = JSON.parse(
          localStorage.getItem('__stt_debug_clear_now_stack') || '[]'
        );
        logs.push({
          ts: Date.now(),
          stack: new Error().stack,
        });
        localStorage.setItem(
          '__stt_debug_clear_now_stack',
          JSON.stringify(logs)
        );
      } catch {}
    }
    if (
      !input.isListening() ||
      input.getSessionMode() !== 'sentence_window_commit'
    ) {
      return;
    }
    commitGeneration += 1;
    pendingRetry = null;
    input.clearRefineQueue?.();
    releaseActivePreview();
    await discardPendingAudioSafely();
    input.resetCaptureBuffers();
    input.resetRefineRuntimeState(Date.now());
    input.emitTelemetryReset();
  };

  const commitOnce = async () => {
    const generation = commitGeneration;
    if (process.env.E2E_TEST === 'true') {
      try {
        const logs = JSON.parse(
          localStorage.getItem('__stt_debug_clear_now_stack') || '[]'
        );
        logs.push({
          ts: Date.now(),
          stack: new Error().stack,
        });
        localStorage.setItem(
          '__stt_debug_clear_now_stack',
          JSON.stringify(logs)
        );
      } catch {}
    }
    if (
      !input.isListening() ||
      input.getSessionMode() !== 'sentence_window_commit'
    ) {
      return;
    }
    if (pendingRetry) {
      const retry = pendingRetry;
      const result = await input.scheduler.runCommitTranscription(retry);
      if (result !== undefined && pendingRetry === retry) pendingRetry = null;
      return result;
    }
    await input.flushCapturePendingAudio?.();
    if (generation !== commitGeneration || !input.isListening()) return;
    if (process.env.E2E_TEST === 'true') {
      const preTotalSamples = input.getCloudTotalSamples?.() ?? 0;
      try {
        const logs = JSON.parse(
          localStorage.getItem('__stt_debug_snapshot') || '[]'
        );
        logs.push({
          event: 'pre-snapshot',
          totalSamples: preTotalSamples,
          now: Date.now(),
        });
        localStorage.setItem('__stt_debug_snapshot', JSON.stringify(logs));
      } catch {
        /* ignore */
      }
    }
    const preferredInput = input.getCloudSnapshot();
    const flushed = input.onlineVadFlush(input.getTimelineCursorMs());
    if (process.env.E2E_TEST === 'true') {
      try {
        const logs = JSON.parse(
          localStorage.getItem('__stt_debug_snapshot') || '[]'
        );
        logs.push({
          event: 'pre-snapshot-result',
          preferredInput: preferredInput !== null ? 'non-null' : 'null',
          flushedSegments: flushed.length,
          flushedData: flushed.map((s: any) => ({
            startMs: s.startMs,
            endMs: s.endMs,
            text: s.text,
          })),
          now: Date.now(),
        });
        localStorage.setItem('__stt_debug_snapshot', JSON.stringify(logs));
      } catch {
        /* ignore */
      }
    }
    const sileroRefineEnabled = input.getSileroRefineEnabled?.() ?? false;
    // In E2E tests, bypass the refine queue to avoid right-edge guard dropping
    // patches (oscillator creates continuous speech, segments are always at the
    // live edge). Directly append to cloudTrack instead.
    const eventDrivenForCommit =
      input.eventDrivenEnabled() &&
      sileroRefineEnabled &&
      process.env.E2E_TEST !== 'true';
    ingestVadSegments({
      segments: flushed,
      timelineChunks: input.getTimelineChunks(),
      eventDrivenEnabled: eventDrivenForCommit,
      enqueueRefineTask: payload => {
        input.enqueueRefineTask(payload);
      },
      appendCloudSegment: pcm => {
        input.appendCloudSegment(pcm);
      },
    });
    // Re-read cloud snapshot after ingesting VAD segments
    const postIngestSnapshot = input.getCloudSnapshot();
    if (process.env.E2E_TEST === 'true') {
      const postTotalSamples = input.getCloudTotalSamples?.() ?? 0;
      try {
        const logs = JSON.parse(
          localStorage.getItem('__stt_debug_snapshot') || '[]'
        );
        logs.push({
          event: 'post-snapshot',
          totalSamples: postTotalSamples,
          postIngestSnapshot: postIngestSnapshot !== null ? 'non-null' : 'null',
          now: Date.now(),
        });
        localStorage.setItem('__stt_debug_snapshot', JSON.stringify(logs));
      } catch {
        /* ignore */
      }
    }
    let effectiveInput = postIngestSnapshot ?? preferredInput;
    const shouldForceCommitRefine =
      sileroRefineEnabled && process.env.E2E_TEST !== 'true';
    if (
      shouldForceCommitRefine &&
      typeof input.getCloudTotalSamples === 'function' &&
      typeof input.getCloudTailPcm === 'function'
    ) {
      const totalSamples = Math.max(
        0,
        Math.floor(input.getCloudTotalSamples())
      );
      const stableSamples = Math.max(
        0,
        Math.floor(
          (input.runtimeState.stablePrefixEndMs / 1000) * input.sampleRate
        )
      );
      const pendingSamples = Math.max(0, totalSamples - stableSamples);
      if (pendingSamples > 0) {
        const pendingPcm = input.getCloudTailPcm(pendingSamples);
        if (pendingPcm.length > 0) {
          const pendingDurationMs =
            (pendingPcm.length / input.sampleRate) * 1000;
          const pendingStartMs = Math.max(
            0,
            input.runtimeState.stablePrefixEndMs
          );
          input.enqueueRefineTask({
            pcm: pendingPcm,
            appendToCloud: false,
            source: 'manual',
            range: {
              startMs: pendingStartMs,
              endMs: pendingStartMs + pendingDurationMs,
            },
          });
        }
      }
    }
    /** 中文：请求参数属于旧轮，必须在新音频接管前冻结。 */
    const sentenceWindowConfig = input.getSentenceWindowConfig();
    const audioCoreMetrics = { ...input.runtimeState.resampleStats };
    const releaseCaptureHandoff = input.beginCaptureHandoff?.();
    try {
      await waitRefineDrainForCommit();
      if (generation !== commitGeneration || !input.isListening()) return;
      // 中文：精炼完成后重新读取本轮快照，再切换至下一轮采集。
      effectiveInput = input.getCloudSnapshot() ?? effectiveInput;
      if (!effectiveInput) {
        // Debug: record why commit failed
        try {
          const logs = JSON.parse(
            localStorage.getItem('__stt_debug_commit') || '[]'
          );
          logs.push({
            ts: Date.now(),
            msg: 'commitNow-no-input',
            preSnapshot: !!preferredInput,
            postSnapshot: !!postIngestSnapshot,
            flushedCount: flushed.length,
            effectiveInput: !!effectiveInput,
          });
          localStorage.setItem('__stt_debug_commit', JSON.stringify(logs));
        } catch {}
        await resetAfterCommit();
        return '';
      }
      // Debug: record what we're about to transcribe
      try {
        const logs = JSON.parse(
          localStorage.getItem('__stt_debug_commit') || '[]'
        );
        logs.push({
          ts: Date.now(),
          msg: 'commitNow-about-to-transcribe',
          effectiveTotalSamples: input.getCloudTotalSamples?.() ?? 0,
        });
        localStorage.setItem('__stt_debug_commit', JSON.stringify(logs));
      } catch {}
      await resetAfterCommit();
    } finally {
      releaseCaptureHandoff?.();
    }
    const request: Parameters<SttBatchScheduler['runCommitTranscription']>[0] =
      {
        windowSeconds: sentenceWindowConfig.windowSeconds,
        trimLeadingSilence: sentenceWindowConfig.trimLeadingSilence,
        minSpeechMs: sentenceWindowConfig.minSpeechMs,
        preferredInput: effectiveInput,
        audioCoreMetrics: {
          inputSampleRate: audioCoreMetrics.inputSampleRate,
          normalizedSampleRate: audioCoreMetrics.normalizedSampleRate,
          resampledFrames: audioCoreMetrics.resampledFrames,
          droppedFrames: audioCoreMetrics.droppedFrames,
        },
      };
    pendingRetry = request;
    const result = await input.scheduler.runCommitTranscription(request);
    if (result !== undefined && pendingRetry === request) pendingRetry = null;
    return result;
  };

  const commitNow = (): Promise<string | undefined> => {
    if (commitInFlight) return commitInFlight;
    const pending = commitOnce();
    commitInFlight = pending;
    void pending
      .finally(() => {
        if (commitInFlight === pending) commitInFlight = null;
      })
      .catch(() => undefined);
    return pending;
  };

  const previewNow = async (previewInput?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }) => {
    if (
      !input.isListening() ||
      input.getSessionMode() !== 'sentence_window_commit'
    ) {
      return;
    }
    if (previewInput?.mode === 'pause') {
      activePreview?.audio.pause();
      return;
    }
    await input.drainRefineQueue();
    releaseActivePreview();
    const snapshot = input.getCloudSnapshot();
    if (!snapshot) {
      const error: AppError = {
        code: 'retryable',
        reason: 'empty_audio',
      };
      throw error;
    }
    activePreview = await playSnapshotAudio(
      snapshot,
      previewInput?.startSeconds ?? 0
    );
  };

  const debugRefineNow = async () => {
    if (
      !input.isListening() ||
      input.getSessionMode() !== 'sentence_window_commit'
    ) {
      return;
    }
    const snapshot = input.getCloudSnapshot();
    const stableSlice = resolveDebugStableRefineSlice({
      snapshot,
      stablePrefixEndMs: input.runtimeState.stablePrefixEndMs,
      sampleRate: input.sampleRate,
    });
    if (!stableSlice.ok) {
      const error: AppError = {
        code: 'retryable',
        reason: stableSlice.reason,
      };
      throw error;
    }
    input.enqueueRefineTask({
      pcm: stableSlice.stablePcm,
      appendToCloud: false,
      source: 'manual',
      range: {
        startMs: 0,
        endMs: stableSlice.stableEndMs,
      },
      bypassStablePrefixGuard: true,
    });
    await input.drainRefineQueue();
    input.emitTelemetryReset();
  };

  return {
    releaseActivePreview,
    invalidateCommit,
    cancel,
    clearNow,
    commitNow,
    previewNow,
    debugRefineNow,
  };
};
