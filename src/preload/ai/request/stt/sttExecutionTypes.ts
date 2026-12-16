import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
  MeteredProviderResult,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { AppError } from 'shared/appError';
import {
  type SttCapabilityRoute,
  createSttCapabilitySelectionKey,
} from 'shared/stt/capabilityRoute';
import type {
  SttAudioInput,
  SttEventProviderMeta,
  SttProviderId,
  SttTextMode,
  SttTranscript,
  SttTranscriptSegmentIdentity,
} from 'shared/stt/types';
import type {
  AiCapabilityExecutionContext,
  AiCapabilityExecutionInput,
  AiCapabilityLifecycleEvent,
  AiCapabilityProviderContext,
  AiCapabilityTransportResult,
} from '../aiCapabilityExecution';

/** STT 公共执行模式；模式差异只影响 Provider 输入和业务调度，不复制生命周期。 */
export type SttExecutionMode = 'continuous_stream' | 'sentence_window_commit';

/** STT 公共执行阶段；partial、final、commit 共享同一条执行链。 */
export type SttExecutionOperation = 'partial' | 'final' | 'commit';

/** STT 请求来源；local 可表示系统能力或本地模型，byok/server 表示 Provider 资源来源。 */
export type SttExecutionSource = 'byok' | 'server' | 'local';

/**
 * 中文：生成 STT 路由的稳定选择身份，避免各调用方自行拼接关联键。
 *
 * @param providerId 中文：本次请求使用的 Provider 标识。
 * @param source 中文：本次请求使用的本地、BYOK 或 Server 来源。
 * @param model 中文：本次请求使用的模型；本地能力可以为空。
 */
export const createSttExecutionSelectionKey = createSttCapabilitySelectionKey;

/**
 * 一次 STT 请求在进入公共执行层前冻结的 Provider 路由。
 * 设置层负责决定路由，执行层只消费快照，不读取设置 Store。
 */
export type SttExecutionRoute = Omit<SttCapabilityRoute<string>, 'model'> & {
  /** 中文：STT 路由固定属于 stt 能力域。 */
  domain: 'stt';
  /** 中文：本次请求实际使用的 Provider 标识。 */
  providerId: SttProviderId | string;
  /** 中文：本次请求使用本地、BYOK 还是 Server 计费来源。 */
  source: SttExecutionSource;
  /** 中文：Provider 侧使用的模型标识；本地能力可以为空。 */
  model?: string;
  /** 中文：本次请求的路由选择身份，用于 debug 和生命周期关联。 */
  selectionKey: string;
  /** 中文：设置层自动修正路由的原因；无修正时为空。 */
  fallbackReason: string | null;
  /** 中文：本次识别语言；由请求启动时的配置快照提供。 */
  language?: string;
  /** 中文：Provider 专属配置快照；公共层不解释其内部字段。 */
  providerConfig?: Readonly<Record<string, unknown>>;
};

/** 中文：创建执行路由时由装配层补充的请求字段；不包含设置 Store。 */
export type SttExecutionRouteOptions = {
  /** 中文：本次 STT 请求冻结的识别语言。 */
  language?: string;
};

/**
 * 将设置层路由转换为公共执行路由。
 *
 * 该函数只做一次字段补齐和冻结，Provider、批处理和文件运行时都复用它，
 * 避免每条入口各自拼接语言或 Provider 扩展字段。
 */
export const createSttExecutionRoute = (
  /** 中文：设置层在任务启动时选定的不可变能力路由。 */
  route: SttCapabilityRoute<string>,
  /** 中文：本次执行需要冻结的通用请求字段。 */
  options: SttExecutionRouteOptions = {}
): SttExecutionRoute => {
  const routeWithRuntimeFields = route as SttCapabilityRoute<string> &
    Partial<Pick<SttExecutionRoute, 'providerConfig'>>;
  const {
    /** 中文：从输入路由中取出仅允许 BYOK 继续使用的扩展配置。 */
    providerConfig: routeProviderConfig,
    /** 中文：剩余字段只包含能力、Provider、来源和模型等选择信息。 */
    ...selectionRoute
  } = routeWithRuntimeFields;
  const model = route.model?.trim() || undefined;
  const providerConfigEntries = routeProviderConfig
    ? { ...routeProviderConfig }
    : {};
  const providerConfig =
    Object.keys(providerConfigEntries).length > 0
      ? Object.freeze(providerConfigEntries)
      : undefined;
  return Object.freeze({
    /** 中文：执行路由固定属于 STT 能力域。 */
    domain: 'stt' as const,
    /** 中文：只复制设置层允许进入执行层的 Provider 选择字段。 */
    providerId: selectionRoute.providerId,
    /** 中文：只复制设置层解析出的具体 STT Service。 */
    serviceId: selectionRoute.serviceId,
    /** 中文：只复制设置层解析出的底层执行形态。 */
    executionKind: selectionRoute.executionKind,
    /** 中文：只复制设置层解析出的音频调度模式。 */
    mode: selectionRoute.mode,
    /** 中文：只复制设置层冻结的中性音频来源。 */
    audioSource: selectionRoute.audioSource,
    /** 中文：只复制设置层决定的资源来源。 */
    source: selectionRoute.source,
    /** 中文：只保留非空模型，避免 Provider 收到空字符串。 */
    model,
    /** 中文：保留设置层生成的稳定选择身份。 */
    selectionKey: selectionRoute.selectionKey,
    /** 中文：保留设置层记录的自动降级原因。 */
    fallbackReason: selectionRoute.fallbackReason,
    /** 中文：语言属于请求启动时的冻结参数。 */
    ...(options.language ? { language: options.language } : {}),
    ...(providerConfig ? { providerConfig } : {}),
  });
};

