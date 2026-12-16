import type { SttCapabilityRoute } from './capabilityRoute';
// 绑定音频文件转写在 renderer、preload 与 main 之间共享的稳定契约。
import type { SttListenConfig } from './types';

/**
 * 单次绑定音频转写的稳定请求。
 *
 * @typeParam TProviderId 中文：Provider 标识类型；默认放宽为 string，方便新增注册式 Provider。
 */
export type SttFileTranscriptionRequest<TProviderId extends string = string> = {
  /** 用于取消和拒绝迟到结果的唯一请求 ID。 */
  requestId: string;
  /** 同一业务会话内用于 Debug、计费和并发隔离的作用域键。 */
  scopeKey?: string;
  /** 中文：保存音频任务所属的 STT 会话唯一标识，用于跨层诊断关联。 */
  sessionId?: string;
  /** 已绑定且已关闭的 WAV 文件路径。 */
  storageRef: string;
  /** 中文：设置层在任务启动时冻结的完整 STT 路由，Provider 和来源不能由执行层重猜。 */
  route: SttCapabilityRoute<TProviderId>;
  /** 可选识别语言。 */
  language?: string;
  /** 云端执行配置；只在进程间传递，不允许持久化密钥。 */
  listenConfig?: SttListenConfig;
};

/** 单个文件的稳定转写结果。 */
export type SttFileTranscriptionResult = {
  /** 与请求一一对应的 ID。 */
  requestId: string;
  /** provider 返回并完成 trim 的文本。 */
  text: string;
};

/** 中文：保存音频转写失败时可供日志和状态机识别的公共执行阶段。 */
export type SttFileTranscriptionFailureStage =
  | 'read'
  | 'decode'
  | 'session_start'
  | 'session_finish'
  | 'session'
  | 'provider';

/** 中文：保存音频错误的结构化字段；不包含音频正文或调用堆栈。 */
export type SttFileTranscriptionError = Error & {
  /** 中文：稳定错误码，避免业务层依赖底层异常文本。 */
  code: 'stt_file_transcription_failed';
  /** 中文：失败发生在读取、解析、会话或 Provider 边界。 */
  stage: SttFileTranscriptionFailureStage;
  /** 中文：启动时冻结的 Provider 标识。 */
  providerId: string;
  /** 中文：启动时冻结的 Service 标识。 */
  serviceId: string;
  /** 中文：关联本次保存音频任务的稳定请求 ID。 */
  requestId: string;
  /** 中文：底层异常的安全摘要，仅供诊断日志使用。 */
  causeMessage?: string;
};

const readCauseMessage = (cause: unknown): string | undefined => {
  if (cause instanceof Error && cause.message) {
    return cause.message;
  }
  if (cause && typeof cause === 'object') {
    const message = (cause as { message?: unknown }).message;
    return typeof message === 'string' && message ? message : undefined;
  }
  return typeof cause === 'string' && cause ? cause : undefined;
};

/** 中文：创建不泄露音频正文、但保留执行阶段的保存音频错误。 */
export const createSttFileTranscriptionError = (input: {
  /** 中文：失败发生的公共执行阶段。 */
  stage: SttFileTranscriptionFailureStage;
  /** 中文：启动时冻结的 Provider 标识。 */
  providerId: string;
  /** 中文：启动时冻结的 Service 标识。 */
  serviceId: string;
  /** 中文：关联本次保存音频任务的稳定请求 ID。 */
  requestId: string;
  /** 中文：底层异常，仅提取安全消息，不复制堆栈和原始对象。 */
  cause?: unknown;
}): SttFileTranscriptionError => {
  const error = new Error(
    `STT file transcription failed at ${input.stage}`
  ) as SttFileTranscriptionError;
  error.name = 'SttFileTranscriptionError';
  error.code = 'stt_file_transcription_failed';
  error.stage = input.stage;
  error.providerId = input.providerId;
  error.serviceId = input.serviceId;
  error.requestId = input.requestId;
  const causeMessage = readCauseMessage(input.cause);
  if (causeMessage) {
    error.causeMessage = causeMessage;
  }
  return error;
};

/** 中文：判断错误是否已经完成保存音频结构化，避免跨层重复包装。 */
export const isSttFileTranscriptionError = (
  /** 中文：待判断的底层异常。 */
  error: unknown
): error is SttFileTranscriptionError =>
  error instanceof Error &&
  (error as Partial<SttFileTranscriptionError>).code ===
    'stt_file_transcription_failed';

/** renderer 侧能够真正中断底层请求的文件转写 session。 */
export type SttFileTranscriptionSession = {
  /** 当前文件转写最终结果。 */
  result: Promise<SttFileTranscriptionResult>;
  /** 中文：真正中断原生任务、文件读取或云端会话；调用方可等待资源收口。 */
  cancel: () => Promise<void> | void;
};
