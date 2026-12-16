// Aliyun provider wrapper over the shared DashScope Native protocol core.
import type { Logger } from 'lib/logger/Logger';
import type { AiProviderTransport } from '../../AiProvider';
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
} from '../../types';
import type { AuthModelCapabilities } from 'shared/auth/types';
import { createDashScopeNativeProvider } from '../dashscope/dashScopeNativeCore';

export type AliyunChatProviderConfig = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  temperature?: number;
  modelCapabilities?: AuthModelCapabilities;
  logger?: Logger;
  signalProvider?: () => AbortSignal | undefined;
};

const DEFAULT_MODEL = 'qwen-flash';
const DEFAULT_BASE_URL = 'https://dashscope.aliyuncs.com/api/v1';
const DEFAULT_TEMPERATURE = 0.2;

/**
 * 阿里云 DashScope 模型 provider，使用 DashScope Native 协议。
 */
export class AliyunChatProvider implements AiProviderTransport {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;
  private readonly temperature: number;
  private readonly delegate: AiProviderTransport;

  constructor(config: AliyunChatProviderConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model ?? DEFAULT_MODEL;
    this.baseUrl = config.baseUrl ?? DEFAULT_BASE_URL;
    this.temperature = config.temperature ?? DEFAULT_TEMPERATURE;
    this.delegate = createDashScopeNativeProvider({
      apiKey: this.apiKey,
      model: this.model,
      baseUrl: this.baseUrl,
      temperature: this.temperature,
      modelCapabilities: config.modelCapabilities,
      logger: config.logger,
      signalProvider: config.signalProvider,
      providerId: 'aliyun',
      displayName: '阿里云 DashScope',
    });
  }

  public generate(
    /** 当前任务已经组装完成的 DashScope Native 请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> {
    return this.delegate.generate(request);
  }

  public generateStream(
    /** DashScope SSE 产生的原始文本增量。 */
    request: AiProviderRequest,
    onDelta: (delta: AiRawResultDelta) => void
  ): Promise<AiProviderTransportResult> {
    if (!this.delegate.generateStream) {
      throw new Error('Aliyun transport streaming is unavailable.');
    }
    return this.delegate.generateStream(request, onDelta);
  }
}
