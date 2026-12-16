// OpenAI chat completion provider for structured interview answers.
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { Logger } from 'lib/logger/Logger';
import { OpenAiCompatibleChatProvider } from './openai-compatible/OpenAiCompatibleProvider';

export type OpenAiChatProviderConfig = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  temperature?: number;
  /** 当前 OpenAI Provider 的模型能力目录。 */
  modelCapabilities?: AuthModelCapabilities;
  logger?: Logger;
  signalProvider?: () => AbortSignal | undefined;
};

const DEFAULT_MODEL = 'gpt-4o-mini';
const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_TEMPERATURE = 0.2;

/**
 * OpenAI chat completion Provider；只返回原始 transport 结果。
 */
export class OpenAiChatProvider extends OpenAiCompatibleChatProvider {
  constructor(config: OpenAiChatProviderConfig) {
    super({
      providerId: 'openai',
      providerLabel: 'OpenAI',
      errorName: 'OpenAiApiError',
      defaultModel: DEFAULT_MODEL,
      defaultBaseUrl: DEFAULT_BASE_URL,
      ...config,
    });
  }
}
