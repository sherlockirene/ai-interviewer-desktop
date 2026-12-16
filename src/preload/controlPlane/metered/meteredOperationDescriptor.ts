// Descriptor types for server-metered preload operations.
import type { AppError } from 'shared/appError';

export const METERED_OPERATION_DOMAINS = [
  'ai',
  'embedding',
  'stt',
  'ocr',
  'tts',
] as const;

export type MeteredOperationDomain = (typeof METERED_OPERATION_DOMAINS)[number];

/** 中文：Provider 已进入执行后的公共终态，决定控制面如何记账。 */
export type MeteredFinishReason =
  | 'succeeded'
  | 'failed'
  | 'timeout'
  | 'cancelled';

/** 中文：公共计费收口记录的取消原因；未取消的终态不携带该字段。 */
export type MeteredCancelReason = 'user_interrupt' | 'timeout' | 'superseded';

export type MeteredOperationDescriptor = {
  /** 中文：本次计费操作所属的能力域。 */
  domain: MeteredOperationDomain;
  /** 中文：计费平台使用的能力类型，例如 LLM、EMBEDDING、STT 或 OCR。 */
  providerType: string;
  /** 中文：本次实际执行或授权的 Provider 标识。 */
  providerId: string;
  /** 中文：能力域内的稳定操作名称。 */
  operation: string;
  /** 中文：本次实际使用的模型；非模型能力可以为空。 */
  model?: string;
  /** 中文：Provider 请求的执行模式。 */
  mode: 'direct' | 'server' | 'local';
  /** 中文：本次操作是否需要平台控制面计费。 */
  isServerManaged: boolean;
  reserve: {
    /** 中文：预留使用量的单位。 */
    usageUnit?: string;
    /** 中文：预留使用量的数量。 */
    usageQuantity?: number;
    /** 中文：预留的金额。 */
    reservedAmount?: number;
    /** 中文：预留阶段估算的输入 token 数量。 */
    estimatedInputTokens?: number;
    /** 中文：预留阶段估算的图片输入 token 数量。 */
    estimatedImageInputTokens?: number;
    /** 中文：预留阶段估算的输出 token 数量。 */
    estimatedOutputTokens?: number;
    /** 中文：预留记录有效期，单位为秒。 */
    expiresInSeconds?: number;
    /** 中文：预留请求幂等键前缀。 */
    idempotencyKeyPrefix: string;
  };
  authorize: {
    /** 中文：授权时绑定请求内容的摘要。 */
    requestDigest: string;
    /** 中文：授权凭证允许使用的有效期，单位为秒。 */
    requestedTtlSeconds?: number;
  };
};

/** Provider 适配器交给公共计费和业务层的领域传输结果。 */
export type MeteredProviderResult<TValue> = {
  /** 中文：Provider 归一化后的领域结果。 */
  value: TValue;
  /** 中文：Provider 原生请求标识；缺失时不伪造。 */
  providerRequestId?: string;
  usage?: {
    /** 中文：新增能力可提供规范单位和数量；旧 token/seconds 字段保持兼容。 */
    unit?: import('shared/ai/capabilityUsage').AiCapabilityUsageUnit;
    quantity?: number;
    /** 中文：Provider 报告的输入 token 数量。 */
    inputTokens?: number;
    /** 中文：Provider 报告的输出 token 数量。 */
    outputTokens?: number;
    /** 中文：Provider 报告的总 token 数量。 */
    totalTokens?: number;
    /** 中文：音频能力报告的使用时长，单位由能力域定义。 */
    seconds?: number;
  };
  /** 中文：Provider 失败或降级时的公共错误分类，不携带原始错误对象。 */
  errorCode?: string;
  /** 中文：Provider 传输完成原因；failed 表示可交付降级值对应的失败终态。 */
  finishReason?: string;
};

export type MeteredAuthorizeContext = {
  /** 中文：控制面签发的 egress 凭证。 */
  egressTicket: string;
  /** 中文：控制面签发的请求 nonce。 */
  nonce: string;
  /** 中文：授权凭证过期时间。 */
  expiresAt: string;
  binding?: {
    /** 中文：控制面绑定的 Provider 名称。 */
    provider: string;
    /** 中文：控制面绑定的 HTTP 方法。 */
    method: string;
    /** 中文：控制面绑定的请求路径。 */
    path: string;
    /** 中文：控制面绑定的完整或基础请求地址。 */
    endpoint?: string;
    /** 中文：控制面绑定请求的完整性摘要。 */
    hash: string;
    /** 中文：控制面绑定的 Provider 类型。 */
    providerType: string;
    /** 中文：控制面绑定的 Provider 标识。 */
    providerId: string;
    /** 中文：控制面绑定的能力操作。 */
    operation: string;
    /** 中文：控制面绑定的请求摘要。 */
    requestDigest: string;
  };
  /** 中文：各能力共用的受限 Provider 授权材料。 */
  providerAuth: import(
    'shared/ai/providerAuthentication'
  ).AiProviderAuthorization;
};

