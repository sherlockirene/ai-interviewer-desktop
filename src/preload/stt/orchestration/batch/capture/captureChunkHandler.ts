// Chunk handler for STT capture pipeline (buffer, VAD, timeline, telemetry).
import { isAudioResampleForce16kEnabled } from 'lib/audio-core/config/audioCoreFlags';
import { resamplePcm16To16kMono } from 'lib/audio-core/normalizer/resamplePcm16To16kMono';
import type { AudioChunk } from 'shared/audio/types';
import type { SttSessionMode } from 'shared/stt/types';
import type { ResampleStats } from '../infra/runtimeState';
import {
  type TimelineChunk,
  pruneTimelineChunks,
} from '../shared/audioTimeline';
import { toChunkDurationMs } from '../shared/math';
import { ingestVadSegments } from '../shared/vadSegmentIngest';
import {
  createAdaptiveSpeechGate,
  isChunkSpeechActive,
  normalizeChunkLevel,
} from './runtimeConfig';

const SEGMENT_GUARD_RMS_FLOOR = 0.0035;
const SEGMENT_GUARD_ACTIVE_SAMPLE_ABS = 512;
const SEGMENT_GUARD_ACTIVE_RATIO_FLOOR = 0.015;

const shouldKeepEnergySegment = (pcm: Int16Array): boolean => {
  if (pcm.length <= 0) {
    return false;
  }
  let sumSquares = 0;
  let activeSamples = 0;
  for (const sample of pcm) {
    const normalized = sample / 32768;
    sumSquares += normalized * normalized;
    if (Math.abs(sample) >= SEGMENT_GUARD_ACTIVE_SAMPLE_ABS) {
      activeSamples += 1;
    }
  }
  const rms = Math.sqrt(sumSquares / pcm.length);
  if (rms < SEGMENT_GUARD_RMS_FLOOR) {
    return false;
  }
  const activeRatio = activeSamples / pcm.length;
  return activeRatio >= SEGMENT_GUARD_ACTIVE_RATIO_FLOOR;
};

