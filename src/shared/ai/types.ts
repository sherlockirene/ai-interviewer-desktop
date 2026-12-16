// Shared AI provider identifiers for cross-layer configuration.
import type { AuthModelCapabilities } from 'shared/auth/types';

// Provider ID 的唯一来源是按 manifest 生成的运行时 Registry。
import type { BuiltinAiProviderId as GeneratedBuiltinAiProviderId } from 'lib/ai/providers/__registry__';

export type { GeneratedBuiltinAiProviderId };

/** 所有内置 Provider 的稳定标识；新增 Provider 只需补 manifest 和模块。 */
export type BuiltinAiProviderId = GeneratedBuiltinAiProviderId;

/**
 * Extensible provider id type:
 * - keeps built-in literal autocomplete
 * - allows future provider ids without changing shared unions first
 */
export type AiProviderId = string & {};
export type AiRuntimeProviderId = string & {};

export type AiProviderRuntimeConfig = {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  modelCapabilities?: AuthModelCapabilities;
};

export type AiProviderRuntimeConfigMap = Partial<
  Record<AiRuntimeProviderId, AiProviderRuntimeConfig>
>;

/**
 * Runtime validation config for AI providers passed from the UI layer.
 */
export type AiProviderValidationConfig = {
  /** 中文：模型发现的业务能力域；省略时逐域发现 Provider 所有声明域。 */
  modelDomain?: 'ai' | 'embedding' | 'tts';
  providerConfigs?: AiProviderRuntimeConfigMap;
};
