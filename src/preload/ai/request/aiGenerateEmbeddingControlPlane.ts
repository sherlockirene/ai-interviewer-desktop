// Server-managed embedding metered control-plane adapter.
import { estimateTextTokens } from 'lib/ai/estimateTextTokens';
import { AUTH_TIMEOUT_MS } from 'preload/auth/authConfig';
import type { AuthSessionStore } from 'preload/auth/session/authSessionStore';
import type { ControlPlaneRequestExecutor } from 'preload/controlPlane/client/controlPlaneTypes';
import { createMeteredControlPlaneAdapter } from 'preload/controlPlane/metered/meteredControlPlaneAdapter';
import type { MeteredProviderResult } from 'preload/controlPlane/metered/meteredOperationDescriptor';

import type { AiCapabilityUsageObserver } from 'shared/ai/capabilityUsage';
import type { EmbeddingCapabilityRoute } from 'shared/embedding/capabilityRoute';
import { createEgressRequestDigest } from '../egress/aiEgressDigest';
import { executeAiCapabilityOperation } from './aiCapabilityExecution';
import {
  executeEmbeddingProviderCall,
  resolveProviderEndpoint,
} from './aiGenerateEmbeddingProvider';
import { createClientTraceId } from './aiRequestHelpers';
import { createEmbeddingOperationDescriptor } from './embedding/embeddingOperationDescriptor';
import type { EmbeddingProviderRegistry } from './embedding/embeddingProviderRegistry';
import type { GenerateEmbeddingOperationResult } from './embedding/embeddingTypes';

const toEmbeddingUsage = (
  /** 中文：当前 Embedding Provider 的公共传输结果。 */
  result: MeteredProviderResult<GenerateEmbeddingOperationResult> | null
):
  | {
      /** 中文：控制面计费用量单位。 */
      unit: 'token';
      /** 中文：本次 Embedding 的总 token 数量，供控制面按 Embedding 定价结算。 */
      quantity: number;
      /** 中文：本次 Embedding 的输入 token 数量。 */
      inputQuantity?: number;
      /** 中文：Embedding 没有输出 token，保留为零。 */
      outputQuantity?: number;
    }
  | undefined =>
  result?.value.usage
    ? {
        unit: result.value.usage.unit,
        quantity: result.value.usage.quantity,
        inputQuantity: result.value.usage.inputQuantity,
        outputQuantity: result.value.usage.outputQuantity,
      }
    : undefined;

export const runServerEmbeddingOperation = async (input: {
  /** 中文：设置层在请求开始时冻结的完整 Embedding 能力路由。 */
  route: EmbeddingCapabilityRoute;
  /** 中文：Embedding Provider 请求的公共超时预算，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：根 API 为 requestKey 创建的公共取消信号。 */
  signal?: AbortSignal;
  /** 中文：控制面 reserve、authorize、report、settle 请求的基础地址。 */
  baseUrl: string;
  /** 中文：当前登录会话，用于控制面认证。 */
  authStore?: AuthSessionStore;
  /** 中文：可替换的控制面请求执行器，供测试和共享认证链使用。 */
  controlPlaneClient?: ControlPlaneRequestExecutor;
  /** 中文：需要转换为向量的单条或批量文本。 */
  requestText: string | readonly string[];
  /** 中文：Preload 装配根注入的 Embedding Provider Registry。 */
  providerRegistry: EmbeddingProviderRegistry;
  /** 中文：跨能力用量事件观察器；不参与 Server 计费收口。 */
  onCapabilityUsageEvent?: AiCapabilityUsageObserver;
}): Promise<GenerateEmbeddingOperationResult> => {
  const clientTraceId = createClientTraceId();
  const isBatch = typeof input.requestText !== 'string';
  const digestText =
    typeof input.requestText === 'string'
      ? input.requestText
      : input.requestText.join('\n');
  const estimatedInputTokens = estimateTextTokens(digestText);
  const initialEndpoint = resolveProviderEndpoint({
    route: input.route,
    baseUrl: input.route.baseUrl,
    isBatch,
    providerRegistry: input.providerRegistry,
  });
  let requestDigest = 'pending';
  let providerResult: MeteredProviderResult<GenerateEmbeddingOperationResult> | null =
    null;

  const descriptor = createEmbeddingOperationDescriptor({
    providerId: input.route.providerId,
    model: input.route.model,
    isServerManaged: true,
    requestDigest,
    estimatedInputTokens,
  });

  const controlPlane = createMeteredControlPlaneAdapter({
    baseUrl: input.baseUrl,
    timeoutMs: AUTH_TIMEOUT_MS.profile,
    authStore: input.authStore,
    controlPlaneClient: input.controlPlaneClient,
    clientTraceId,
    createRequestDigest: ({ usageIntentId }) => {
      requestDigest = createEgressRequestDigest({
        usageIntentId,
        providerType: 'EMBEDDING',
        providerId: input.route.providerId,
        operation: 'generate_embedding',
        model: input.route.model,
        apiUrl: initialEndpoint,
        question: digestText,
      });
      return requestDigest;
    },
    getUsage: () => toEmbeddingUsage(providerResult),
    cancelPolicy: 'settle-fallback-only',
  });

  const result = await executeAiCapabilityOperation({
    executionContext: {
      /** 中文：本次请求所属的 Embedding 能力域。 */
      domain: 'embedding',
      /** 中文：本次 Embedding 的生成操作。 */
      operation: 'generate_embedding',
      /** 中文：本次实际选择的 Provider。 */
      providerId: input.route.providerId,
      /** 中文：本次实际选择的模型。 */
      model: input.route.model,
      /** 中文：Server 请求必须经过平台计费控制面。 */
      source: 'server',
      /** 中文：本次请求的稳定关联键，同时用于控制面客户端追踪。 */
      requestKey: clientTraceId,
    },
    descriptor,
    controlPlane,
    ...(input.signal ? { signal: input.signal } : {}),
    timeoutMs: input.timeoutMs,
    usageUnit: 'token',
    estimatedUsage: {
      unit: 'token',
      quantity: estimatedInputTokens,
      inputQuantity: estimatedInputTokens,
      outputQuantity: 0,
    },
    onUsageEvent: input.onCapabilityUsageEvent,
    executeProvider: async ({ authorize, signal }) => {
      const providerBaseUrl =
        authorize?.binding?.endpoint ?? input.route.baseUrl;
      const transportResult = await executeEmbeddingProviderCall({
        route: input.route,
        providerRegistry: input.providerRegistry,
        text: input.requestText,
        baseUrl: providerBaseUrl,
        headers: authorize?.providerAuth.headers,
        query: authorize?.providerAuth.query,
        signal,
      });
      providerResult = {
        ...transportResult,
        providerRequestId:
          transportResult.providerRequestId ?? `client-egress-${clientTraceId}`,
      };
      return providerResult;
    },
  });

  return result.value;
};
