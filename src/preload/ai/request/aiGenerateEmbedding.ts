// Embedding execution entry point with optional server control-plane settlement.
import { estimateTextTokens } from 'lib/ai/estimateTextTokens';
import { resolveAuthApiBaseUrl } from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { AppError } from 'shared/appError';
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';

import { resolveByokProviderRuntimeCredential } from './aiByokRuntimeCredentials';
import { executeAiCapabilityOperation } from './aiCapabilityExecution';
import { runServerEmbeddingOperation } from './aiGenerateEmbeddingControlPlane';
import {
  embeddingProviderRequiresApiKey,
  executeEmbeddingProviderCall,
} from './aiGenerateEmbeddingProvider';
import { createClientTraceId } from './aiRequestHelpers';
import { createEmbeddingOperationDescriptor } from './embedding/embeddingOperationDescriptor';
import type { EmbeddingProviderRegistry } from './embedding/embeddingProviderRegistry';
import type {
  GenerateEmbeddingBatchResult,
  GenerateEmbeddingOperationResult,
  GenerateEmbeddingResult,
} from './embedding/embeddingTypes';

const DEFAULT_EMBEDDING_TIMEOUT_MS = 30_000;

export type {
  GenerateEmbeddingBatchResult,
  GenerateEmbeddingOperationResult,
  GenerateEmbeddingResult,
  GenerateEmbeddingUsage,
} from './embedding/embeddingTypes';

export type GenerateEmbeddingInput = {
  /** 中文：设置层在请求开始时冻结的完整 Embedding 能力路由。 */
  route: EmbeddingCapabilityRoute;
  /** 中文：需要转换为向量的输入文本。 */
  text: string;
  /** 中文：可选的公共超时预算，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：可选的稳定请求键，供 Preload API 精确取消本次请求。 */
  requestKey?: string;
};

export type GenerateEmbeddingsInput = Omit<GenerateEmbeddingInput, 'text'> & {
  /** 中文：一次批量请求中的全部输入文本，结果顺序与此数组一致。 */
  text: readonly string[];
};

type GenerateEmbeddingRequestInput = Omit<GenerateEmbeddingInput, 'text'> & {
  /** 中文：公共执行核心接收的单条或批量输入文本。 */
  text: string | readonly string[];
};

type CreateGenerateEmbeddingInternalOptions = {
  /** 中文：用于 Server 模式认证和控制面请求的会话存储。 */
  authStore?: AuthSessionStore;
  /** 中文：控制面请求的备用基础地址。 */
  reserveApiBaseUrl?: string;
  /** 中文：可替换的控制面请求执行器。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：Preload 装配根注入的唯一 Embedding Provider Registry。 */
  embeddingProviderRegistry: EmbeddingProviderRegistry;
  /** 中文：跨能力用量事件观察器；不参与 Embedding 结果解析。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
};

const asTrimmed = (value: string): string => value.trim();

const toDigestText = (text: string | readonly string[]): string =>
  typeof text === 'string' ? text : text.join('\n');

const requireSingleResult = (
  /** 中文：公共 Embedding 执行核心返回的单条或批量领域结果。 */
  result: GenerateEmbeddingOperationResult
): GenerateEmbeddingResult => {
  if ('embedding' in result) {
    return result;
  }
  throw new Error('Invalid embedding operation result: expected one vector.');
};

const requireBatchResult = (
  /** 中文：公共 Embedding 执行核心返回的单条或批量领域结果。 */
  result: GenerateEmbeddingOperationResult
): GenerateEmbeddingBatchResult => {
  if ('embeddings' in result) {
    return result;
  }
  throw new Error(
    'Invalid embedding operation result: expected a vector batch.'
  );
};

