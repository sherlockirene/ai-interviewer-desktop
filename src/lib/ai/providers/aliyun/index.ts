// Aliyun provider runtime adapter
import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import { AliyunChatProvider } from './AliyunChatProvider';
import { mapAliyunError } from '../providerErrorMapper';
import { createAppLogger } from 'lib/logger';

const logger = createAppLogger('preload');

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  /** 当前请求使用的 DashScope 运行配置。 */
  config,
  /** 提供当前任务 AbortSignal，保证取消能终止真实上游请求。 */
  signalProvider
) => {
  return new AliyunChatProvider({
    apiKey: config.apiKey,
    model: config.model,
    baseUrl: config.baseUrl,
    modelCapabilities: config.modelCapabilities,
    logger,
    signalProvider,
  });
};

export const mapProviderError = mapAliyunError;
