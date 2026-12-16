// 统一语音音频处理引擎的业务无关契约。

import type { AudioFormat } from 'shared/audio/types';
import type { SttAudioInput } from 'shared/stt/types';
import type { VadProvider } from '../vad';

/** 复盘证据至少保留 300ms 有效片段，过滤带 padding 的短促持续噪声。 */
export const REPLAY_EVIDENCE_MIN_SPEECH_MS = 300;

/** 复盘证据语音片段前后保留的上下文时长，单位毫秒。 */
export const REPLAY_EVIDENCE_PADDING_MS = 80;

/** 复盘证据相邻语音片段允许合并的最大间隔，单位毫秒。 */
export const REPLAY_EVIDENCE_MERGE_GAP_MS = 240;

/** 统一音频处理场景；场景只决定生命周期和保留策略。 */
export type SpeechAudioProcessingProfile = 'stt_online' | 'replay_evidence';

/** 统一音频处理策略；所有数值在进入具体算法前完成归一化。 */
export type SpeechAudioProcessingPolicy = {
  /** 当前实例的处理场景。 */
  profile: SpeechAudioProcessingProfile;
  /** 在线时间轴最多保留的秒数；复盘证据场景禁止设置。 */
  maxBufferedSeconds?: number;
  /** 是否允许使用 Silero 异步精修。 */
  sileroRefineEnabled: boolean;
  /** 单段语音前后保留的 padding，单位毫秒。 */
  paddingMs: number;
  /** 小于此时长的语音候选按 profile 策略过滤，单位毫秒。 */
  minSpeechMs: number;
  /** 相邻语音片段允许合并的最大间隔，单位毫秒。 */
  mergeGapMs: number;
};

/** 创建 replay_evidence 公共策略时允许宿主选择的 VAD 精修能力。 */
export type ReplayEvidencePolicyOptions = {
  /** 中文：是否启用宿主注入的 Silero 异步精修。 */
  sileroRefineEnabled: boolean;
};

/** 创建统一的 replay_evidence 数值策略，避免不同宿主复制参数。 */
export const createReplayEvidencePolicy = (
  /** 中文：只允许宿主声明 VAD 精修能力，公共分段参数由 audio-core 统一管理。 */
  options: ReplayEvidencePolicyOptions
): Omit<SpeechAudioProcessingPolicy, 'profile'> => ({
  sileroRefineEnabled: options.sileroRefineEnabled,
  paddingMs: REPLAY_EVIDENCE_PADDING_MS,
  minSpeechMs: REPLAY_EVIDENCE_MIN_SPEECH_MS,
  mergeGapMs: REPLAY_EVIDENCE_MERGE_GAP_MS,
});

/** 创建统一音频处理实例所需的参数。 */
export type SpeechAudioProcessingEngineInput = {
  /** 当前实例的处理场景。 */
  profile: SpeechAudioProcessingProfile;
  /** 输入 PCM 的采集格式。 */
  format: AudioFormat;
  /** 输入音频来源；只保留音频事实，不包含卡片语义。 */
  source: SttAudioInput['source'];
  /** 当前实例使用的算法和保留策略。 */
  policy: Omit<SpeechAudioProcessingPolicy, 'profile'>;
  /** 可选 VAD provider；Silero 等运行时相关实现由进程边界注入。 */
  vadProviders?: {
    /** 可替换的 energy provider；省略时使用 audio-core 默认实现。 */
    energy?: VadProvider;
    /** 可选 Silero provider；未注入时按策略降级到 energy。 */
    silero?: VadProvider;
  };
};
