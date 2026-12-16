import type { AiCapabilityLifecycleEvent } from 'preload/ai/request/aiCapabilityExecution';
import type { SttAudioInputPort } from 'preload/ai/request/stt/sttAudioInputPort';
import type {
  SttExecutionDependencies,
  SttExecutionResult,
  SttSessionContext,
} from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttDeliveryEvent } from 'preload/ai/request/stt/sttExecutionTypes';
import type { SttSessionExecutionRequest } from 'preload/ai/request/stt/sttSessionExecution';
import type { AudioEvidenceFailureStage } from 'shared/audio/audioEvidenceError';
// STT 云端长连接运行时的公共类型契约。
import type { AudioCaptureConfig, AudioChunk } from 'shared/audio/types';

export type { SttAudioInputPort } from 'preload/ai/request/stt/sttAudioInputPort';

/** 中文：Provider 失败、取消或超时时交给 STT API 的运行时终态。 */
export type SttStreamingSessionTerminalReason = Exclude<
  AiCapabilityLifecycleEvent['state'],
  'started' | 'succeeded'
>;

/** 中文：云端长连接运行时的创建参数；不包含设置 Store。 */
export type SttStreamingSessionRuntimeOptions = {
  /** 中文：当前业务会话共享的麦克风、文件或其他音频输入端口。 */
  audioInput: SttAudioInputPort;
  /** 中文：启动时冻结的输入来源、采样和分块配置。 */
  audioConfig: AudioCaptureConfig;
  /** 中文：设置层已经冻结的 Provider Service 请求。 */
  request: SttSessionExecutionRequest;
  /** 中文：跨层传递的不可变会话身份，用于并发和迟到事件隔离。 */
  sessionContext: SttSessionContext;
  /** 中文：Provider Registry 和 Server 计费依赖，不读取设置状态。 */
  dependencies: SttExecutionDependencies;
  /** 中文：统一向 STT 业务事件边界交付 partial、final 和失败事件。 */
  onEvent: (event: SttDeliveryEvent) => void;
  /** 中文：把同一份原始音频分叉给复盘证据等独立记录端口。 */
  onAudioChunk?: (chunk: AudioChunk) => void;
  /** 中文：公共证据失败通知协调器；不改变 Provider 发送和生命周期。 */
  onAudioEvidenceError?: (
    /** 中文：公共音频证据失败发生的生命周期阶段。 */
    stage: AudioEvidenceFailureStage,
    /** 中文：底层证据捕获、处理或保存异常。 */
    error: unknown
  ) => void;
  /** 中文：公共生命周期完成失败、取消或超时时通知上层释放页面状态。 */
  onTerminal?: (
    /** 中文：公共生命周期确认的终态原因。 */
    reason: SttStreamingSessionTerminalReason
  ) => void | Promise<void>;
};

/** 中文：STT 长连接运行时对业务暴露的唯一控制句柄。 */
export type SttStreamingSessionRuntime = {
  /** 中文：当前活动云端会话是否声明可靠的轮次收尾能力。 */
  canFinalizeCurrentTurn: () => boolean;
  /** 中文：在音频发送边界确认当前轮最终文本。 */
  finalizeCurrentTurn: () => Promise<
    import('shared/stt/types').SttFinalizedTurn
  >;
  /** 中文：完成公共授权并开始采集音频。 */
  start: () => Promise<void>;
  /** 中文：交付采集尾音并排空旧轮，再运行 Provider 收尾；新音频排队等待。 */
  runAtAudioBoundary: <T>(
    /** 中文：按当前冻结 Provider 执行的最终文本收尾操作。 */
    operation: () => Promise<T>
  ) => Promise<T>;
  /** 中文：正常结束采集和 Provider 会话，返回公共最终结果。 */
  stop: () => Promise<SttExecutionResult | undefined>;
  /** 中文：真正停止采集并取消底层 Provider，会等待公共计费收口。 */
  cancel: () => Promise<void>;
  /** 中文：读取当前运行时是否仍可接收音频。 */
  isActive: () => boolean;
};
