import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import { AnthropicAiProvider } from '../AnthropicProvider';
import { mapClaudeError } from '../providerErrorMapper';

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  /** 当前请求使用的 Provider 运行配置。 */
  config,
  /** 提供当前任务 AbortSignal，保证取消能终止真实上游请求。 */
  signalProvider
) =>
  new AnthropicAiProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    modelCapabilities: config.modelCapabilities,
    signalProvider,
  });

export const mapProviderError = mapClaudeError;
