// OpenAI-compatible shared runner 的协议配置与 transport 类型。
import type { Logger } from 'lib/logger/Logger';
import type { AiModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type {
  AiMessage,
  AiProviderRequest,
  AiProviderTransportResult,
  AiRawResultDelta,
  AiRequestReasoning,
  AiRequestResourcePolicy,
  AiSamplingOptions,
} from '../../types';
import type { ProviderProtocolPlan } from '../providerProtocolPlanner';
import type { ProviderReasoningStrategy } from '../stream/providerReasoningStrategy';

/** OpenAI-compatible Provider 可插入的协议差异配置。 */
export type OpenAiCompatibleProviderAdapter = {
  /** Provider 在共享语义字段之上对消息做的最后一层映射。 */
  transformMessages?: (messages: AiMessage[]) => AiMessage[];
  /** Provider 在共享语义字段之上对协议请求体做的最后一层映射。 */
  transformRequestBody?: (
    /** 已生成的通用请求体。 */
    body: Record<string, unknown>,
    /** 当前请求的流式状态和资源约束。 */
    context: {
      stream: boolean;
      resourcePolicy?: AiRequestResourcePolicy;
      /** 中文：本次请求的通用 reasoning 意图。 */
      reasoning?: AiRequestReasoning;
      /** 中文：本次请求的通用采样意图。 */
      sampling?: AiSamplingOptions;
    }
  ) => Record<string, unknown>;
  /** Provider 不支持原生结构化参数时采用的协议级降级。 */
  structuredOutputOverride?: AiStructuredOutputLevel;
  /** Provider 拒绝 JSON 模式时是否允许降级到更宽松模式。 */
  shouldRetryWithoutJsonMode?: (message: string) => boolean;
  /** Provider 的 reasoning 字段读取策略。 */
  reasoningStrategy?: ProviderReasoningStrategy;
};

/** OpenAI-compatible shared runner 的固定运行参数。 */
export type OpenAiCompatibleRunnerConfig = {
  /** Provider 展示名称。 */
  providerLabel: string;
  /** Provider 错误类型名称。 */
  errorName: string;
  /** BYOK API key 或服务端下发的空凭据。 */
  apiKey: string;
  /** 当前 Provider 使用的模型。 */
  model: string;
  /** 当前 Provider 的基础 URL。 */
  baseUrl: string;
  /** Provider 默认温度参数。 */
  temperature: number;
  /** 中文：当前 Provider 的固定协议计划，不包含模型能力判断。 */
  protocolPlan: ProviderProtocolPlan;
  /** 中文：当前 Provider + Model 的统一能力 Profile。 */
  capabilityProfile: AiModelCapabilityProfile;
  /** 运行日志器。 */
  logger?: Logger;
  /** 供应商请求取消信号。 */
  signalProvider?: () => AbortSignal | undefined;
  /** 当前 Provider 的协议差异适配器。 */
  adapter: OpenAiCompatibleProviderAdapter;
};

/** OpenAI-compatible runner 暴露的唯一 transport 能力。 */
export type OpenAiCompatibleRunner = {
  /** 执行一次性协议请求并返回原始文本。 */
  generate: (request: AiProviderRequest) => Promise<AiProviderTransportResult>;
  /** 执行流式协议请求并回传原始文本增量。 */
  generateStream: (
    request: AiProviderRequest,
    onDelta: (delta: AiRawResultDelta) => void
  ) => Promise<AiProviderTransportResult>;
};
