// Public entry point for the OpenAI-compatible shared runner.
import type { AiProviderRequest, AiProviderTransportResult } from '../../types';
import { requireProviderTextResult } from '../../providerTransportResultValidation';
import { createOpenAiCompatibleRequestExecutor } from './openAiCompatibleRunner.request';
import { runOpenAiCompatibleRawTextStream } from './openAiCompatibleRunner.stream';
import type {
  OpenAiCompatibleRunner,
  OpenAiCompatibleRunnerConfig,
} from './openAiCompatibleRunner.types';
import {
  isRecord,
  readFirstOpenAiCompatibleChoice,
  readOpenAiCompatibleUsage,
  type OpenAiCompatibleResponse,
} from './openAiCompatibleRunner.shared';
import { createProviderReasoningStrategy } from '../stream/providerReasoningStrategy';

export type {
  OpenAiCompatibleRunner,
  OpenAiCompatibleRunnerConfig,
} from './openAiCompatibleRunner.types';

export function createOpenAiCompatibleRunner(
  config: OpenAiCompatibleRunnerConfig
): OpenAiCompatibleRunner {
  config.logger?.info('provider.protocol.plan', {
    providerId: config.protocolPlan.providerId,
    model: config.model,
    protocolFamily: config.protocolPlan.protocolFamily.replace('-', '_'),
    reasoningProtocolEnabled: config.protocolPlan.reasoning.enabled,
  });

  // Auto-inject reasoningStrategy from the fixed protocol plan if not explicitly provided.
  const autoReasoningStrategy = createProviderReasoningStrategy(
    config.protocolPlan.reasoning
  );
  const reasoningStrategy =
    config.adapter.reasoningStrategy ?? autoReasoningStrategy;

  // Create config with auto-injected reasoningStrategy
  const configWithReasoning: OpenAiCompatibleRunnerConfig = {
    ...config,
    adapter: {
      ...config.adapter,
      reasoningStrategy,
    },
  };

  const executeRequest = createOpenAiCompatibleRequestExecutor(config);

  const validateRequest = (request: AiProviderRequest): void => {
    if (!request.prompt && !request.envelope?.normalizedMessages?.length) {
      throw new Error(
        `${config.providerLabel} request requires prompt or normalized messages.`
      );
    }
  };

  // Build provider info for display
  const providerInfo = config.protocolPlan.providerId
    ? {
        id: config.protocolPlan.providerId,
        displayName: config.providerLabel,
      }
    : undefined;

  const buildTransportResult = (input: {
    /** OpenAI-compatible 响应对象，用于读取模型、请求 ID 和用量。 */
    payload: OpenAiCompatibleResponse;
    /** 从响应 message 中提取出的完整供应商文本。 */
    rawText: string;
    /** 从协议 message 中提取出的 reasoning 文本。 */
    reasoning?: string;
    /** 中文：本次真实出站参数的安全诊断摘要。 */
    generationDiagnostics: NonNullable<
      Awaited<ReturnType<typeof executeRequest>>['generationDiagnostics']
    >;
  }): AiProviderTransportResult => {
    const usage = readOpenAiCompatibleUsage(input.payload);
    return {
      rawText: input.rawText,
      ...(input.reasoning ? { reasoning: input.reasoning } : {}),
      ...(input.payload.model ? { model: input.payload.model } : {}),
      ...(input.payload.id ? { providerRequestId: input.payload.id } : {}),
      completion: { state: 'completed' },
      ...(usage ? { usage } : {}),
      ...(providerInfo ? { provider: providerInfo } : {}),
      _streamDebug: {
        generationIntent: input.generationDiagnostics,
      },
    };
  };

  return {
    async generate(
      /** 当前任务已经组装完成的 OpenAI-compatible 请求。 */
      request: AiProviderRequest
    ): Promise<AiProviderTransportResult> {
      validateRequest(request);
      const executed = await executeRequest(request, false);
      const response = executed.response;
      const payload = (await response.json()) as OpenAiCompatibleResponse;
      const first = readFirstOpenAiCompatibleChoice(payload);
      const message = isRecord(first.message) ? first.message : undefined;
      const rawText =
        typeof message?.content === 'string' ? message.content : '';
      const reasoning =
        configWithReasoning.adapter.reasoningStrategy?.read(message);
      return requireProviderTextResult(
        buildTransportResult({
          payload,
          rawText,
          reasoning,
          generationDiagnostics: executed.generationDiagnostics,
        })
      );
    },

    async generateStream(
      /** 当前任务已经组装完成的 OpenAI-compatible 请求。 */
      request: AiProviderRequest,
      /** 供应商协议层产生的原始文本增量。 */
      onDelta
    ): Promise<AiProviderTransportResult> {
      validateRequest(request);
      const executed = await executeRequest(request, true);
      const {
        content,
        model,
        reasoning,
        usage,
        providerRequestId,
        completion,
      } =
        await runOpenAiCompatibleRawTextStream(
          executed.response,
          onDelta,
          configWithReasoning
        );
      return requireProviderTextResult({
        rawText: content,
        ...(reasoning ? { reasoning } : {}),
        ...(model ? { model } : {}),
        ...(providerRequestId ? { providerRequestId } : {}),
        ...(completion ? { completion } : {}),
        ...(usage ? { usage } : {}),
        ...(providerInfo ? { provider: providerInfo } : {}),
        _streamDebug: {
          generationIntent: executed.generationDiagnostics,
        },
      });
    },
  };
}
