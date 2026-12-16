/** 中文：TTS 协议端口；同一 Adapter 不区分平台计费与用户直连。 */
import type { MeteredProviderResult } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { LocalTtsStatus } from 'shared/tts/ipc';
import type {
  SpeechAudio,
  SpeechIntent,
  TtsCapabilityRoute,
  TtsRequestPriority,
} from 'shared/tts/types';

/** 中文：来源认证材料；具体协议参数只由 Provider Adapter 解释。 */
export type TtsAdapterAuthentication = import(
  'shared/ai/providerAuthentication'
).AiAdapterAuthentication;

/** 中文：公共执行层准备好的协议上下文，密钥不返回 Renderer。 */
export type TtsAdapterContext = {
  /** 中文：本次设置选择并冻结的 Provider 服务配置。 */
  route: Readonly<TtsCapabilityRoute>;
  /** 中文：与公共取消、审计及缓存关联的稳定请求键。 */
  requestKey: string;
  /** 中文：区分前台朗读和后台预取的调度优先级。 */
  priority?: TtsRequestPriority;
  /** 中文：只传递认证来源材料，具体 Header/query 等参数由 Adapter 决定。 */
  authentication: TtsAdapterAuthentication;
  /** 中文：公共超时和取消信号；必须传给底层网络请求。 */
  signal?: AbortSignal;
  /** 中文：在下载前报告已产生的消费，覆盖后续音频交付失败。 */
  onUsage: (
    /** 中文：Provider 已确认的字符数量；无法确认时传 undefined。 */
    quantity: number | undefined,
    /** 中文：Provider 可选返回的原生请求标识。 */
    providerRequestId?: string
  ) => void;
};

/** 中文：厂商只翻译意图与配置、返回标准音频及实际用量。 */
export type TtsProviderAdapter = {
  /** 中文：Adapter 所属 Provider 的稳定标识。 */
  providerId: string;
  /** 中文：本地 Adapter 探测自身资源，不跨服务复用状态。 */
  getLocalStatus?: () => Promise<LocalTtsStatus>;
  /** 中文：服务可声明重计算超时，缺省沿用公共 30 秒时限。 */
  timeoutMs?: number;
  /** 中文：厂商字符计量预估；缺省按 Unicode 码点，供预扣及缺失回执兜底。 */
  estimateCharacters?: (
    /** 中文：业务文字意图，具体厂商计量规则不得进入业务层。 */
    intent: SpeechIntent
  ) => number;
  /** 中文：Adapter 实现的注册服务标识。 */
  serviceId: string;
  /** 中文：拒绝不支持的意图或冻结路由，不发起外部调用。 */
  validate: (
    /** 中文：业务层提交的文本和语言提示。 */
    intent: SpeechIntent,
    /** 中文：已经完成设置选择的服务和模型路由。 */
    route: TtsCapabilityRoute
  ) => void;
  synthesize: (
    /** 中文：只包含业务表达意图，不包含 Provider 请求参数。 */
    intent: SpeechIntent,
    /** 中文：公共执行边界准备的凭据、取消及报告上下文。 */
    context: TtsAdapterContext
  ) => Promise<MeteredProviderResult<SpeechAudio>>;
};
