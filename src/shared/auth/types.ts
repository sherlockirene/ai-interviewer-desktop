import type { AiProviderId } from 'shared/ai/types';
import type {
  AiGenerationLimitSupport,
  AiStructuredOutputLevel,
} from 'shared/providers/types';
import type { CredentialSaveFailureReason } from './secureSession';

// Shared Auth contracts for preload, facade, and renderer application layers.

/**
 * Session lifecycle states visible to renderer consumers.
 */
export type AuthSessionStatus =
  | 'anonymous'
  | 'authenticating'
  | 'authenticated'
  | 'refreshing'
  | 'expired'
  | 'blocked';

/**
 * Token-free session metadata surfaced to renderer/application.
 */
export type AuthSessionSnapshot = {
  status: AuthSessionStatus;
  userId: string | null;
  sessionId: string | null;
  deviceId: string | null;
  accessTokenExpiresAt: number | null;
  lastAuthAt: number | null;
  /** Whether the last login could not save credentials on this device. */
  credentialSaveFailed?: boolean;
  credentialSaveFailureReason?: CredentialSaveFailureReason;
};

/**
 * Ledger record subset shown by profile surfaces.
 */
export type AuthRecentLedgerItem = {
  id: string;
  delta: number;
  reason: string;
  createdAt: string;
  usageIntentId: string | null;
  traceId: string | null;
};

/**
 * Profile snapshot returned by `/me/profile`.
 */
export type AuthProfileSnapshot = {
  userId: string;
  email: string;
  planId: string;
  isBanned: boolean;
  bannedAt: string | null;
  banReason: string | null;
  balance: number;
  /** 中文：服务端历史付费真相；旧版服务端不返回时为未知，客户端不得据此限制。 */
  hasEverPaid?: boolean;
  /** 中文：体验包有效期与剩余积分，旧版服务端可能不返回。 */
  trialAllowance?: {
    /** 中文：账号开通时间。 */
    issuedAt: string;
    /** 中文：体验额度到期时间。 */
    expiresAt: string;
    /** 中文：体验额度当前可用积分。 */
    remainingPoints: number;
    /** 中文：体验额度当前是否到期。 */
    status: 'active' | 'expired';
  } | null;
  recentLedger: AuthRecentLedgerItem[];
};

/**
 * Authenticated provider catalog returned by backend control plane.
 */
export type AuthAiReserveEstimate = {
  defaultAmount: number;
  modelAmounts: Record<string, number>;
};

export type AuthAiReservePolicy = {
  defaultOutputTokens: number;
  modelOutputTokens: Record<string, number>;
};

/** 模型生成参数的通用支持声明；未知能力不应伪造成 supported。 */
export type AuthModelParameterCapability = {
  /** 是否确认支持该参数。 */
  supported: boolean;
  /** 数值参数允许的最小值。 */
  min?: number;
  /** 数值参数允许的最大值。 */
  max?: number;
};

export type AuthModelCapability = {
  /** 中文：本机发现该快照时的非敏感 endpoint，用于配置变化后的失效保护。 */
  discoveredAtEndpoint?: string;
  /** 中文：已核实的模型生成限制范围，不以目录名称猜测。 */
  generationLimit?: AiGenerationLimitSupport;
  /** 中文：模型已确认支持的输入模态；服务端只返回部分能力时可以缺省。 */
  inputModalities?: Array<'text' | 'image'>;
  /** 模型声明的总上下文窗口 token 数。 */
  contextWindowTokens?: number;
  /** 中文：供应商声明的输出上限，不代表独立思考额度与回答额度之和。 */
  maxOutputTokens?: number;
  /** 当前模型支持的结构化输出等级。 */
  structuredOutput?: AiStructuredOutputLevel;
  /** 当前模型是否允许请求调整上下文窗口。 */
  runtimeContextWindowConfigurable?: boolean;
  reasoning?: {
    /** 中文：仅声明具备思考能力，不代表已确认可切换的控制方式。 */
    available?: boolean;
    /** 中文：仅有预算元数据时缺省，不凭预算推断可开关思考。 */
    supported?: boolean;
    defaultEnabled?: boolean;
    /** 模型是否允许用户切换；固定模式只展示状态。 */
    control?: 'toggle' | 'fixed_on' | 'fixed_off';
    /** 模型支持的思考强度；未声明时不猜测。 */
    efforts?: Array<'low' | 'medium' | 'high' | 'max'>;
    /** 中文：供应商声明的默认档位，不自动覆盖用户意图。 */
    defaultEffort?: 'low' | 'medium' | 'high' | 'max';
    /** 中文：思考模式下的回答输出上限，不和思考额度相加。 */
    maxOutputTokens?: number;
    /** 模型允许的最大思考预算 token 数。 */
    maxBudgetTokens?: number;
  };
  /** 模型对公共采样和停止参数的支持声明。 */
  generation?: {
    temperature?: AuthModelParameterCapability;
    topP?: AuthModelParameterCapability;
    stop?: Pick<AuthModelParameterCapability, 'supported'>;
  };
};