export const createSttBatchCaptureChunkHandler = (input: {
  isListening: () => boolean;
  /** 中文：返回当前请求冻结后实际使用的唯一 STT 会话模式。 */
  getSessionMode: () => SttSessionMode;
  appendBuffer: (chunk: AudioChunk) => void;
  /** 中文：将归一化后的完整 PCM 分叉到公共音频证据捕获。 */
  appendEvidenceChunk?: (
    /** 中文：尚未经过 VAD 丢弃或在线窗口淘汰的归一化音频 chunk。 */
    chunk: AudioChunk
  ) => void;
  getResampleStats: () => ResampleStats;
  setResampleStats: (stats: ResampleStats) => void;
  getTimelineCursorMs: () => number;
  setTimelineCursorMs: (value: number) => void;
  timelineChunks: TimelineChunk[];
  sentenceWindowSeconds: () => number;
  onlineVadProcess: (input: {
    tsMs: number;
    speechActive: boolean;
  }) => Array<{ startMs: number; endMs: number }>;
  eventDrivenEnabled: () => boolean;
  energyGateEnabled?: () => boolean;
  sileroRefineEnabled?: () => boolean;
  adaptiveGateEnabled?: () => boolean;
  enqueueRefineTask: (payload: {
    pcm: Int16Array;
    timelineEndMs?: number;
    appendToCloud?: boolean;
    source?: 'event' | 'fallback' | 'manual';
    range?: {
      startMs: number;
      endMs: number;
    };
    bypassStablePrefixGuard?: boolean;
  }) => void;
  appendCloudSegment: (pcm: Int16Array) => void;
  emitTelemetry: (payload: { level: number; speechActive: boolean }) => void;
  shouldForceResample?: () => boolean;
  resampleChunk?: typeof resamplePcm16To16kMono;
  resetAdaptiveGate?: () => void;
}) => {
  const shouldForceResample = input.shouldForceResample ?? isAudioResampleForce16kEnabled;
  const resampleChunk = input.resampleChunk ?? resamplePcm16To16kMono;
  const adaptiveGate = createAdaptiveSpeechGate();

  // --- debug helpers ---
  const DEBUG_KEY = '__stt_debug_chunks';
  const debugEnabled = (() => {
    try { return localStorage.getItem(DEBUG_KEY) !== null; } catch { return false; }
  })();
  const debugPush = (entry: unknown) => {
    if (!debugEnabled) return;
    try {
      const arr = JSON.parse(localStorage.getItem(DEBUG_KEY) || '[]');
      arr.push(entry);
      if (arr.length > 5000) arr.splice(0, arr.length - 4000);
      localStorage.setItem(DEBUG_KEY, JSON.stringify(arr));
    } catch {
      try { localStorage.setItem(DEBUG_KEY, '[]'); } catch {}
    }
  };

  // Wrap appendCloudSegment to log calls
  const originalAppendCloud = input.appendCloudSegment;
  const wrappedAppendCloud = (pcm: Int16Array) => {
    if (debugEnabled) {
      debugPush({ event: 'appendCloudSegment', samples: pcm.length, now: Date.now() });
    }
    originalAppendCloud(pcm);
  };
  // --- end debug ---

  const handleChunk = (chunk: AudioChunk) => {
    if (!input.isListening()) {
      adaptiveGate.reset();
      return;
    }

    let normalizedChunk = chunk;
    if (shouldForceResample()) {
      const resampled = resampleChunk(chunk);
      normalizedChunk = resampled.chunk;
      const stats = input.getResampleStats();
      input.setResampleStats({
        inputSampleRate: resampled.inputSampleRate,
        normalizedSampleRate: resampled.chunk.format.sampleRate,
        resampledFrames: stats.resampledFrames + resampled.outputFrames,
        droppedFrames: stats.droppedFrames + resampled.droppedFrames,
      });
    } else {
      const stats = input.getResampleStats();
      input.setResampleStats({
        inputSampleRate: stats.inputSampleRate ?? chunk.format.sampleRate,
        normalizedSampleRate: stats.normalizedSampleRate ?? chunk.format.sampleRate,
        resampledFrames: stats.resampledFrames,
        droppedFrames: stats.droppedFrames,
      });
    }

    input.appendEvidenceChunk?.(normalizedChunk);
    input.appendBuffer(normalizedChunk);
    const level = normalizeChunkLevel(normalizedChunk);
    const energyGateDisabled = input.energyGateEnabled?.() === false;
    const speechActive = energyGateDisabled
      ? true
      : input.adaptiveGateEnabled?.()
        ? adaptiveGate.process(level)
        : isChunkSpeechActive(level);
    if (debugEnabled) {
      debugPush({ event: 'speechActive', value: speechActive, level, energyGateDisabled, now: Date.now() });
    }
    if (input.getSessionMode() === 'sentence_window_commit') {
      if (energyGateDisabled) {
        wrappedAppendCloud(normalizedChunk.data);
      } else {
        const durationMs = toChunkDurationMs(normalizedChunk);
        const startMs = input.getTimelineCursorMs();
        const endMs = startMs + durationMs;
        input.setTimelineCursorMs(endMs);
        input.timelineChunks.push({
          startMs,
          endMs,
          samples: normalizedChunk.data,
        });
        pruneTimelineChunks(
          input.timelineChunks,
          input.sentenceWindowSeconds() * 1000
        );
        const emitted = input.onlineVadProcess({
          tsMs: endMs,
          speechActive,
        });
        const eventDrivenIngest =
          input.eventDrivenEnabled() && (input.sileroRefineEnabled?.() ?? true);
        ingestVadSegments({
          segments: emitted,
          timelineChunks: input.timelineChunks,
          eventDrivenEnabled: eventDrivenIngest,
          segmentGuard:
            !eventDrivenIngest &&
            input.adaptiveGateEnabled?.() &&
            input.energyGateEnabled?.() !== false
              ? shouldKeepEnergySegment
              : undefined,
          enqueueRefineTask: payload => {
            input.enqueueRefineTask(payload);
          },
          appendCloudSegment: pcm => {
            wrappedAppendCloud(pcm);
          },
        });
      }
    }
    input.emitTelemetry({
      level,
      speechActive,
    });
  };

  return {
    handleChunk,
    resetAdaptiveGate: input.resetAdaptiveGate ?? (() => {
      adaptiveGate.reset();
    }),
  };
};
