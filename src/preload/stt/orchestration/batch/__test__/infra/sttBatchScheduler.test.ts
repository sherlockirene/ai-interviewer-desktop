import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  schedulerRegressionFixtures,
} from 'lib/audio-core/policy/__test__/sentencePayloadRegressionFixtures';
import { getSttProviderCapability } from 'shared/stt/providerCapabilities';
import { SttBatchScheduler } from '../../infra/scheduler';

const { loggerInfoMock, loggerWarnMock, dumpSentenceCommitAudioMock } = vi.hoisted(() => ({
  loggerInfoMock: vi.fn(),
  loggerWarnMock: vi.fn(),
  dumpSentenceCommitAudioMock: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('preload/logger', () => ({
  preloadLogger: {
    info: loggerInfoMock,
    warn: loggerWarnMock,
  },
}));

vi.mock('../../../../runtime/execution/sttDebugAudioDump', () => ({
  dumpSentenceCommitAudio: dumpSentenceCommitAudioMock,
}));

const toExpectedDurationMs = (byteLength: number, sampleRate: number): number => {
  const pcmBytes = Math.max(0, byteLength - 44);
  const sampleCount = pcmBytes / 2;
  return Math.round((sampleCount / sampleRate) * 1000);
};

const toExpectedBase64Bytes = (byteLength: number): number =>
  byteLength <= 0 ? 0 : Math.ceil(byteLength / 3) * 4;

const createInput = (byteLength: number, sampleRate = 16_000) => ({
  audio: new Uint8Array(byteLength),
  format: { sampleRate, channels: 1, bitDepth: 16 as const },
  mimeType: 'audio/wav' as const,
  source: 'system' as const,
});

describe('SttBatchScheduler', () => {
  const originalSileroShadow = process.env.AUDIO_VAD_SILERO_SHADOW_ENABLED;
  const originalVadEngine = process.env.AUDIO_VAD_ENGINE;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AUDIO_VAD_SILERO_SHADOW_ENABLED = 'false';
    process.env.AUDIO_VAD_ENGINE = 'energy';
  });

  afterEach(() => {
    if (typeof originalSileroShadow === 'string') {
      process.env.AUDIO_VAD_SILERO_SHADOW_ENABLED = originalSileroShadow;
    } else {
      process.env.AUDIO_VAD_SILERO_SHADOW_ENABLED = undefined;
    }
    if (typeof originalVadEngine === 'string') {
      process.env.AUDIO_VAD_ENGINE = originalVadEngine;
    } else {
      process.env.AUDIO_VAD_ENGINE = undefined;
    }
  });

  it.each(schedulerRegressionFixtures)(
    'regression fixture: $id',
    async fixture => {
    const commitSnapshotMock = vi.fn();
    for (const snapshot of fixture.commitSnapshots) {
      commitSnapshotMock.mockReturnValueOnce(snapshot);
    }

    const publishEventMock = vi.fn(() => true);
    const transcribeMock = vi.fn().mockResolvedValue({ text: 'ok' });
    const scheduler = new SttBatchScheduler({
      getProviderId: () => 'tencent-asr',
      /** 中文：测试沿用 Tencent 注册描述中的音频上限。 */
      getMaxAudioBytes: () =>
        getSttProviderCapability('tencent-asr').services[0]?.maxAudioBytes,
      buffer: {
        getSnapshot: vi.fn().mockReturnValue(fixture.beforeTrim),
        getCommitSnapshot: commitSnapshotMock,
        getLastCommitVadStats: vi.fn().mockReturnValue(fixture.vadStats),
      } as never,
      executeTranscription: (input, options) =>
        transcribeMock(input, options),
      publishEvent: publishEventMock,
      isAbortError: () => false,
      mapProviderError: () => ({ code: 'retryable' }),
    });

    await scheduler.runCommitTranscription({
      windowSeconds: fixture.windowSeconds,
      trimLeadingSilence: true,
      minSpeechMs: 300,
      audioCoreMetrics: {
        inputSampleRate: fixture.expectedInputSampleRate,
        normalizedSampleRate: fixture.expectedNormalizedSampleRate,
        resampledFrames: 1_000,
        droppedFrames: 32,
      },
    });

    expect(loggerInfoMock).toHaveBeenCalledWith(
      '[audio-core] sentence policy decision',
      expect.objectContaining({
        decision: fixture.expectedDecision,
        windowSeconds: fixture.expectedEffectiveWindowSeconds,
      })
    );
    expect(loggerInfoMock).toHaveBeenCalledWith(
      '[audio-core] segment decision',
      expect.objectContaining({
        providerId: 'tencent-asr',
        sessionMode: 'sentence_window_commit',
        segmentKind: 'commit',
        decision: fixture.expectedDecision,
        windowSeconds: fixture.expectedEffectiveWindowSeconds,
        inputSampleRate: fixture.expectedInputSampleRate,
        normalizedSampleRate: fixture.expectedNormalizedSampleRate,
      })
    );

    if (fixture.shouldCallProvider) {
      const finalInput = fixture.commitSnapshots[fixture.commitSnapshots.length - 1];
      expect(transcribeMock).toHaveBeenCalledTimes(1);
      expect(publishEventMock).toHaveBeenCalledWith(
        expect.objectContaining({ phase: 'final', text: 'ok' })
      );
      if (!finalInput) {
        throw new Error('finalInput should not be null');
      }
      const providerInput = transcribeMock.mock.calls[0]?.[0];
      expect(providerInput?.audio).toBe(finalInput.audio);
      expect(providerInput?.format).toEqual(finalInput.format);
      expect(providerInput?.mimeType).toBe(finalInput.mimeType);
      expect(providerInput?.source).toBe(finalInput.source);
      expect(transcribeMock.mock.calls[0]?.[1]).toEqual({
        /** 中文：调度器生成的请求编号，用于本次句窗请求观测。 */
        requestId: expect.stringMatching(/^stt-batch-/),
        /** 中文：公共执行链识别当前是句窗提交。 */
        mode: 'sentence_window_commit',
        /** 中文：本次执行只描述句窗提交操作，不携带会话身份。 */
        operation: 'commit',
      });
      expect(loggerInfoMock).toHaveBeenCalledWith(
        '[stt] sentence commit trim stats',
        expect.objectContaining({
          sentToProviderBytes: fixture.expectedSentBytes,
          sentToProviderBase64Bytes: toExpectedBase64Bytes(
            fixture.expectedSentBytes
          ),
          sentToProviderDurationMs: toExpectedDurationMs(
            fixture.expectedSentBytes,
            finalInput.format.sampleRate
          ),
          inputSampleRate: fixture.expectedInputSampleRate,
          normalizedSampleRate: fixture.expectedNormalizedSampleRate,
          speechSegmentsCount: fixture.vadStats.speechSegmentsCount,
          removedSilenceMs: fixture.vadStats.removedSilenceMs,
        })
      );
    } else {
      expect(transcribeMock).not.toHaveBeenCalled();
      expect(publishEventMock).toHaveBeenCalledWith(
        expect.objectContaining({
          phase: 'error',
          text: '',
          error: expect.objectContaining({
            code: 'retryable',
            reason: fixture.expectedErrorReason,
          }),
        })
      );
      if (fixture.expectedDecision === 'TOO_LONG' || fixture.expectedDecision === 'TOO_LARGE') {
        expect(loggerWarnMock).toHaveBeenCalledWith(
          '[stt] sentence commit payload too large',
          expect.objectContaining({
            decision: fixture.expectedDecision,
          })
        );
      }
    }

    if (
      fixture.expectedDecision === 'TOO_LARGE' ||
      fixture.expectedDecision === 'TOO_LONG'
    ) {
      expect(dumpSentenceCommitAudioMock).not.toHaveBeenCalled();
    } else {
      expect(dumpSentenceCommitAudioMock).toHaveBeenCalledWith(
        expect.objectContaining({
          providerId: 'tencent-asr',
          metrics: expect.objectContaining({
            inputSampleRate: fixture.expectedInputSampleRate,
            normalizedSampleRate: fixture.expectedNormalizedSampleRate,
            speechSegmentsCount: fixture.vadStats.speechSegmentsCount,
            totalSpeechMs: fixture.vadStats.totalSpeechMs,
            removedSilenceMs: fixture.vadStats.removedSilenceMs,
          }),
        })
      );
    }
    },
    60_000
  );

  it('keeps scheduler regression fixture stable across repeated runs', async () => {
    const fixture = schedulerRegressionFixtures.find(
      candidate => candidate.id === 'ok-short-speech'
    );
    if (!fixture) {
      throw new Error('fixture not found');
    }

    for (let run = 0; run < 3; run += 1) {
      vi.clearAllMocks();
      const transcribeMock = vi.fn().mockResolvedValue({ text: 'ok' });
      const scheduler = new SttBatchScheduler({
        getProviderId: () => 'tencent-asr',
        /** 中文：重复运行测试沿用 Tencent 注册描述中的音频上限。 */
        getMaxAudioBytes: () =>
          getSttProviderCapability('tencent-asr').services[0]?.maxAudioBytes,
        buffer: {
          getSnapshot: vi.fn().mockReturnValue(fixture.beforeTrim),
          getCommitSnapshot: vi
            .fn()
            .mockReturnValueOnce(fixture.commitSnapshots[0]),
          getLastCommitVadStats: vi.fn().mockReturnValue(fixture.vadStats),
        } as never,
        executeTranscription: (input, options) =>
          transcribeMock(input, options),
        publishEvent: vi.fn(() => true),
        isAbortError: () => false,
        mapProviderError: () => ({ code: 'retryable' }),
      });
      await scheduler.runCommitTranscription({
        windowSeconds: fixture.windowSeconds,
        trimLeadingSilence: true,
        minSpeechMs: 300,
      });
      expect(transcribeMock).toHaveBeenCalledTimes(1);
      expect(loggerInfoMock).toHaveBeenCalledWith(
        '[audio-core] sentence policy decision',
        expect.objectContaining({
          decision: 'OK',
        })
      );
    }
  });

  it('使用运行时 Registry 提供的 Provider 音频上限，而不是共享静态能力表', async () => {
    const input = createInput(100);
    const transcribeMock = vi.fn().mockResolvedValue({ text: 'should-not-run' });
    const publishEventMock = vi.fn(() => true);
    const scheduler = new SttBatchScheduler({
      /** 中文：测试 Provider 未写入共享内置能力表，只存在于运行时 Registry。 */
      getProviderId: () => 'future-stt-provider',
      /** 中文：模拟 Registry 为该 Provider 声明 16 字节的单次上限。 */
      getMaxAudioBytes: () => 16,
      buffer: {
        /** 中文：句窗策略读取未裁剪音频快照。 */
        getSnapshot: vi.fn().mockReturnValue(input),
        /** 中文：句窗策略读取同一份提交快照。 */
        getCommitSnapshot: vi.fn().mockReturnValue(input),
      } as never,
      executeTranscription: (audio, options) =>
        transcribeMock(audio, options),
      publishEvent: publishEventMock,
      isAbortError: () => false,
      mapProviderError: () => ({ code: 'retryable' }),
    });

    await scheduler.runCommitTranscription({});

    expect(transcribeMock).not.toHaveBeenCalled();
    expect(publishEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        phase: 'error',
        error: expect.objectContaining({ reason: 'audio_payload_too_large' }),
      })
    );
  });

  it('emits segment decision trace for partial streaming snapshots', async () => {
    const input = createInput(12_044, 16_000);
    const transcribeMock = vi.fn().mockResolvedValue({ text: 'partial' });
    const scheduler = new SttBatchScheduler({
      getProviderId: () => 'openai',
      /** 中文：OpenAI 能力没有句窗大小限制。 */
      getMaxAudioBytes: () =>
        getSttProviderCapability('openai').services[0]?.maxAudioBytes,
      buffer: {
        getSnapshot: vi.fn().mockReturnValue(input),
      } as never,
      executeTranscription: (input, options) =>
        transcribeMock(input, options),
      publishEvent: vi.fn(() => true),
      isAbortError: () => false,
      mapProviderError: () => ({ code: 'retryable' }),
    });

    await scheduler.runPartialTranscription();

    expect(loggerInfoMock).toHaveBeenCalledWith(
      '[audio-core] segment decision',
      expect.objectContaining({
        providerId: 'openai',
        sessionMode: 'continuous_stream',
        segmentKind: 'partial',
        decision: 'OK',
        windowSeconds: 6,
        dataLen: 12_044,
      })
    );
    expect(transcribeMock).toHaveBeenCalledWith(
      input,
      expect.objectContaining({
        mode: 'continuous_stream',
        operation: 'partial',
        requestId: expect.stringMatching(/^stt-batch-/),
      })
    );
  });

  it('emits segment decision trace for final streaming snapshots', async () => {
    const input = createInput(18_044, 16_000);
    const transcribeMock = vi.fn().mockResolvedValue({ text: 'final' });
    const scheduler = new SttBatchScheduler({
      getProviderId: () => 'openai',
      /** 中文：OpenAI 能力没有句窗大小限制。 */
      getMaxAudioBytes: () =>
        getSttProviderCapability('openai').services[0]?.maxAudioBytes,
      buffer: {
        getSnapshot: vi.fn().mockReturnValue(input),
      } as never,
      executeTranscription: (input, options) =>
        transcribeMock(input, options),
      publishEvent: vi.fn(() => true),
      isAbortError: () => false,
      mapProviderError: () => ({ code: 'retryable' }),
    });

    await scheduler.runFinalTranscription();

    expect(loggerInfoMock).toHaveBeenCalledWith(
      '[audio-core] segment decision',
      expect.objectContaining({
        providerId: 'openai',
        sessionMode: 'continuous_stream',
        segmentKind: 'final',
        decision: 'OK',
        windowSeconds: null,
        dataLen: 18_044,
      })
    );
    expect(transcribeMock).toHaveBeenCalledWith(
      input,
      expect.objectContaining({
        mode: 'continuous_stream',
        operation: 'final',
        requestId: expect.stringMatching(/^stt-batch-/),
      })
    );
  });

  it('通过会话执行端口提交每一种 STT 音频操作', async () => {
    const input = createInput(12_044, 16_000);
    const executeTranscription = vi.fn().mockResolvedValue({ text: 'session' });
    const scheduler = new SttBatchScheduler({
      getProviderId: () => 'openai',
      /** 中文：OpenAI 能力没有句窗大小限制。 */
      getMaxAudioBytes: () =>
        getSttProviderCapability('openai').services[0]?.maxAudioBytes,
      buffer: {
        getSnapshot: vi.fn().mockReturnValue(input),
      } as never,
      executeTranscription,
      publishEvent: vi.fn(() => true),
      isAbortError: () => false,
      mapProviderError: () => ({ code: 'retryable' }),
    });

    await scheduler.runPartialTranscription();

    expect(executeTranscription).toHaveBeenCalledWith(
      input,
      expect.objectContaining({
        mode: 'continuous_stream',
        operation: 'partial',
      }),
      expect.objectContaining({
        requestId: expect.stringMatching(/^stt-batch-/),
      })
    );
  });
});
