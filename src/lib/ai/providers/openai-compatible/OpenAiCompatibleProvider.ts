// OpenAI-compatible Provider 的统一身份与 transport 组装层。
import type { Logger } from 'lib/logger/Logger';
import type { AuthModelCapabilities } from 'shared/auth/types';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiProviderTransport } from '../../AiProvider';
import type {
  AiRawResultDelta,
  AiProviderRequest,
  AiProviderTransportResult,
} from '../../types';
import { createOpenAiCompatibleProviderAdapter } from './openAiCompatibleRunner.adapter';
import { createOpenAiCompatibleRunner } from './openAiCompatibleRunner';
import type { OpenAiCompatibleProviderAdapter } from './openAiCompatibleRunner.types';
import { resolveProviderProtocolPlan } from '../providerProtocolPlanner';

export type OpenAiCompatibleChatProviderConfig = {
  /** 中文：Provider 稳定标识，进入统一结果和 Debug 元数据。 */
  providerId: string;
  /** 中文：Provider 用户可见名称。 */
  providerLabel: string;
  /** 中文：Provider transport 错误类型名称。 */
  errorName: string;
  /** 中文：当前 Provider 的 API 密钥。 */
  apiKey: string;
  /** 中文：当前 Provider 使用的模型。 */
  model?: string;
  /** 中文：当前 Provider 的基础请求地址。 */
  baseUrl?: string;
  /** 中文：直接构造 Provider 时使用的默认模型。 */
  defaultModel: string;
  /** 中文：直接构造 Provider 时使用的默认基础地址。 */
  defaultBaseUrl: string;
  /** 中文：Provider 默认温度参数。 */
  temperature?: number;
  /** 中文：当前 Provider 按模型声明的能力目录。 */
  modelCapabilities?: AuthModelCapabilities;
  /** 中文：用于记录请求生命周期的日志器。 */
  logger?: Logger;
  /** 中文：提供当前任务 AbortSignal，保证取消能终止上游请求。 */
  signalProvider?: () => AbortSignal | undefined;
  /** 中文：当前协议相对 OpenAI-compatible 公共字段的最小差异。 */
  adapter?: OpenAiCompatibleProviderAdapter;
};

const DEFAULT_TEMPERATURE = 0.2;

/**
 * OpenAI-compatible Provider 的统一 transport 实现；只负责协议和身份，
 * 不包含任务、设置、业务结果解析或计费逻辑。
 */
export class OpenAiCompatibleChatProvider implements AiProviderTransport {
  private readonly runner: ReturnType<typeof createOpenAiCompatibleRunner>;

  constructor(config: OpenAiCompatibleChatProviderConfig) {
    const model = config.model ?? config.defaultModel;
    const protocolPlan = resolveProviderProtocolPlan({
      providerId: config.providerId,
    });
    const capabilityProfile = resolveModelCapabilityProfile({
      providerId: config.providerId,
      model,
      modelCapabilities: config.modelCapabilities,
    });

    this.runner = createOpenAiCompatibleRunner({
      providerLabel: config.providerLabel,
      errorName: config.errorName,
      apiKey: config.apiKey,
      model,
      baseUrl: config.baseUrl ?? config.defaultBaseUrl,
      temperature: config.temperature ?? DEFAULT_TEMPERATURE,
      protocolPlan,
      capabilityProfile,
      logger: config.logger,
      signalProvider: config.signalProvider,
      adapter: createOpenAiCompatibleProviderAdapter(config.adapter ?? {}),
    });
  }

  public generate(
    /** 中文：当前任务已经组装完成的 OpenAI-compatible 请求。 */
    request: AiProviderRequest
  ): Promise<AiProviderTransportResult> {
    return this.runner.generate(request);
  }

  public generateStream(
    /** 中文：OpenAI-compatible 协议产生的原始文本增量。 */
    request: AiProviderRequest,
    /** 中文：把协议层原始增量交给公共生命周期执行器。 */
    onDelta: (delta: AiRawResultDelta) => void
  ): Promise<AiProviderTransportResult> {
    return this.runner.generateStream(request, onDelta);
  }
}