export type AuthModelCapabilities = Record<string, AuthModelCapability>;

export type AuthAiProviderCatalogConfig = {
  url?: string;
  dualChannelPricing?: boolean;
  reserveEstimate?: AuthAiReserveEstimate;
  allowedModels?: string[];
  defaultModel?: string;
  reservePolicy?: AuthAiReservePolicy;
  modelCapabilities?: AuthModelCapabilities;
};

export type AuthDomainProviderCatalog = {
  providers: string[];
  serverManagedProviders: string[];
  providerConfigs: Record<
    string,
    {
      /** 中文：服务端明确开放的能力 Service；缺省表示该 Provider 没有可执行服务。 */
      serviceIds?: string[];
      url?: string;
      allowedModels?: string[];
      defaultModel?: string;
      modelCapabilities?: AuthModelCapabilities;
    }
  >;
};

export type AuthProviderCatalogSnapshot = {
  sttProviders: string[];
  aiProviders: string[];
  aiProviderConfigs?: Partial<
    Record<AiProviderId, AuthAiProviderCatalogConfig>
  >;
  providersByDomain?: {
    ai: AuthDomainProviderCatalog;
    embedding: AuthDomainProviderCatalog;
    stt: AuthDomainProviderCatalog;
    tts?: AuthDomainProviderCatalog;
    ocr: AuthDomainProviderCatalog;
  };
};

/**
 * Optional query options when retrieving provider catalog.
 */
export type AuthProviderCatalogQuery = {
  force?: boolean;
  reason?: 'hydrate' | 'login' | 'refresh' | 'logout' | 'manual' | 'unknown';
};

/**
 * Login input accepted by auth facades.
 */
export type AuthLoginInput = {
  email: string;
  password: string;
  deviceId?: string;
  rememberSession?: boolean;
  replaceSavedAccount?: string;
};

/**
 * Logout behavior input accepted by auth facades.
 */
export type AuthLogoutInput = {
  all?: boolean;
};

/**
 * Stable auth-domain error codes mapped from backend and transport failures.
 */
export type AuthDomainErrorCode =
  | 'bad_request'
  | 'invalid_credentials'
  | 'rate_limited'
  | 'unauthorized'
  | 'token_expired'
  | 'token_invalid'
  | 'session_revoked'
  | 'refresh_reused'
  | 'device_banned'
  | 'user_banned'
  | 'network_error'
  | 'timeout'
  | 'internal_error';

/**
 * Normalized auth-domain error payload consumed by renderer/application.
 */
export type AuthDomainError = {
  code: AuthDomainErrorCode;
  message?: string;
  retryAfterSeconds?: number;
  retryAfterMode?: 'exact' | 'upper_bound';
  retryAt?: string;
  limitCategory?:
    | 'rate_window'
    | 'daily_quota'
    | 'pending'
    | 'concurrency'
    | 'infra';
  limitSnapshot?: Record<string, unknown>;
  remainingAttempts?: number;
  maxAttempts?: number;
  policy?: string;
  reason?: string;
  planId?: string;
};

/**
 * Result returned by `POST /api/onboarding/complete`.
 */
export type OnboardingGrantResult = {
  granted: boolean;
  amount?: number;
  balance?: number;
  reason?: 'already_claimed' | 'device_already_used';
};
