import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import { createAppLogger } from 'lib/logger';
import { OpenAiChatProvider } from '../OpenAiProvider';
import { mapOpenAiError } from '../providerErrorMapper';

const logger = createAppLogger('preload');

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  /** 当前请求使用的 Provider 运行配置。 */
  config,
  /** 提供当前任务 AbortSignal，保证取消能终止真实上游请求。 */
  signalProvider
) =>
  new OpenAiChatProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    modelCapabilities: config.modelCapabilities,
    logger,
    signalProvider,
  });

export const mapProviderError = mapOpenAiError;
