// OpenAI-compatible Provider 的最小协议差异适配器。
import type { OpenAiCompatibleProviderAdapter } from './openAiCompatibleRunner.types';

const ADAPTER_ALLOWED_KEYS = new Set([
  'transformMessages',
  'transformRequestBody',
  'structuredOutputOverride',
  'shouldRetryWithoutJsonMode',
  'reasoningStrategy',
]);

/**
 * 校验并返回 OpenAI-compatible Provider 的协议适配器。
 */
export const createOpenAiCompatibleProviderAdapter = (
  /** 当前 Provider 声明的协议差异。 */
  adapter: OpenAiCompatibleProviderAdapter
): OpenAiCompatibleProviderAdapter => {
  if (process.env.NODE_ENV !== 'production') {
    for (const key of Object.keys(adapter)) {
      if (!ADAPTER_ALLOWED_KEYS.has(key)) {
        throw new Error(`invalid_openai_compatible_adapter_key:${key}`);
      }
    }
  }
  return adapter;
};
