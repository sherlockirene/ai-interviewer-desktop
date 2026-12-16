// Test fixtures for aiAPI tests.
import { vi } from 'vitest';
import type {
  AiAnswer,
  AiAnswerDelta,
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
  AiUsage,
} from 'lib/ai/types';
import { createAuthSessionStore } from 'preload/auth/session/authSessionStore';
import {
  createCapabilityBinding,
  type CapabilityBinding,
} from 'shared/capabilities/capabilitySelection';

/** 中文：为请求测试显式构造一条已验证的 AI/LLM 能力绑定。 */
export const createTestAiBinding = (
  /** 中文：测试请求明确选择的 Provider 标识。 */
  providerId: string,
  /** 中文：测试请求明确冻结的模型标识。 */
  modelId: string,
  /** 中文：测试请求明确选择的来源；BYOK 会固定默认测试凭据 ID。 */
  source: 'byok' | 'server' = 'byok'
): CapabilityBinding =>
  createCapabilityBinding({
    domain: 'ai',
    providerId,
    serviceId: 'llm',
    source,
    ...(source === 'byok'
      ? { secretsProfileId: 'default', credentialId: 'default' }
      : {}),
    modelId,
    validation: 'valid',
  });

/** 中文：把显式测试 Binding 放入快照，不从任何旧设置字段推断路由。 */
export const withTestAiBinding = (
  /** 中文：本次测试需要的其他 SettingsSnapshot 字段。 */
  state: Record<string, unknown>,
  /** 中文：测试明确指定的 Provider、来源、Service 和模型。 */
  binding: CapabilityBinding
): Record<string, unknown> => {
  const existingBindings =
    state.capabilityBindingsById &&
    typeof state.capabilityBindingsById === 'object' &&
    !Array.isArray(state.capabilityBindingsById)
      ? (state.capabilityBindingsById as Record<string, CapabilityBinding>)
      : {};
  const existingSelections =
    state.capabilitySelectionByDomain &&
    typeof state.capabilitySelectionByDomain === 'object' &&
    !Array.isArray(state.capabilitySelectionByDomain)
      ? (state.capabilitySelectionByDomain as Record<string, unknown>)
      : {};

  return {
    ...state,
    capabilityBindingsById: {
      ...existingBindings,
      [binding.bindingId]: binding,
    },
    capabilitySelectionByDomain: {
      ...existingSelections,
      ai: {
        domain: 'ai',
        bindingId: binding.bindingId,
        ...(binding.modelId ? { modelId: binding.modelId } : {}),
      },
    },
  };
};
/** 旧测试 provider 的输入形状；只存在于测试替身，不属于生产接口。 */
type LegacyTestProviderResult = {
  /** 旧测试数据中的结构化问答结果。 */
  answer: AiAnswer;
  /** 旧测试数据可选的原始文本。 */
  rawText?: string;
  /** 旧测试数据中的模型标识。 */
  model?: string;
  /** 旧测试数据中的供应商请求标识。 */
  providerRequestId?: string;
  /** 旧测试数据中的用量。 */
  usage?: AiUsage;
  /** 旧测试数据中的流 debug 信息。 */
  _streamDebug?: unknown;
};

/** 旧测试 provider 的输入形状；只用于把测试替身接到新 transport 边界。 */
type LegacyTestProvider = {
  /** 测试替身的一次性结构化返回。 */
  generateAnswer?: (request: AiProviderRequest) => Promise<unknown>;
  /** 测试替身的结构化流式返回。 */
  generateAnswerStream?: (
    request: AiProviderRequest,
    onDelta: (delta: AiAnswerDelta) => void
  ) => Promise<unknown>;
  /** 旧测试替身的 raw-result 流式返回。 */
  generateRawResultStream?: (
    request: AiProviderRequest,
    onDelta: (delta: AiRawResultDelta) => void
  ) => Promise<unknown>;
};

const toTransportResult = (
  /** 旧测试替身返回的未知值，测试适配器会按约定读取。 */
  result: unknown
): AiProviderTransportResult => {
  const legacyResult = result as LegacyTestProviderResult;
  return {
  rawText:
    legacyResult.rawText ??
    JSON.stringify({
      summary: legacyResult.answer.summary,
      keyPoints: legacyResult.answer.keyPoints,
      explanation: legacyResult.answer.explanation,
    }),
  ...(legacyResult.answer.reasoning
    ? { reasoning: legacyResult.answer.reasoning }
    : {}),
  ...(legacyResult.answer.provider ? { provider: legacyResult.answer.provider } : {}),
  model: legacyResult.model,
  providerRequestId: legacyResult.providerRequestId,
  usage: legacyResult.usage,
  _streamDebug: legacyResult._streamDebug,
  };
};

/**
 * 将旧测试替身适配到唯一的 Provider transport 接口。
 * 生产代码不使用此适配器，也不保留旧接口兼容分支。
 */
export const createTransportTestProvider = (
  /** 仍按旧测试数据组织的 provider 替身。 */
  provider: LegacyTestProvider
) => ({
  ...provider,
  generate: async (
    /** 统一 transport 请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> => {
    if (!provider.generateAnswer) {
      throw new Error('test provider generateAnswer is missing');
    }
    return toTransportResult(await provider.generateAnswer(request));
  },
  ...(provider.generateAnswerStream || provider.generateRawResultStream
    ? {
        generateStream: async (
          /** 统一 transport 请求。 */
          request: AiProviderRequest,
          /** 接收原始文本增量。 */
          onDelta: (delta: AiRawResultDelta) => void
        ): Promise<AiProviderTransportResult> => {
          const result = provider.generateAnswerStream
            ? await provider.generateAnswerStream(request, delta => {
                onDelta({
                  text: JSON.stringify(delta),
                  ...(delta.reasoning ? { reasoning: delta.reasoning } : {}),
                });
              })
            : await provider.generateRawResultStream?.(request, delta => {
                onDelta(delta);
              });
          if (!result) {
            throw new Error('test provider stream returned no result');
          }
          return toTransportResult(result);
        },
      }
    : {}),
});

/**
 * Creates a mock fetch function that handles egress authorize/report endpoints.
 */
export const createEgressAwareFetch = (
  handler: (...args: unknown[]) => Promise<Response>
) =>
  vi.fn(async (...args: unknown[]) => {
    const [url] = args;
    if (typeof url === 'string' && url.endsWith('/egress/authorize')) {
      return new Response(
        JSON.stringify({
          egressTicket: 'ticket-test',
          nonce: 'nonce-test',
          expiresAt: '2026-02-16T00:00:00.000Z',
          binding: {
            provider: 'openai',
            method: 'POST',
            path: '/v1/chat/completions',
            hash: 'hash-test',
            providerType: 'LLM',
            providerId: 'openai',
            operation: 'generate_answer',
            requestDigest: 'digest-test',
          },
          providerAuth: {
            headers: {
              'x-egress-ticket': 'ticket-test',
              'x-egress-nonce': 'nonce-test',
            },
          },
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    }
    if (typeof url === 'string' && url.endsWith('/egress/report')) {
      return new Response(
        JSON.stringify({ accepted: true }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    }
    return handler(...args);
  });

/**
 * Creates an authenticated auth session store for testing.
 */
export const createAuthenticatedStore = () => {
  const authStore = createAuthSessionStore();
  authStore.setAuthenticated({
    userId: 'u-1',
    sessionId: 's-1',
    deviceId: 'dev-1',
    accessToken: 'not-a-jwt',
    refreshToken: 'refresh-1',
    lastAuthAt: Date.now(),
  });
  return authStore;
};
