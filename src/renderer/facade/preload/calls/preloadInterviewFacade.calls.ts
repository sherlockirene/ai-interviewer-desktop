// Shared preload App API accessors for renderer facades.
import type {
  AiCancelOptions,
  AiCancelReason,
  AiProviderTransportResult,
  AiTaskStreamEvent,
  AiTaskStreamSession,
  AiTextTaskInput,
  AiTokenTelemetryFilter,
  AiTokenTelemetrySnapshot,
} from 'lib/ai/types';
import type { CapturedAudioSegmentInput } from 'renderer/application/domain/replay/audioBindings';
import type {
  AiTaskRequestOptions,
  SttStopResult,
} from 'renderer/facade/domain/InterviewFacade';
import type { AppError } from 'shared/appError';
import type { AudioCaptureConfig } from 'shared/audio/types';
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';
import type { SttCapabilityRoute } from 'shared/stt/capabilityRoute';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
} from 'shared/stt/fileTranscription';
import type { SttStartResult } from 'shared/stt/startResult';
import type {
  SttCredentialValidationRequest,
  SttCredentialValidationResult,
  SttEventContext,
  SttEventProviderMeta,
  SttListenConfig,
  SttTranscriptBoundary,
} from 'shared/stt/types';

export type PreloadSttApi = {
  /** 中文：按 Provider + Service 的通用端口校验设置页凭证。 */
  validateCredentials?: (
    /** 中文：设置层组装的凭证校验请求；公共层不解释厂商字段。 */
    input: SttCredentialValidationRequest
  ) => Promise<SttCredentialValidationResult>;
  /** 中文：原子提交设置层冻结的 STT 路由和启动配置，避免先选 Provider 再重猜来源。 */
  startListeningWithRoute?: (input: {
    /** 中文：本次 STT 会话启动时冻结的能力路由。 */
    route: SttCapabilityRoute;
    /** 中文：本次事件所属的 Renderer STT 会话代际。 */
    sessionGeneration?: SttEventContext['sessionGeneration'];
    /** 中文：本次 STT 会话的跨进程唯一标识。 */
    sessionId?: SttEventContext['sessionId'];
    /** 中文：本次 STT 会话的并发隔离作用域。 */
    scopeKey?: SttEventContext['scopeKey'];
    /** 中文：本次 STT 会话的音频、VAD 和 Provider 配置。 */
    config?: SttListenConfig;
  }) => Promise<SttStartResult>;
  /** 停止 STT，并返回停止前封存的 remote 音频尾段。 */
  stopListening?: () => Promise<SttStopResult>;
  /** 封存当前 remote 音频段并立即继续捕获下一段。 */
  finalizeRemoteAudioSegment?: () => Promise<CapturedAudioSegmentInput | null>;
  /** 中文：在发送边界原子退休当前识别分段，保持底层识别监听。 */
  rotateTranscriptSegmentAtSend?: () => Promise<SttTranscriptBoundary | null>;
  /** 中文：实时会话安全收尾当前问题，不支持时返回明确错误。 */
  finalizeCurrentTurn?: () => Promise<
    import('shared/stt/types').SttFinalizedTurn
  >;
  /** 中文：当前活动会话是否支持不中断采集的轮次收尾。 */
  canFinalizeCurrentTurn?: () => boolean;
  /** 转写一个已关闭的绑定音频文件。 */
  transcribeBoundAudio?: (
    /** 文件路径、冻结 provider 和稳定请求 ID。 */
    input: SttFileTranscriptionRequest
  ) => Promise<SttFileTranscriptionResult>;
  /** 按请求 ID 取消活动文件转写。 */
  cancelBoundAudioTranscription?: (
    /** 需要精确取消的稳定请求 ID。 */
    requestId: string
  ) => void;
  commitWindowNow?: () => Promise<string | undefined>;
  clearWindowNow?: () => Promise<void>;
  previewWindowAudio?: (input?: {
    mode?: 'play' | 'pause';
    startSeconds?: number;
  }) => Promise<void>;
  debugRefineWindowNow?: () => Promise<void>;
  updateConfig?: (config: SttListenConfig) => Promise<void>;
  onPartial?: (
    /** 中文：接收统一 partial 文本、会话身份和诊断元数据。 */
    listener: (
      text: string,
      context?: SttEventContext,
      providerMeta?: SttEventProviderMeta
    ) => void
  ) => () => void;
  onFinal?: (
    /** 中文：接收统一 final 文本、会话身份和诊断元数据。 */
    listener: (
      text: string,
      context?: SttEventContext,
      providerMeta?: SttEventProviderMeta
    ) => void
  ) => () => void;
  onError?: (
    /** 中文：接收统一错误、会话身份和诊断元数据。 */
    listener: (
      error: unknown,
      context?: SttEventContext,
      providerMeta?: SttEventProviderMeta
    ) => void
  ) => () => void;
  /** 中文：接收公共音频证据失败；该事件不改变 STT Provider 主链路。 */
  onAudioEvidenceError?: (
    /** 中文：接收已经归一化的公共音频证据错误。 */
    listener: (
      error: AppError,
      /** 中文：产生证据失败的活动 STT 会话身份。 */
      context?: SttEventContext
    ) => void
  ) => () => void;
  onLevel?: (
    listener: (payload: {
      level: number;
      bufferedSeconds: number;
      cloudTrackVersion?: number;
      speechActive?: boolean;
      /** 中文：是否为实际音频采集活动。 */
      captureActivity?: boolean;
    }) => void
  ) => () => void;
};

