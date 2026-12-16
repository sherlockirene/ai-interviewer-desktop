import type { ProviderRuntimeAdapter } from 'shared/providers/adapter';
import { createAppLogger } from 'lib/logger';
import { OllamaAiProvider } from './OllamaProvider';
import { discoverOllamaModelCapabilities } from './ollamaModelCapabilities';
import { mapOllamaError } from '../providerErrorMapper';

const logger = createAppLogger('preload');

export const createProvider: ProviderRuntimeAdapter['createProvider'] = (
  /** 当前请求使用的 Ollama 运行配置。 */
  config,
  /** 提供当前任务 AbortSignal，保证取消能终止真实上游请求。 */
  signalProvider
) =>
  new OllamaAiProvider({
    baseUrl: config.baseUrl,
    model: config.model,
    apiKey: config.apiKey,
    modelCapabilities: config.modelCapabilities,
    logger,
    signalProvider,
  });

export const mapProviderError = mapOllamaError;
export const discoverModelCapabilities = discoverOllamaModelCapabilities;
export const normalizeByokApiKey = (
  /** Ollama BYOK 密钥；本地服务通常为空，但保留用户输入的规范化边界。 */
  apiKey: string
): string => apiKey.trim();
