import type { MeteredProviderResult } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AppError } from 'shared/appError';
import type {
  SttFileTranscriptionRequest,
  SttFileTranscriptionResult,
} from 'shared/stt/fileTranscription';
import type {
  SttAudioInput,
  SttFinalizedTurn,
  SttInputDevice,
  SttListenConfig,
  SttSessionEventContext,
  SttTextMode,
  SttTranscriptBoundary,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import type {
  SttCredentialValidationRequest,
  SttCredentialValidationResult,
} from 'shared/stt/types';
import type { AiCapabilityProviderContext } from '../aiCapabilityExecution';
import type {
  SttExecutionRoute,
  SttProviderExecutionInput,
  SttProviderResult,
} from './sttExecutionTypes';

/** 中文：Provider 处理已关闭音频文件时使用的统一执行输入。 */
export type SttStoredAudioProviderExecutionInput = {
  /** 中文：设置层已经冻结的保存音频请求和 Provider 路由。 */
  request: SttFileTranscriptionRequest<string>;
  /** 中文：公共文件执行作用域提供的取消信号。 */
  signal: AbortSignal;
  /** 中文：公共执行层注入的授权、链路和取消上下文。 */
  context: AiCapabilityProviderContext;
};

/** 中文：保存音频 Provider 结果，沿用公共计费结果信封。 */
export type SttStoredAudioProviderResult =
  MeteredProviderResult<SttFileTranscriptionResult>;

/**
 * 中文：已关闭音频文件的 Provider 协议适配器。
 *
 * 该端口只处理 Provider 自己的文件协议（例如 macOS Speech URL 请求），
 * 结果仍然回到公共文件交付边界；它不是业务旁路，也不读取设置。
 */
export type SttStoredAudioProviderAdapter = {
  /** 中文：该文件协议适配器负责的 Provider 标识。 */
  providerId: string;
  /** 中文：按公共文件输入调用 Provider，并返回统一文件转写结果。 */
  transcribe: (
    input: SttStoredAudioProviderExecutionInput
  ) => Promise<MeteredProviderResult<SttFileTranscriptionResult>>;
  /** 中文：真正取消底层文件请求；不能回滚已经发生的计费事实。 */
  cancel?: (requestId: string) => void | Promise<void>;
};

/** 中文：本地长时 STT 会话的通用生命周期端口；不包含任何平台专属能力。 */
export type SttLocalSessionAdapter = {
  /** 中文：该会话适配器负责的本地 Provider 标识。 */
  providerId: string;
  /** 中文：使用设置层冻结的路由、配置和会话身份启动本地识别。 */
  startListening: (input: {
    /** 中文：本次会话固定的 local 能力路由。 */
    route: SttExecutionRoute;
    /** 中文：本次会话固定的语言、设备和热更新配置。 */
    config?: SttListenConfig;
    /** 中文：原生事件必须沿用的公共 STT 会话身份。 */
    context: SttSessionEventContext;
  }) => Promise<void>;
  /** 中文：公共音频来源发送端口；所有 local_session 都必须显式接收统一音频片段。 */
  sendAudio: (input: SttAudioInput) => Promise<void>;
  /** 中文：订阅当前本地 Provider 的归一化事件；返回取消订阅函数。 */
  onEvent: (
    /** 中文：本地事件必须携带与启动请求一致的公共会话身份。 */
    listener: (event: SttLocalProviderSessionEvent) => void
  ) => () => void;
  /** 中文：正常结束本地识别，并可补交停止阶段才到达的终态事件。 */
  stop: () => Promise<SttLocalSessionStopResult | undefined>;
  /** 中文：真正取消本地识别；未提供时由公共层回退到 stop。 */
  cancel?: () => Promise<void>;
};

/** 中文：本地 Provider 正常停止时补交的公共终态事件集合。 */
export type SttLocalSessionStopResult = {
  /** 中文：停止动作期间已经产生但尚未通过实时订阅交付的事件。 */
  events?: readonly SttLocalProviderSessionEvent[];
};

/** 中文：本地会话的可选扩展端口；macOS 权限、音频轮换等能力只在需要处注入。 */
export type SttLocalSessionExtensions = {
  /** 中文：收尾当前识别分段并返回已确认文本，同时保持会话能继续接收新音频。 */
  finalizeCurrentSegment?: () => Promise<SttFinalizedTurn>;
  /** 中文：更新本地 Provider 允许热更新的配置。 */
  updateConfig?: (config: SttListenConfig) => Promise<void>;
  /** 中文：读取本地输入设备列表。 */
  listInputDevices?: () => Promise<SttInputDevice[]>;
  /** 中文：在发送边界原子退休当前识别分段，保持底层会话监听。 */
  rotateTranscriptSegmentAtSend?: () => Promise<SttTranscriptBoundary | null>;
};

/** 中文：本地 Service 的装配结果，把通用会话端口与可选平台扩展分开。 */
export type SttLocalSessionBinding = {
  /** 中文：Registry 和公共执行器只消费这个通用生命周期端口。 */
  adapter: SttLocalSessionAdapter;
  /** 中文：把 Provider 专属事件投影成公共事件；没有专属协议时不提供。 */
  eventProjector?: SttLocalSessionEventProjector;
  /** 中文：业务辅助能力按需消费，不要求其他本地 Provider 实现。 */
  extensions?: SttLocalSessionExtensions;
};

/**
 * 单个 STT Provider 的协议适配边界。
 * Provider 只负责协议转换和结果归一化，不负责计费、页面状态或任务解析。
 */
export type SttProviderAdapter = {
  /** 中文：该适配器负责的 Provider 标识。 */
  providerId: string;
  /** 中文：按通用端口校验设置页凭证；不把厂商方法名暴露给业务或 Preload API。 */
  validateCredentials?: (
    /** 中文：当前设置页提交的 Provider、Service、来源和不透明凭证字段。 */
    input: SttCredentialValidationRequest
  ) => Promise<SttCredentialValidationResult>;
  /** 中文：按统一输入调用 Provider，并返回归一化转写结果。 */
  transcribe: (
    /** 中文：公共执行上下文和冻结的 STT 请求参数。 */
    input: SttProviderExecutionInput
  ) => Promise<SttProviderResult>;
};

/** 中文：Provider 长连接适配器向公共层上报的归一化会话事件。 */
export type SttProviderSessionEvent = {
  /** 中文：当前事件是增量、最终文本还是 Provider 失败。 */
  phase: 'partial' | 'final' | 'failed';
  /** 中文：Provider 归一化后的文本；无文本的失败事件为空字符串。 */
  text: string;
  /** 中文：Provider 能够提供的会话用量；缺失时不伪造。 */
  usage?: SttProviderResult['usage'];
  /** 中文：Provider 原生长连接请求标识。 */
  providerRequestId?: string;
  /** 中文：Provider 失败时的稳定错误分类。 */
  errorCode?: string;
  /** 中文：Provider 原生完成原因。 */
  finishReason?: string;
  /** 中文：Adapter 已确定的文本交付语义；默认表示追加公共增量。 */
  textMode?: SttTextMode;
  /** 中文：本地事件必须携带公共 STT 会话身份；其他会话由公共层补齐。 */
  context?: SttSessionEventContext;
  /** 中文：Provider 归一化后的分段身份，用于发送边界和迟到事件过滤。 */
  segmentIdentity?: SttTranscriptSegmentIdentity;
  /** 中文：Provider 已归一化的失败错误；没有时由公共层生成兜底错误。 */
  error?: AppError;
  /** 中文：Provider 原始事件，仅用于诊断，不参与执行分派。 */
  raw?: unknown;
};

/** 中文：本地 Provider 事件的公共形状，要求事件自带完整会话身份。 */
export type SttLocalProviderSessionEvent = SttProviderSessionEvent & {
  /** 中文：本地原生/模型事件必须关联到当前冻结会话。 */
  context: SttSessionEventContext;
};

/** 中文：本地 Service 在公共执行器之前投影 Provider 专属事件的函数。 */
export type SttLocalSessionEventProjector = (
  /** 中文：已携带公共会话身份的本地 Provider 事件。 */
  event: SttLocalProviderSessionEvent
) => SttLocalProviderSessionEvent | null;

/** 中文：Provider 长连接会话的最小公共端口。 */
export type SttProviderSession = {
  /** 中文：可选地确认当前轮最终文本和水位，同时保持会话继续收音。 */
  finalizeCurrentTurn?: () => Promise<SttFinalizedTurn>;
  /** 中文：向当前冻结的 Provider 会话发送一个音频片段。 */
  sendAudio: (input: SttAudioInput) => Promise<void>;
  /** 中文：正常结束长连接并返回最终转写结果。 */
  stop: () => Promise<SttProviderResult>;
  /** 中文：读取取消前 Provider 已确认的最新用量；无法提供时保持为空。 */
  getUsage?: () => SttProviderResult['usage'] | undefined;
  /** 中文：真正中止底层长连接，不回滚已经发生的 Server 消耗。 */
  cancel: () => Promise<void>;
  /** 中文：订阅归一化 Provider 事件，并返回取消订阅函数。 */
  onEvent: (listener: (event: SttProviderSessionEvent) => void) => () => void;
};

/** 中文：长连接或其他可持续输入的 STT Service 适配器。 */
export type SttStreamingProviderAdapter = {
  /** 中文：该适配器负责的 Provider 标识。 */
  providerId: string;
  /** 中文：按公共端口校验流式 Service 的凭证；字段仍由 Adapter 自己解释。 */
  validateCredentials?: (
    /** 中文：设置页提交的 Provider、Service、来源和不透明凭证字段。 */
    input: SttCredentialValidationRequest
  ) => Promise<SttCredentialValidationResult>;
  /** 中文：按公共授权上下文打开一个冻结的 Provider Service 会话。 */
  open: (
    /** 中文：包含冻结路由、会话身份和取消信号的公共输入。 */
    input: SttProviderExecutionInput
  ) => Promise<SttProviderSession>;
};
