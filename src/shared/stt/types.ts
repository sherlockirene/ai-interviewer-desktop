// Shared STT types and provider contracts for transcription modules.
import type { AppError, AppErrorCode } from 'shared/appError';
import type { AudioFormat, AudioSourceKind } from 'shared/audio/types';
import type { SttTuningConfig } from './sttTuningConfig';

/**
 * Supported STT provider identifiers for runtime selection.
 */
export type SttProviderId =
  | 'macos'
  | 'openai'
  | 'tencent-asr'
  /** 中文：随桌面应用发布的本地 sherpa-onnx 流式 STT。 */
  | 'local-sherpa-onnx'
  /** 中文：仅开发/测试环境暴露的 Server 长连接 STT mock。 */
  | 'aliyun-stt-mock';

/** 中文：设置页和 STT Adapter 共用的凭证校验请求，不携带 Provider 专属方法名。 */
export type SttCredentialValidationRequest = Readonly<{
  /** 中文：本次要校验凭证的 STT Provider 标识。 */
  providerId: string;
  /** 中文：本次要校验凭证的 Provider 下 Service 标识。 */
  serviceId: string;
  /** 中文：凭证对应的 BYOK 或 Server 来源。 */
  source: 'byok' | 'server';
  /** 中文：由设置层按 Provider 表单组装的凭证字段，公共层不解释字段含义。 */
  credentials: Readonly<Record<string, unknown>>;
}>;

/** 中文：STT Adapter 返回的统一凭证校验结果。 */
export type SttCredentialValidationResult =
  | Readonly<{ ok: true }>
  | Readonly<{ ok: false; error?: Pick<AppError, 'code' | 'reason'> }>;

/** 中文：统一 STT 事件携带的 Provider 诊断元数据；业务不依赖 raw 字段做选择。 */
export type SttEventProviderMeta = Readonly<{
  /** 中文：产生该事件的 Provider 标识。 */
  providerId: SttProviderId | string;
  /** 中文：仅供归一化、诊断和回放使用的原始 Provider 事件。 */
  raw?: unknown;
}>;

/** 中文：跨 Preload 与 Renderer 传递的 STT 事件会话身份。 */
export type SttEventContext = Readonly<{
  /** 中文：产生该事件的 STT 会话代际；用于丢弃迟到旧事件。 */
  sessionGeneration: number;
  /** 中文：产生该事件的业务会话或窗口作用域；用于并发隔离。 */
  scopeKey?: string;
  /** 中文：产生该事件的 STT 会话唯一标识；用于跨进程关联。 */
  sessionId?: string;
}>;

/** 中文：跨进程 STT 会话事件必须具备的完整身份字段。 */
export type SttSessionEventContext = SttEventContext &
  Readonly<{
    /** 中文：事件所属的业务会话或窗口作用域。 */
    scopeKey: string;
    /** 中文：事件所属的 STT 会话唯一标识。 */
    sessionId: string;
  }>;

/** 中文：识别结果所属的稳定分段身份；用于通用去重，不绑定任何 Provider。 */
export type SttTranscriptSegmentIdentity = Readonly<{
  /** 中文：产生该分段的 STT 会话身份。 */
  sessionId: string;
  /** 中文：同一会话内稳定的识别分段编号。 */
  segmentId: number;
  /** 中文：该分段在 Provider 侧的修订版本；没有修订概念时为空。 */
  revision?: number;
}>;

/** 中文：发送时已经退休的识别分段水位；边界后的文本必须进入更高分段。 */
export type SttTranscriptBoundary = Readonly<{
  /** 中文：产生分段的 STT 会话唯一标识。 */
  sessionId: string;
  /** 中文：本次发送边界退休的分段编号。 */
  segmentId: number;
}>;

/** 中文：实时问题的确认文本与已退休的分段水位，供业务隔离迟到事件。 */
export type SttFinalizedTurn = Readonly<{
  /** 中文：当前问题中已确认的完整转写文本。 */
  text: string;
  /** 中文：当前问题结束时退休的最高分段。 */
  boundary: SttTranscriptBoundary;
}>;

export type SttSessionMode = 'continuous_stream' | 'sentence_window_commit';

/** 中文：STT 复用共享音频来源类型；不表示 Provider 或资源计费来源。 */
export type SttAudioSourceKind = AudioSourceKind;

/** 中文：公共 STT 文本事件的交付语义；默认未声明时按追加处理。 */
export type SttTextMode = 'append' | 'replace';

/**
 * Describes normalized audio input for STT providers.
 */
