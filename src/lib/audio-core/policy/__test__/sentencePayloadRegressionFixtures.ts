import type { SttAudioInput } from 'shared/stt/types';
import type { CommitVadStats } from 'lib/audio-core/segmenter/sentenceWindowSegmenter';

/** 中文：回归测试注入的 Provider 单次音频字节上限。 */
export const SENTENCE_AUDIO_LIMIT_BYTES = 3 * 1024 * 1024;

const createInput = (
  /** 中文：测试音频字节数。 */
  size: number,
  /** 中文：测试音频采样率，单位为 Hz。 */
  sampleRate = 16_000,
  /** 中文：测试音频来源。 */
  source: 'system' | 'device' = 'system'
): SttAudioInput => ({
  audio: new Uint8Array(size),
  format: { sampleRate, channels: 1, bitDepth: 16 },
  mimeType: 'audio/wav',
  source,
});

export type PolicyRegressionFixture = {
  /** 中文：回归场景稳定名称。 */
  id: string;
  /** 中文：句窗策略输入的窗口时长，单位为秒。 */
  windowSeconds?: number;
  /** 中文：按顺序返回给快照读取器的音频结果。 */
  snapshots: Array<SttAudioInput | null>;
  /** 中文：预期的句窗策略决策。 */
  expectedDecision: 'OK' | 'TRUNCATED' | 'EMPTY' | 'TOO_LARGE' | 'TOO_LONG';
  /** 中文：预期的策略触发原因。 */
  expectedTriggerReason: string | null;
  /** 中文：预期最终采用的窗口时长，单位为秒。 */
  expectedEffectiveWindowSeconds: number | undefined;
  /** 中文：预期读取音频快照的次数。 */
  expectedCalls: number;
};

export const policyRegressionFixtures: PolicyRegressionFixture[] = [
  {
    id: 'ok-short-speech',
    windowSeconds: 60,
    snapshots: [createInput(2_000_000)],
    expectedDecision: 'OK',
    expectedTriggerReason: null,
    expectedEffectiveWindowSeconds: 60,
    expectedCalls: 1,
  },
  {
    id: 'truncated-long-pause',
    windowSeconds: 60,
    snapshots: [createInput(3_579_564, 32_000), createInput(2_900_000, 32_000)],
    expectedDecision: 'TRUNCATED',
    expectedTriggerReason: 'max_payload_guard',
    expectedEffectiveWindowSeconds: 52,
    expectedCalls: 2,
  },
  {
    id: 'too-large-min-window',
    windowSeconds: 1,
    snapshots: [createInput(3_300_000)],
    expectedDecision: 'TOO_LARGE',
    expectedTriggerReason: 'max_payload_guard',
    expectedEffectiveWindowSeconds: 1,
    expectedCalls: 1,
  },
  {
    id: 'too-long-after-shrink',
    windowSeconds: 60,
    snapshots: [createInput(5_000_000, 32_000), createInput(3_300_000, 32_000)],
    expectedDecision: 'TOO_LONG',
    expectedTriggerReason: 'max_payload_guard',
    expectedEffectiveWindowSeconds: 37,
    expectedCalls: 2,
  },
  {
    id: 'empty-after-vad',
    windowSeconds: 60,
    snapshots: [null],
    expectedDecision: 'EMPTY',
    expectedTriggerReason: 'empty_audio',
    expectedEffectiveWindowSeconds: 60,
    expectedCalls: 1,
  },
];

export type SchedulerRegressionFixture = {
  /** 中文：回归场景稳定名称。 */
  id: string;
  /** 中文：调度器使用的句窗时长，单位为秒。 */
  windowSeconds: number;
  /** 中文：VAD 前的原始音频快照。 */
  beforeTrim: SttAudioInput | null;
  /** 中文：按顺序返回给 commit 策略的音频快照。 */
  commitSnapshots: Array<SttAudioInput | null>;
  /** 中文：预期的句窗策略决策。 */
  expectedDecision: 'OK' | 'TRUNCATED' | 'EMPTY' | 'TOO_LARGE' | 'TOO_LONG';
  /** 中文：是否应该真正调用 Provider。 */
  shouldCallProvider: boolean;
  /** 中文：预期的错误原因。 */
  expectedErrorReason?: string;
  /** 中文：预期最终采用的窗口时长，单位为秒。 */
  expectedEffectiveWindowSeconds: number | null;
  /** 中文：预期发给 Provider 的音频字节数。 */
  expectedSentBytes: number;
  /** 中文：输入音频采样率，单位为 Hz。 */
  expectedInputSampleRate: number | null;
  /** 中文：归一化音频采样率，单位为 Hz。 */
  expectedNormalizedSampleRate: number | null;
  /** 中文：预期的 VAD 统计信息。 */
  vadStats: CommitVadStats;
};

