// Compatibility wrapper for the shared DashScope Native protocol core.
import type { Logger } from '../../../logger/Logger';
import type { AiProviderTransport } from '../../AiProvider';
import type { AuthModelCapabilities } from 'shared/auth/types';
import { createDashScopeNativeProvider } from './dashScopeNativeCore';

export type DashScopeProviderConfig = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  temperature?: number;
  modelCapabilities?: AuthModelCapabilities;
  logger?: Logger;
  signalProvider?: () => AbortSignal | undefined;
};

const DEFAULT_MODEL = 'qwen-vl-max';
const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/api/v1';
const DEFAULT_TEMPERATURE = 0.2;

/**
 * Creates a DashScope Native API provider for multimodal transport requests.
 *
 * This wrapper delegates to the shared DashScope Native protocol core.
 */
export const createDashScopeProvider = (
  config: DashScopeProviderConfig
): AiProviderTransport =>
  createDashScopeNativeProvider({
    apiKey: config.apiKey,
    model: config.model ?? DEFAULT_MODEL,
    baseUrl: config.baseUrl ?? DEFAULT_BASE_URL,
    temperature: config.temperature ?? DEFAULT_TEMPERATURE,
    modelCapabilities: config.modelCapabilities,
    logger: config.logger,
    signalProvider: config.signalProvider,
    providerId: 'dashscope',
    displayName: '阿里云 DashScope',
  });
