// Volcengine Doubao-compatible chat provider for structured interview answers.
import type { Logger } from 'lib/logger/Logger';
import type { AuthModelCapabilities } from 'shared/auth/types';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiProviderTransport } from '../AiProvider';
import type {
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
} from '../types';
import { createOpenAiCompatibleRunner } from './openai-compatible/openAiCompatibleRunner';
import { createOpenAiCompatibleProviderAdapter } from './openai-compatible/openAiCompatibleRunner.adapter';
import { resolveProviderProtocolPlan } from './providerProtocolPlanner';

export type VolcengineChatProviderConfig = {
  apiKey: string;
  model?: string;
  baseUrl?: string;
  temperature?: number;
  /** 当前火山方舟 Provider 的模型能力目录。 */
  modelCapabilities?: AuthModelCapabilities;
  logger?: Logger;
  signalProvider?: () => AbortSignal | undefined;
};

const DEFAULT_MODEL = 'doubao-pro-32k';
const DEFAULT_BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3';
const DEFAULT_TEMPERATURE = 0.2;

/**
 * 火山引擎 Doubao Provider，兼容 OpenAI /chat/completions API 格式。
 */
export class VolcengineChatProvider implements AiProviderTransport {
  private readonly runner: ReturnType<typeof createOpenAiCompatibleRunner>;

  constructor(config: VolcengineChatProviderConfig) {
    const model = config.model ?? DEFAULT_MODEL;
    const protocolPlan = resolveProviderProtocolPlan({
      providerId: 'volcengine',
    });
    const capabilityProfile = resolveModelCapabilityProfile({
      providerId: 'volcengine',
      model,
      modelCapabilities: config.modelCapabilities,
    });

    this.runner = createOpenAiCompatibleRunner({
      providerLabel: 'Volcengine',
      errorName: 'VolcengineApiError',
      apiKey: config.apiKey,
      model,
      baseUrl: config.baseUrl ?? DEFAULT_BASE_URL,
      temperature: config.temperature ?? DEFAULT_TEMPERATURE,
      protocolPlan,
      /** 中文：与其他 OpenAI-compatible Provider 共用同一份模型能力 Profile。 */
      capabilityProfile,
      logger: config.logger,
      signalProvider: config.signalProvider,
      adapter: createOpenAiCompatibleProviderAdapter({
        structuredOutputOverride: 'prompt_only',
        transformRequestBody: body => {
          const maxCompletionTokens = body.max_completion_tokens;
          const mappedBody = Object.fromEntries(
            Object.entries(body).filter(
              ([key]) =>
                key !== 'response_format' &&
                (key !== 'max_completion_tokens' ||
                  capabilityProfile.output.generationLimit === 'total')
            )
          ) as Record<string, unknown>;
          if (
            maxCompletionTokens !== undefined &&
            capabilityProfile.output.generationLimit !== 'total'
          ) {
            mappedBody.max_tokens = maxCompletionTokens;
          }
          // 火山方舟当前清单声明不支持 response_format，依靠同一份
          // JSON Schema 指令注入 system message 作为兼容降级路径。
          return mappedBody;
        },
      }),
    });
  }

  public generate(
    /** 当前任务已经组装完成的火山方舟请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> {
    return this.runner.generate(request);
  }

  public generateStream(
    /** 火山方舟协议产生的原始文本增量。 */
    request: AiProviderRequest,
    onDelta: (delta: AiRawResultDelta) => void
  ): Promise<AiProviderTransportResult> {
    return this.runner.generateStream(request, onDelta);
  }
}