/** 一次 STT 公共执行请求，包含音频、模式、阶段和已冻结路由。 */
export type SttExecutionRequest = {
  /** 中文：本次请求的稳定标识，用于日志、Debug 和计费幂等。 */
  requestId: string;
  /** 中文：同一业务会话内的并发隔离键；不同会话可以并行。 */
  scopeKey?: string;
  /** 中文：本次请求所属的 STT 会话唯一标识；由会话边界注入。 */
  sessionId?: string;
  /** 中文：本次请求使用的 STT 会话模式。 */
  mode: SttExecutionMode;
  /** 中文：本次请求处于增量、最终或句窗提交阶段。 */
  operation: SttExecutionOperation;
  /** 中文：设置层解析后冻结的 Provider 路由。 */
  route: SttExecutionRoute;
  /** 中文：本次交给 Provider 适配器处理的音频。 */
  audio: SttAudioInput;
  /** 中文：调用方主动取消请求时使用的中止信号。 */
  signal?: AbortSignal;
  /** 中文：公共请求最大执行时间，单位为毫秒。 */
  timeoutMs?: number;
};

/**
 * 中文：Server STT unary 和长会话共享的控制面运行参数。
 *
 * 这些参数由 Preload 装配根一次注入；Provider Adapter 只消费授权结果，
 * 不读取设置 Store，也不自行创建另一套计费入口。
 */
export type SttServerExecutionOptions = {
  /** 中文：当前登录会话，用于控制面鉴权；未登录时保持为空。 */
  authStore?: AuthSessionStore;
  /** 中文：可替换的 reserve、authorize、report、settle 请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：Server 控制面 API 基础地址。 */
  reserveApiBaseUrl: string;
  /** 中文：无法精确预估时使用的 Server 预留金额。 */
  reserveAmount: number;
  /** 中文：Server 预留记录的最长有效期，单位为秒。 */
  reserveExpiresInSeconds: number;
};

/** 中文：一次活动 STT 会话冻结后跨执行层、Provider 和事件桥传递的身份。 */
export type SttSessionContext = Readonly<{
  /** 中文：设置层在会话启动时解析出的不可变 STT 路由。 */
  route: Readonly<SttExecutionRoute>;
  /** 中文：当前业务会话或窗口的并发隔离作用域。 */
  scopeKey: string;
  /** 中文：当前活动会话的代次，用于丢弃迟到旧事件。 */
  generation: number;
  /** 中文：当前 STT 会话的唯一标识，用于跨进程关联事件。 */
  sessionId: string;
}>;

/** 中文：由 STT 会话执行器补齐 route 和 scopeKey 的单次操作输入。 */
export type SttSessionOperation = Omit<
  SttExecutionRequest,
  'route' | 'scopeKey' | 'sessionId'
>;

/** 中文：STT 会话事件在公共 AI 层透传的已归一化扩展元数据。 */
export type SttSessionEventMetadata = Readonly<{
  /** 中文：结果所属的稳定分段身份和可选修订号。 */
  segmentIdentity?: SttTranscriptSegmentIdentity;
  /** 中文：已经由 Preload 投影确定的追加或替换文本语义。 */
  textMode?: SttTextMode;
  /** 中文：Provider 诊断元数据；只透传协议原文，不参与执行和业务路由。 */
  providerMeta?: SttEventProviderMeta;
}>;

/** 中文：STT 业务可观察的增量和终态阶段。 */
export type SttDeliveryPhase =
  | 'partial'
  | 'final'
  | 'error'
  | 'failed'
  | 'cancelled'
  | 'timeout';

