import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isAudioTraceStagesEnabled,
} from '../../config/audioCoreFlags';
import {
  emitAudioArtifactTrace,
  emitAudioSegmentDecisionTrace,
} from '../audioCoreTrace';

describe('audioCoreTrace', () => {
  afterEach(() => {
    process.env.AUDIO_DEBUG_TRACE_STAGES = undefined;
  });

  it('reads trace flag as enabled by default', () => {
    expect(isAudioTraceStagesEnabled()).toBe(true);
  });

  it('accepts truthy trace flag values', () => {
    process.env.AUDIO_DEBUG_TRACE_STAGES = '1';

    expect(isAudioTraceStagesEnabled()).toBe(true);
  });

  it('supports overriding trace flag via env', () => {
    const logger = { info: vi.fn() };
    const artifact = {
      audio: new Uint8Array(10),
      format: { sampleRate: 16_000, channels: 1, bitDepth: 16 as const },
      mimeType: 'audio/wav',
      source: 'system' as const,
      stage: 'after_trim',
      meta: {
        sampleRateSource: 'capture_format',
        minSpeechMs: 300,
        windowSeconds: 60,
      },
      stats: {
        durationMs: 12,
        dataLen: 10,
        base64Bytes: 16,
        sampleRate: 16_000,
        channels: 1,
        bitDepth: 16,
      },
    };

    process.env.AUDIO_DEBUG_TRACE_STAGES = 'false';
    emitAudioArtifactTrace(logger, {
      providerId: 'tencent-asr',
      trimEnabled: true,
      artifact,
    });
    expect(logger.info).not.toHaveBeenCalled();

    process.env.AUDIO_DEBUG_TRACE_STAGES = 'true';
    emitAudioArtifactTrace(logger, {
      providerId: 'tencent-asr',
      trimEnabled: true,
      artifact,
    });

    expect(logger.info).toHaveBeenCalledWith(
      '[audio-core] trace stage',
      expect.objectContaining({
        stage: 'after_trim',
        providerId: 'tencent-asr',
        durationMs: 12,
        dataLen: 10,
        base64Bytes: 16,
        sampleRate: 16_000,
        sampleRateSource: 'capture_format',
        trimEnabled: true,
      })
    );
  });

  it('emits unified segment decision trace for streaming and sentence flows', () => {
    const logger = { info: vi.fn() };
    process.env.AUDIO_DEBUG_TRACE_STAGES = 'true';

    emitAudioSegmentDecisionTrace(logger, {
      providerId: 'openai',
      sessionMode: 'continuous_stream',
      segmentKind: 'partial',
      decision: 'OK',
      triggerReason: null,
      windowSeconds: 6,
      durationMs: 1200,
      dataLen: 12_044,
      base64Bytes: 16_060,
      inputSampleRate: 48_000,
      normalizedSampleRate: 16_000,
    });

    emitAudioSegmentDecisionTrace(logger, {
      providerId: 'tencent-asr',
      sessionMode: 'sentence_window_commit',
      segmentKind: 'commit',
      decision: 'TRUNCATED',
      triggerReason: 'max_payload_guard',
      windowSeconds: 52,
      durationMs: 28_000,
      dataLen: 2_900_000,
      base64Bytes: 3_866_668,
      inputSampleRate: 32_000,
      normalizedSampleRate: 16_000,
      speechSegmentsCount: 2,
      totalSpeechMs: 10_200,
      removedSilenceMs: 21_500,
    });

    expect(logger.info).toHaveBeenNthCalledWith(
      1,
      '[audio-core] segment decision',
      expect.objectContaining({
        providerId: 'openai',
        sessionMode: 'continuous_stream',
        segmentKind: 'partial',
        decision: 'OK',
        base64Bytes: 16_060,
      })
    );
    expect(logger.info).toHaveBeenNthCalledWith(
      2,
      '[audio-core] segment decision',
      expect.objectContaining({
        providerId: 'tencent-asr',
        sessionMode: 'sentence_window_commit',
        segmentKind: 'commit',
        decision: 'TRUNCATED',
        speechSegmentsCount: 2,
        removedSilenceMs: 21_500,
      })
    );
  });
});