export type SttAudioInput = {
  /** 中文：归属的冻结 STT 会话身份，用于跨来源与 Provider 的串音隔离。 */
  sessionId?: string;
  /** 中文：当前片段的 WAV/PCM 字节，由来源适配器统一编码。 */
  audio: Uint8Array;
  /** 中文：当前片段的采样率、声道数和位深。 */
  format: AudioFormat;
  /** 中文：当前统一音频传输使用的容器格式。 */
  mimeType: 'audio/wav';
  /** 中文：当前片段来自系统音频还是设备音频。 */
  source: 'system' | 'device';
  /** 中文：当前片段的中性音频来源；进入 Provider 执行边界时由冻结 Route 补齐。 */
  audioSource?: SttAudioSourceKind;
};

/**
 * Normalized input device option for STT bridges.
 */
export type SttInputDevice = {
  deviceId: string;
  label: string;
};

export type MacosSttAuthorizationStatus = {
  microphone:
    | 'authorized'
    | 'denied'
    | 'restricted'
    | 'not_determined'
    | 'unknown';
  speech: 'authorized' | 'denied' | 'restricted' | 'not_determined' | 'unknown';
  micGranted: boolean;
  speechGranted: boolean;
  bundleIdentifier?: string;
  executablePath?: string;
};

/**
 * Base listening configuration shared across all STT providers.
 */
export type SttBaseConfig = {
  /** 中文：本次识别实际使用的中性音频来源；不表示 Provider 或计费来源。 */
  audioSource?: SttAudioSourceKind;
  /** 中文：设备来源使用的系统输入设备标识。 */
  deviceId?: string;
  /** 中文：Provider 识别使用的语言。 */
  language?: string;
  /** 中文：连续识别静音后自动提交当前分段的毫秒数。 */
  autoCommitSilenceMs?: number;
};

/**
 * VAD (Voice Activity Detection) configuration for sentence_window_commit mode.
 */
export type VadConfig = {
  sentenceWindowSec?: number;
  sentenceTrimLeadingSilence?: boolean;
  sentenceMinSpeechMs?: number;
  vadEngine?: 'energy' | 'silero';
  vadCompactEnabled?: boolean;
  sttTuningConfig?: Partial<SttTuningConfig>;
};

/** 中文：完整的 STT 监听配置；不包含 Provider 或 BYOK/Server 选择。 */
export type SttListenConfig = SttBaseConfig & VadConfig;

/**
 * Time-aligned text segment returned by STT providers.
 */
export type SttSegment = {
  text: string;
  startMs: number;
  endMs: number;
  confidence?: number;
};

/**
 * Provider output before normalization into the app-wide transcript schema.
 */
export type SttProviderResult = {
  text?: string;
  segments?: SttSegment[];
  language?: string;
  createdAt?: number;
  source?: 'system' | 'device';
  providerRequestId?: string;
  usageSeconds?: number;
};

/**
 * Structured error payload for streaming STT events.
 */
export type SttStreamingError = {
  code: 'interrupted' | 'provider_error' | 'invalid_audio' | 'unknown';
  message: string;
  retryable?: boolean;
  appCode?: AppErrorCode;
};

/**
 * Event payloads emitted during streaming transcription.
 */
export type SttStreamingEvent =
  | {
      type: 'partial';
      text: string;
      segments?: SttSegment[];
      createdAt?: number;
      /** 中文：Renderer 是否替换当前临时文本；未提供时表示追加公共增量。 */
      textMode?: SttTextMode;
      /** 中文：结果所属的稳定分段身份；用于发送边界过滤迟到事件。 */
      segmentIdentity?: SttTranscriptSegmentIdentity;
    }
  | {
      type: 'final';
      text: string;
      segments?: SttSegment[];
      createdAt?: number;
      /** 中文：Renderer 是否替换当前临时文本；未提供时表示追加公共增量。 */
      textMode?: SttTextMode;
      /** 中文：结果所属的稳定分段身份；用于发送边界过滤迟到事件。 */
      segmentIdentity?: SttTranscriptSegmentIdentity;
    }
  | {
      type: 'error';
      error: SttStreamingError;
    };

/** 中文：Renderer 对 Preload 统一 STT 事件桥的订阅生命周期。 */
export type SttEventSubscriptionSession = {
  /** 中文：正常停止事件订阅，不改变底层 Provider 会话的计费终态。 */
  stop: () => Promise<void>;
  /** 中文：取消事件订阅；底层 STT 会话由 Preload 公共执行器负责取消。 */
  cancel: () => Promise<void>;
  /** 中文：立即解除 Renderer 回调，阻断迟到事件进入业务层。 */
  unsubscribe: () => void;
};

/**
 * Normalized transcript used across the app after STT processing.
 */
export type SttTranscript = {
  text: string;
  segments: SttSegment[];
  language?: string;
  createdAt: number;
  source: 'system' | 'device';
};

/**
 * STT Provider protocol contract for one-shot transcription.
 */
export interface SttProvider {
  transcribe(input: SttAudioInput): Promise<SttProviderResult>;
}
