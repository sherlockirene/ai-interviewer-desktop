import {
  type SttTuningConfig,
  normalizeSttTuningConfig,
} from 'shared/stt/sttTuningConfig';
import type { SttListenConfig } from 'shared/stt/types';
import {
  type SentenceVadRuntimeConfig,
  resolveMinSpeechMs,
  resolveWindowSeconds,
} from './runtimeConfig';

// Resolve start-time runtime configs for STT batch controller.

export type StartRuntimeDefaults = {
  /** 中文：默认句窗时长，单位为秒。 */
  windowSeconds: number;
  /** 中文：是否删除句首静音。 */
  trimLeadingSilence: boolean;
  /** 中文：最短有效语音时长，单位为毫秒。 */
  minSpeechMs: number;
  /** 中文：句级 VAD 使用的引擎。 */
  vadEngine: SentenceVadRuntimeConfig['engine'];
  /** 中文：是否启用紧凑 VAD 路径。 */
  vadCompactEnabled: boolean;
};

/** 中文：解析一次 STT 批处理启动所需的运行时参数。 */
export const resolveStartRuntimeConfig = (input: {
  /** 中文：本次会话在设置边界冻结的中性 STT 配置。 */
  config?: SttListenConfig;
  /** 中文：当前环境提供的 STT 调优默认值。 */
  defaults: StartRuntimeDefaults;
}): {
  /** 中文：归一化后的 STT 调优参数。 */
  tuningConfig: SttTuningConfig;
  /** 中文：句窗提交策略的运行时参数。 */
  sentenceWindowConfig: {
    /** 中文：句窗时长，单位为秒。 */
    windowSeconds: number;
    /** 中文：是否删除句首静音。 */
    trimLeadingSilence: boolean;
    /** 中文：最短有效语音时长，单位为毫秒。 */
    minSpeechMs: number;
  };
  /** 中文：句级 VAD 的运行时参数。 */
  sentenceVadConfig: SentenceVadRuntimeConfig;
  /** 中文：本次会话冻结的中性音频采集来源。 */
  captureSource: 'system' | 'device';
} => {
  const config = input.config;
  const tuningConfig = normalizeSttTuningConfig(config?.sttTuningConfig);
  return {
    tuningConfig,
    sentenceWindowConfig: {
      windowSeconds: resolveWindowSeconds(
        config?.sttTuningConfig?.captureWindowSec ??
          config?.sentenceWindowSec ??
          tuningConfig.captureWindowSec
      ),
      trimLeadingSilence:
        config?.sentenceTrimLeadingSilence ?? input.defaults.trimLeadingSilence,
      minSpeechMs: resolveMinSpeechMs(
        config?.sttTuningConfig?.minSpeechMs ?? config?.sentenceMinSpeechMs
      ),
    },
    sentenceVadConfig: {
      engine: config?.vadEngine ?? input.defaults.vadEngine,
      compactEnabled:
        config?.vadCompactEnabled ?? input.defaults.vadCompactEnabled,
    },
    captureSource:
      config?.audioSource === 'microphone' ||
      config?.audioSource === 'audio_device'
        ? 'device'
        : 'system',
  };
};
