// 将 preload 在线 STT 配置映射为单个统一 audio-core Engine 实例。

import { createSpeechAudioProcessingEngine } from 'lib/audio-core/pipeline/SpeechAudioProcessingEngine';
import type { SpeechVadConfig } from 'lib/audio-core/pipeline/SpeechVadStateMachine';
import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';

/** 创建在线统一处理实例所需的运行时参数。 */
export type SttOnlineProcessingEngineInput = {
  /** 在线轨道最多保留的秒数。 */
  maxSeconds: number;
  /** 捕获 PCM 的固定格式。 */
  format: AudioFormat;
  /** 当前捕获的物理音频来源。 */
  source: SttAudioInput['source'];
  /** 是否启用在线 Silero 异步精修。 */
  sileroRefineEnabled: boolean;
  /** VAD 片段前后保留的 padding，单位毫秒。 */
  paddingMs: number;
  /** 在线 VAD 状态机参数。 */
  vad: SpeechVadConfig;
};

/**
 * 创建 STT 使用的单一在线处理实例。
 * @param input 在线窗口、PCM 格式、来源和 VAD 策略。
 */
export const createSttOnlineProcessingEngine = (
  input: SttOnlineProcessingEngineInput
) => {
  const engine = createSpeechAudioProcessingEngine({
    profile: 'stt_online',
    format: input.format,
    source: input.source,
    policy: {
      maxBufferedSeconds: input.maxSeconds,
      sileroRefineEnabled: input.sileroRefineEnabled,
      paddingMs: input.paddingMs,
      minSpeechMs: input.vad.minSpeechMs,
      mergeGapMs: input.vad.mergeGapMs ?? 0,
    },
  });

  return {
    /** 统一 Engine 本体，用于策略诊断和后续能力扩展。 */
    engine,
    /** 在线提交、试听和 refine patch 共用的在线轨道。 */
    cloudTrack: engine.onlineTrack,
    /** 与在线轨道属于同一 Engine 生命周期的 VAD 状态机。 */
    onlineVad: engine.createOnlineVadStateMachine(input.vad),
  };
};

export type SttOnlineProcessingEngine = ReturnType<
  typeof createSttOnlineProcessingEngine
>;