export const schedulerRegressionFixtures: SchedulerRegressionFixture[] = [
  {
    id: 'ok-short-speech',
    windowSeconds: 60,
    beforeTrim: createInput(3_244, 16_000),
    commitSnapshots: [createInput(2_044, 16_000)],
    expectedDecision: 'OK',
    shouldCallProvider: true,
    expectedEffectiveWindowSeconds: 60,
    expectedSentBytes: 2_044,
    expectedInputSampleRate: 48_000,
    expectedNormalizedSampleRate: 16_000,
    vadStats: {
      speechSegmentsCount: 1,
      totalSpeechMs: 63,
      removedSilenceMs: 80,
      paddingMs: 120,
    },
  },
  {
    id: 'truncated-long-pause',
    windowSeconds: 60,
    beforeTrim: createInput(3_579_564, 32_000),
    commitSnapshots: [createInput(3_579_564, 32_000), createInput(2_900_000, 32_000)],
    expectedDecision: 'TRUNCATED',
    shouldCallProvider: true,
    expectedEffectiveWindowSeconds: 52,
    expectedSentBytes: 2_900_000,
    expectedInputSampleRate: 32_000,
    expectedNormalizedSampleRate: 16_000,
    vadStats: {
      speechSegmentsCount: 2,
      totalSpeechMs: 10_200,
      removedSilenceMs: 21_500,
      paddingMs: 120,
    },
  },
  {
    id: 'too-large-min-window',
    windowSeconds: 1,
    beforeTrim: createInput(3_300_000, 16_000),
    commitSnapshots: [createInput(3_300_000, 16_000)],
    expectedDecision: 'TOO_LARGE',
    shouldCallProvider: false,
    expectedErrorReason: 'audio_payload_too_large',
    expectedEffectiveWindowSeconds: 1,
    expectedSentBytes: 0,
    expectedInputSampleRate: 16_000,
    expectedNormalizedSampleRate: 16_000,
    vadStats: {
      speechSegmentsCount: 1,
      totalSpeechMs: 1_000,
      removedSilenceMs: 0,
      paddingMs: 120,
    },
  },
  {
    id: 'too-long-after-shrink',
    windowSeconds: 60,
    beforeTrim: createInput(5_000_000, 32_000),
    commitSnapshots: [createInput(5_000_000, 32_000), createInput(3_300_000, 32_000)],
    expectedDecision: 'TOO_LONG',
    shouldCallProvider: false,
    expectedErrorReason: 'audio_too_long',
    expectedEffectiveWindowSeconds: 37,
    expectedSentBytes: 0,
    expectedInputSampleRate: 32_000,
    expectedNormalizedSampleRate: 16_000,
    vadStats: {
      speechSegmentsCount: 3,
      totalSpeechMs: 16_500,
      removedSilenceMs: 31_200,
      paddingMs: 120,
    },
  },
  {
    id: 'empty-after-vad',
    windowSeconds: 60,
    beforeTrim: createInput(2_044, 16_000),
    commitSnapshots: [null],
    expectedDecision: 'EMPTY',
    shouldCallProvider: false,
    expectedErrorReason: 'empty_audio',
    expectedEffectiveWindowSeconds: 60,
    expectedSentBytes: 0,
    expectedInputSampleRate: 16_000,
    expectedNormalizedSampleRate: 16_000,
    vadStats: {
      speechSegmentsCount: 0,
      totalSpeechMs: 0,
      removedSilenceMs: 128,
      paddingMs: 120,
    },
  },
];