export type PreloadAiApi = {
  /** 写入一次统一 AI 任务的最终 Debug 记录。 */
  writeAiTaskDebugFile?: (data: unknown) => Promise<void>;
  /** 等待一次统一文本任务并返回 Provider transport 结果。 */
  executeAiTask?: (
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ) => Promise<AiProviderTransportResult>;
  generateEmbedding?: (input: {
    /** 中文：本次请求已经由设置层冻结的完整 Embedding 路由。 */
    route: EmbeddingCapabilityRoute;
    /** 中文：需要转换为向量的单条文本。 */
    text: string;
  }) => Promise<{
    /** 中文：Provider 返回的单条向量。 */
    embedding: number[];
    usage?: {
      /** 中文：用量单位。 */
      unit: 'token';
      /** 中文：本次请求总用量。 */
      quantity: number;
      /** 中文：输入 token 用量。 */
      inputQuantity?: number;
      /** 中文：输出 token 用量。 */
      outputQuantity?: number;
    };
  }>;
  /** 通过统一执行核心完成一次批量 Embedding 请求。 */
  generateEmbeddings: (input: {
    /** 中文：本次批量请求已经由设置层冻结的完整 Embedding 路由。 */
    route: EmbeddingCapabilityRoute;
    /** 中文：批量输入文本，输出向量顺序与此数组一致。 */
    text: readonly string[];
  }) => Promise<{
    /** 中文：与批量输入逐项对应的向量列表。 */
    embeddings: number[][];
  }>;
  /** 通过统一执行核心以流式模式执行原始文本任务。 */
  streamAiTask?: (
    /** 当前任务已经组装完成的输入。 */
    input: AiTextTaskInput,
    /** 接收原始文本增量、fallback 和完成事件。 */
    onEvent: (event: AiTaskStreamEvent) => void,
    /** 中文：可选的当前请求 Token 观察配置。 */
    options?: AiTaskRequestOptions
  ) => AiTaskStreamSession;
  cancelAiTask?: (reason?: AiCancelReason, options?: AiCancelOptions) => void;
  getUsageSettlementState?: () => Promise<{
    pendingCount: number;
    reconcilePendingCount: number;
    dueCount: number;
    nextAttemptAt?: number;
  }>;
  getEgressReportState?: () => Promise<{
    pendingCount: number;
    reconcilePendingCount: number;
    dueCount: number;
    nextAttemptAt?: number;
  }>;
  onUsageSettlementStateChange?: (
    listener: (snapshot: {
      pendingCount: number;
      reconcilePendingCount: number;
      dueCount: number;
      nextAttemptAt?: number;
    }) => void
  ) => () => void;
  onEgressReportStateChange?: (
    listener: (snapshot: {
      pendingCount: number;
      reconcilePendingCount: number;
      dueCount: number;
      nextAttemptAt?: number;
    }) => void
  ) => () => void;
  getTokenTelemetryState?: (
    filter?: AiTokenTelemetryFilter
  ) => Promise<AiTokenTelemetrySnapshot>;
  onTokenTelemetryStateChange?: (
    listener: (snapshot: AiTokenTelemetrySnapshot) => void,
    filter?: AiTokenTelemetryFilter
  ) => () => void;
};

export type PreloadAudioRecordingApi = {
  start?: (options: {
    path?: string;
    captureConfig?: AudioCaptureConfig;
  }) => Promise<{ path?: string } | undefined>;
  stop?: () => Promise<
    | undefined
    | {
        /** 是否成功捕获本地音频；false 表示没有可绑定音频。 */
        captured?: boolean;
        /** 本次本地录音总时长，单位秒。 */
        durationSec?: number;
        /** 本次本地录音中检测到有效说话的时长，单位秒。 */
        effectiveSpeechSec?: number;
        /** 本次本地录音通过 VAD compact 移除的静音时长，单位毫秒。 */
        removedSilenceMs?: number;
        /** 本次本地录音检测到的语音片段数量。 */
        speechSegmentsCount?: number;
        /** 本次本地录音使用的 VAD 引擎。 */
        vadEngine?: 'energy' | 'silero';
        /** 本次本地录音是否启用 VAD compact 输出。 */
        compactEnabled?: boolean;
        /** 本次处理最终输出为 compact 还是 raw fallback。 */
        outputKind?: 'compact' | 'raw_fallback';
        /** 本次使用的统一音频处理算法版本。 */
        processingVersion?: number;
      }
  >;
  /** 中文：订阅己方音频公共证据失败，不改变 STT Provider 主链路。 */
  onAudioEvidenceError?: (
    /** 中文：接收已经归一化的公共音频证据错误。 */
    listener: (error: AppError) => void
  ) => () => void;
  getState?: () => string;
  readPlaybackAudio?: (input: {
    /** 需要播放的复盘音频路径；由卡片音频证据 storageRef 提供。 */
    path: string;
  }) => Promise<{
    /** 本地录音 WAV 字节；renderer 会转换为 Blob URL 播放。 */
    audio: ArrayBuffer;
    /** 本地录音 MIME 类型；用于 Blob 播放。 */
    mimeType: 'audio/wav';
  }>;
  deletePlaybackAudio?: (input: {
    /** 需要删除的复盘音频路径；由卡片音频证据 storageRef 提供。 */
    path: string;
  }) => Promise<void>;
};

const getApp = () => (typeof window === 'undefined' ? undefined : window.App);

export const getAppSttApi = (): PreloadSttApi | undefined => getApp()?.stt;

export const getAppAiApi = (): PreloadAiApi | undefined => getApp()?.ai;

export const getAppAudioRecordingApi = ():
  | PreloadAudioRecordingApi
  | undefined => getApp()?.audioRecording;

export const createProviderNotConfiguredError = (): AppError => ({
  code: 'provider_not_configured',
});