/** 中文：统一的 STT 事件交付契约，Provider 差异不得泄漏到业务层。 */
export type SttDeliveryEvent = {
  /** 中文：该事件所属的冻结 STT 会话。 */
  context: SttSessionContext;
  /** 中文：结果所属的稳定分段身份，用于发送边界和迟到事件过滤。 */
  segmentIdentity?: SttTranscriptSegmentIdentity;
  /** 中文：当前增量阶段或请求终态。 */
  phase: SttDeliveryPhase;
  /** 中文：当前可以交付给业务的文本，没有文本时为空字符串。 */
  text: string;
  /** 中文：临时文本是否替换；未提供时表示已经投影的追加增量。 */
  textMode?: SttTextMode;
  /** 中文：失败、取消或超时时使用的结构化应用错误。 */
  error?: AppError;
  /** 中文：Provider 报告的用量；本地能力不伪造该字段。 */
  usage?: SttProviderResult['usage'];
  /** 中文：Provider 诊断元数据；业务不据此选择执行路径。 */
  providerMeta?: SttEventProviderMeta;
};

/** Provider Adapter 收到的统一 STT 输入；Adapter 不关心业务页面和设置状态。 */
export type SttProviderExecutionInput = {
  /** 中文：包含模式、阶段、音频和冻结路由的公共请求。 */
  request: SttExecutionRequest;
  /** 中文：公共执行层注入的取消、超时、计费授权和链路信息。 */
  context: AiCapabilityProviderContext;
};

/** Server STT 请求需要的公共计费执行依赖。 */
export type SttServerExecution<TValue = SttTranscript> = {
  /** 中文：本次 STT 请求的 Server 计费描述。 */
  descriptor: MeteredOperationDescriptor;
  /** 中文：本次 STT 请求使用的公共控制面。 */
  controlPlane: MeteredControlPlane;
  /** 中文：最终 Provider 结果在公共 report/settle 前交给计费适配器。 */
  onProviderResult?: (
    /** 中文：Provider 会话正常停止返回的最终领域结果和用量。 */
    result: MeteredProviderResult<TValue>
  ) => void | Promise<void>;
  /** 中文：Provider 事件或取消前快照的累计用量观察，不负责页面交付。 */
  onProviderUsage?: (usage: SttProviderResult['usage'] | undefined) => void;
  /** 中文：Provider 失败进入公共收口前的 STT Debug 观察回调。 */
  onProviderFailure?: NonNullable<
    AiCapabilityExecutionInput<TValue>['onProviderFailure']
  >;
  /** 中文：公共生命周期终态的 Server STT Debug 观察回调。 */
  onLifecycleEvent?: (
    /** 中文：本次 Server STT 请求的公共生命周期事件。 */
    event: AiCapabilityLifecycleEvent
  ) => void;
  /** 中文：公共 report/settle 后的 STT 错误映射；不承担计费收口。 */
  mapProviderError?: NonNullable<
    AiCapabilityExecutionInput<TValue>['mapProviderError']
  >;
};

/** STT 公共执行层的依赖；业务只需提供 Registry 和可选的 Server 控制面。 */
export type SttExecutionDependencies = {
  /** 中文：将当前云端会话声明的可选轮次收尾能力交给公共音频边界。 */
  onStreamingTurnFinalizer?: (
    finalize:
      | (() => Promise<import('shared/stt/types').SttFinalizedTurn>)
      | null
  ) => void;
  /** 中文：根据冻结 Provider + Service 路由取得唯一 STT 协议适配器。 */
  registry: import('./sttProviderRegistry').SttServiceResolver;
  /** 中文：按请求创建 Server 计费描述、控制面和可选失败收口。 */
  createServerExecution?: (request: SttExecutionRequest) => SttServerExecution;
  /** 中文：长会话 Server 工厂使用的控制面参数快照。 */
  serverExecutionOptions?: SttServerExecutionOptions;
  /** 中文：收到 Provider 结果后完成公共用量/Debug 所需的同步或异步写回。 */
  onProviderResult?: (result: SttProviderResult) => void | Promise<void>;
  /** 中文：公共生命周期观察器，用于 Debug 和 telemetry。 */
  onLifecycleEvent?: (event: AiCapabilityLifecycleEvent) => void;
  /** 中文：跨能力用量事件观察器；不参与 STT 文本投影和页面状态。 */
  onUsageEvent?: AiCapabilityUsageObserver;
  /** 中文：公共长会话交付的 STT 增量事件，业务可按需映射到页面。 */
  onSessionEvent?: (
    /** 中文：已经补齐 Provider、请求和作用域身份的会话事件。 */
    event: import('../aiCapabilitySessionExecution').AiCapabilitySessionEvent<
      SttTranscript,
      SttSessionEventMetadata
    >
  ) => void;
};

/** Provider Adapter 返回给业务层的统一 STT 结果。 */
export type SttExecutionResult = AiCapabilityTransportResult<SttTranscript>;

/** STT Adapter 对公共执行核心暴露的领域结果类型。 */
export type SttProviderResult = MeteredProviderResult<SttTranscript>;

/** STT 执行上下文的类型别名，便于 Adapter 测试和扩展。 */
export type SttExecutionContext = AiCapabilityExecutionContext;