/** 中文：一次公共计费收口调用的结果；错误不会覆盖已经得到的 Provider 业务结果。 */
export type MeteredCloseoutResult = {
  /** 中文：report、settle 或 cancel 是否已经被控制面接受。 */
  ok: boolean;
  /** 中文：本次失败是否已经持久化到重试队列，等待后台补偿。 */
  deferred?: boolean;
  /** 中文：控制面返回的规范化错误；成功时不携带。 */
  error?: AppError;
};

export type MeteredControlPlane = {
  /** 中文：创建本次能力请求的用量预留。 */
  reserve: (
    input: MeteredOperationDescriptor,
    options?: {
      /** 中文：取消尚未完成的 reserve 网络请求。 */
      signal?: AbortSignal;
    }
  ) => Promise<{
    /** 中文：本次预留的用量意图标识。 */
    usageIntentId: string;
    /** 中文：本次控制面链路追踪标识。 */
    traceId: string;
  }>;
  /** 中文：使用预留意图授权一次 Provider 出站请求。 */
  authorize: (input: {
    /** 中文：本次计费操作描述。 */
    descriptor: MeteredOperationDescriptor;
    /** 中文：已创建的用量意图标识。 */
    usageIntentId: string;
    /** 中文：取消尚未完成的 authorize 网络请求。 */
    signal?: AbortSignal;
  }) => Promise<MeteredAuthorizeContext>;
  /** 中文：上报 Provider 请求实际终态和用量证据。 */
  report: (input: {
    /** 中文：本次计费操作描述。 */
    descriptor: MeteredOperationDescriptor;
    /** 中文：已创建的用量意图标识。 */
    usageIntentId: string;
    /** 中文：控制面签发的授权上下文。 */
    authorize: MeteredAuthorizeContext;
    /** 中文：Provider 原生或客户端生成的请求标识。 */
    providerRequestId?: string;
    /** 中文：Provider 请求是否成功完成。 */
    finishReason: MeteredFinishReason;
    /** 中文：失败发生在控制面还是 Provider 调用阶段。 */
    failurePhase?: 'control_plane' | 'provider_call';
    /** 中文：用户侧触发取消时的业务原因。 */
    cancelReason?: MeteredCancelReason;
  }) => Promise<MeteredCloseoutResult>;
  /** 中文：按最终终态结算或回收本次用量预留。 */
  settle: (input: {
    /** 中文：本次计费操作描述。 */
    descriptor: MeteredOperationDescriptor;
    /** 中文：已创建的用量意图标识。 */
    usageIntentId: string;
    /** 中文：Provider 原生或客户端生成的请求标识。 */
    providerRequestId?: string;
    /** 中文：Provider 请求是否成功完成。 */
    finishReason: MeteredFinishReason;
    /** 中文：失败发生在控制面还是 Provider 调用阶段。 */
    failurePhase?: 'control_plane' | 'provider_call';
    /** 中文：用户侧触发取消时的业务原因。 */
    cancelReason?: MeteredCancelReason;
  }) => Promise<MeteredCloseoutResult>;
  /** 中文：尝试取消未完成的用量预留。 */
  cancel: (input: {
    /** 中文：本次计费操作描述。 */
    descriptor: MeteredOperationDescriptor;
    /** 中文：已创建的用量意图标识。 */
    usageIntentId: string;
  }) => Promise<MeteredCloseoutResult>;
};

export const createOcrMeteredOperationDescriptor = (input: {
  /** 中文：OCR 请求选择的 Provider。 */
  providerId: string;
  /** 中文：OCR 能力域内的操作名称。 */
  operation: string;
  /** 中文：OCR 模型标识。 */
  model?: string;
  /** 中文：图片输入 token 的预估数量。 */
  estimatedImageInputTokens: number;
  /** 中文：授权阶段绑定请求内容的摘要。 */
  requestDigest: string;
  /** 中文：预留记录有效期，单位为秒。 */
  reserveExpiresInSeconds: number;
}): MeteredOperationDescriptor => ({
  domain: 'ocr',
  providerType: 'OCR',
  providerId: input.providerId,
  operation: input.operation,
  model: input.model,
  mode: 'direct',
  isServerManaged: true,
  reserve: {
    estimatedImageInputTokens: input.estimatedImageInputTokens,
    estimatedOutputTokens: 0,
    expiresInSeconds: input.reserveExpiresInSeconds,
    idempotencyKeyPrefix: 'ocr-reserve',
  },
  authorize: {
    requestDigest: input.requestDigest,
  },
});
