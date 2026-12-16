// Shared audio types used across capture, recording, and tests.

/** 音频物理来源；remote 表示会议对方声音，local 表示本机麦克风声音。 */
export type AudioParty = 'remote' | 'local';

/** 音频证据处理状态；独立于卡片绑定状态，便于旧数据兼容和失败恢复。 */
export type AudioEvidenceProcessingState = {
  /** 当前处理阶段；raw_fallback 表示保留了可播放原始音频。 */
  status: 'processing' | 'ready' | 'raw_fallback' | 'error';
  /** 统一音频处理算法版本。 */
  version?: number;
  /** 处理完成时间。 */
  completedAt?: number;
  /** 可稳定筛选的处理错误码，不存储底层错误堆栈。 */
  errorCode?: string;
};

/** 音频处理完成后的业务无关事实；由统一 VAD/音频优化链路产出。 */
export type CapturedAudioSegmentFacts = {
  /** 音频片段 ID；用于去重和排查绑定问题。 */
  segmentId: string;
  /** 原始片段时长，单位秒。 */
  durationSec: number;
  /** VAD 后有效语音时长，单位秒。 */
  effectiveSpeechSec: number;
  /** VAD compact 移除的静音时长，单位毫秒。 */
  removedSilenceMs?: number;
  /** VAD 检测到的语音片段数量。 */
  speechSegmentsCount?: number;
  /** 本地复盘音频实际使用的 VAD 引擎。 */
  vadEngine?: 'energy' | 'silero';
  /** 是否启用 VAD compact 输出。 */
  compactEnabled?: boolean;
  /** 最终输出为 compact 还是 raw fallback。 */
  outputKind?: 'compact' | 'raw_fallback';
  /** 统一音频处理算法版本。 */
  processingVersion?: number;
  /** 显式音频处理状态；旧数据缺失时由输出类型兼容推导。 */
  processingState?: AudioEvidenceProcessingState;
  /** 底层音频存储引用；不得包含原始音频内容。 */
  storageRef: string;
  /** 音频捕获完成时间。 */
  capturedAt: number;
  /** 采集配置摘要；不得包含密钥或完整音频内容。 */
  captureConfig: Record<string, string | number | boolean>;
};

/** 一次物理音频捕获的中性结果；目标卡片仅在提交瞬间决定。 */
export type CapturedAudioSegmentInput = CapturedAudioSegmentFacts & {
  /** 音频物理来源。 */
  audioParty: AudioParty;
};

export type AudioFormat = {
  sampleRate: number;
  channels: number;
  bitDepth: 16;
};

/** 中文：音频业务来源；独立于 Provider、资源来源和计费方式。 */
export type AudioSourceKind =
  | 'microphone'
  | 'system_audio'
  | 'audio_device'
  | 'recording';

export type AudioChunk = {
  format: AudioFormat;
  data: Int16Array;
  timestamp: number;
  source: 'system' | 'device';
};

export type AudioCaptureConfig = {
  sampleRate?: number;
  channels?: number;
  chunkSize?: number;
  deviceId?: string;
  mode?: 'system' | 'device';
  /** 中文：本次采集或读取使用的中性音频来源；由设置/业务边界显式提供。 */
  audioSource?: AudioSourceKind;
};

export type AudioCaptureState = 'idle' | 'running' | 'stopped' | 'error';

export type AudioInputDevice = {
  deviceId: string;
  label: string;
  groupId?: string;
  kind: 'audioinput';
};
