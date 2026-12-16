import { createAppLogger } from 'lib/logger';
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import { OpenAiCompatibleChatProvider } from '../openai-compatible/OpenAiCompatibleProvider';
import { mapOpenAiError } from '../providerErrorMapper';

const logger = createAppLogger('preload');

/**
 * DeepSeek BYOK 运行时 Adapter；DeepSeek 使用公共 OpenAI-compatible transport。
 */
export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  /** 中文：当前请求冻结后的 DeepSeek 凭证、地址和模型。 */
  config,
  /** 中文：提供当前任务 AbortSignal，保证取消能终止真实上游请求。 */
  signalProvider
) =>
  new OpenAiCompatibleChatProvider({
    providerId: 'deepseek',
    providerLabel: 'DeepSeek',
    errorName: 'DeepSeekApiError',
    defaultModel: 'deepseek-flash',
    defaultBaseUrl: 'https://api.deepseek.com',
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    modelCapabilities: config.modelCapabilities,
    logger,
    signalProvider,
    adapter: {
      /** 中文：把公共 reasoning 意图转换为 DeepSeek 的 thinking 协议。 */
      transformRequestBody: (body, context) => {
        // DeepSeek 的 Chat Completions 使用 max_tokens；转换不能依赖思考开关。
        const { max_completion_tokens: maxOutputTokens, ...providerBody } =
          body;
        return {
          ...providerBody,
          ...(maxOutputTokens !== undefined
            ? { max_tokens: maxOutputTokens }
            : {}),
          ...(context.reasoning
            ? {
                thinking: {
                  type: context.reasoning.enabled ? 'enabled' : 'disabled',
                },
              }
            : {}),
          ...(context.reasoning?.effort
            ? { reasoning_effort: context.reasoning.effort }
            : {}),
        };
      },
    },
  });

export const mapProviderError = mapOpenAiError;