const executeEmbeddingRequest = async (
  /** 中文：用于 Server 认证、Provider 选择和公共生命周期执行的依赖。 */
  options: CreateGenerateEmbeddingInternalOptions,
  /** 中文：本次能力请求的单条或批量参数。 */
  input: GenerateEmbeddingRequestInput,
  /** 中文：根 API 为 requestKey 创建的公共取消信号。 */
  signal?: AbortSignal
): Promise<GenerateEmbeddingOperationResult> => {
  const baseUrl = options.reserveApiBaseUrl ?? resolveAuthApiBaseUrl();
  const route: EmbeddingCapabilityRoute = Object.freeze({
    /** 中文：从调用方复制 Provider 选择，避免异步阶段被外部对象改写。 */
    ...input.route,
  });
  const providerId = asTrimmed(route.providerId).toLowerCase();
  const providerSource = route.source;
  const model = asTrimmed(route.model);
  const requestText = input.text;
  const digestText = toDigestText(requestText);
  const estimatedInputTokens = estimateTextTokens(digestText);
  if (providerSource === 'server') {
    return runServerEmbeddingOperation({
      route,
      baseUrl,
      authStore: options.authStore,
      controlPlaneClient: options.controlPlaneClient,
      requestText,
      timeoutMs: input.timeoutMs ?? DEFAULT_EMBEDDING_TIMEOUT_MS,
      ...(signal ? { signal } : {}),
      providerRegistry: options.embeddingProviderRegistry,
      onCapabilityUsageEvent: options.onCapabilityUsageEvent,
    });
  }

  const requiresApiKey = embeddingProviderRequiresApiKey(
    providerId,
    options.embeddingProviderRegistry
  );
  if (!route.secretsProfileId?.trim() || !route.credentialId?.trim()) {
    throw {
      code: 'provider_not_configured',
      reason: 'missing_frozen_byok_credential_reference',
    } satisfies AppError;
  }
  const byokCredential = await resolveByokProviderRuntimeCredential(
    providerId,
    route.secretsProfileId,
    route.credentialId,
    route.baseUrl
  );
  if (!byokCredential) {
    throw {
      code: 'provider_not_configured',
      reason: 'frozen_byok_credential_unavailable',
    } satisfies AppError;
  }
  if (requiresApiKey && !byokCredential.apiKey) {
    throw {
      code: 'provider_not_configured',
      reason: 'missing_credentials',
    } satisfies AppError;
  }
  const headers: Record<string, string> = {};
  if (byokCredential.apiKey) {
    headers.Authorization = `Bearer ${byokCredential.apiKey}`;
  }
  const runtimeRoute: EmbeddingCapabilityRoute = Object.freeze({
    ...route,
    /** 中文：请求实际使用与冻结凭据绑定的地址，不回读 Provider 全局地址。 */
    baseUrl: byokCredential.baseUrl,
  });

  const result = await executeAiCapabilityOperation({
    executionContext: {
      /** 中文：本次请求所属的 Embedding 能力域。 */
      domain: 'embedding',
      /** 中文：本次 Embedding 的生成操作。 */
      operation: 'generate_embedding',
      /** 中文：本次实际选择的 Provider。 */
      providerId,
      /** 中文：本次实际选择的模型。 */
      model,
      /** 中文：BYOK 直连不进入平台计费。 */
      source: 'byok',
      /** 中文：本次请求的稳定关联键。 */
      requestKey: createClientTraceId(),
    },
    descriptor: createEmbeddingOperationDescriptor({
      providerId,
      model,
      isServerManaged: false,
      estimatedInputTokens,
    }),
    timeoutMs: input.timeoutMs ?? DEFAULT_EMBEDDING_TIMEOUT_MS,
    ...(signal ? { signal } : {}),
    usageUnit: 'token',
    estimatedUsage: {
      unit: 'token',
      quantity: estimatedInputTokens,
      inputQuantity: estimatedInputTokens,
      outputQuantity: 0,
    },
    onUsageEvent: options.onCapabilityUsageEvent,
    executeProvider: ({ signal }) =>
      executeEmbeddingProviderCall({
        route: runtimeRoute,
        providerRegistry: options.embeddingProviderRegistry,
        text: requestText,
        headers,
        signal,
      }),
  });
  return result.value;
};

/**
 * Creates embedding executor used by renderer runtime providers.
 */
export const createGenerateEmbeddingInternal = (
  options: CreateGenerateEmbeddingInternalOptions
) => {
  return async (
    input: GenerateEmbeddingInput,
    /** 中文：根 API 为 requestKey 创建的公共取消信号。 */
    signal?: AbortSignal
  ): Promise<GenerateEmbeddingResult> =>
    requireSingleResult(await executeEmbeddingRequest(options, input, signal));
};

/** 创建复用同一公共生命周期的批量 Embedding 执行入口。 */
export const createGenerateEmbeddingsInternal = (
  options: CreateGenerateEmbeddingInternalOptions
) => {
  return async (
    input: GenerateEmbeddingsInput,
    /** 中文：根 API 为 requestKey 创建的公共取消信号。 */
    signal?: AbortSignal
  ): Promise<GenerateEmbeddingBatchResult> =>
    requireBatchResult(await executeEmbeddingRequest(options, input, signal));
};
