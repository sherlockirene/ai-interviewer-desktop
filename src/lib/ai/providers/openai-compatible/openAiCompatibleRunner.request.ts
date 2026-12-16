import type { AiStructuredOutputLevel } from 'shared/providers/types';
import { prepareStructuredOutputMessages } from '../../structuredOutput/renderJsonSchemaInstruction';
import {
  buildAiGenerationIntentDiagnostics,
  createAiGenerationCapabilityError,
  resolveAiProviderGenerationIntent,
  type AiGenerationIntentDiagnostics,
} from '../../aiGenerationIntent';
// Request assembly helpers for the OpenAI-compatible runner.
import type {
  AiMessage,
  AiGenerationIntent,
  AiOutputJsonSchema,
  AiProviderRequest,
  AiRequestResourcePolicy,
} from '../../types';
import { isRecord } from './openAiCompatibleRunner.shared';
import type { OpenAiCompatibleRunnerConfig } from './openAiCompatibleRunner.types';

export const buildOpenAiCompatibleMessages = (
  request: AiProviderRequest
): AiMessage[] => {
  if (request.envelope?.normalizedMessages?.length) {
    return request.envelope.normalizedMessages;
  }
  if (request.prompt) {
    return [{ role: 'user', content: request.prompt }];
  }
  return [];
};

export const buildOpenAiCompatibleRequestBody = (
  model: string,
  messages: AiMessage[],
  /** 中文：能力确认后允许使用的 Provider 默认温度；未知能力时为空。 */
  temperature: number | undefined,
  stream: boolean,
  /** 能力协商后实际采用的结构化输出等级。 */
  structuredOutput?: AiStructuredOutputLevel,
  /** 当前任务声明的完整 JSON Schema。 */
  outputJsonSchema?: AiOutputJsonSchema,
  /** 当前任务要求 Provider 执行的资源参数。 */
  resourcePolicy?: AiRequestResourcePolicy,
  /** 中文：当前请求的通用生成意图；由 Adapter 继续完成协议翻译。 */
  generationIntent?: Pick<AiGenerationIntent, 'reasoning' | 'sampling'>
): Record<string, unknown> => {
  const effectiveStructuredOutput =
    structuredOutput === 'json_schema' && !outputJsonSchema
      ? 'prompt_only'
      : (structuredOutput ?? 'prompt_only');
  const preparedMessages = prepareStructuredOutputMessages({
    messages,
    outputJsonSchema,
    structuredOutput: effectiveStructuredOutput,
  });
  const effectiveTemperature =
    generationIntent?.sampling?.temperature ?? temperature;
  const body: Record<string, unknown> = {
    model,
    messages: preparedMessages,
    stream,
    ...(effectiveTemperature !== undefined
      ? { temperature: effectiveTemperature }
      : {}),
  };
  if (generationIntent?.sampling?.topP !== undefined) {
    body.top_p = generationIntent.sampling.topP;
  }
  if (generationIntent?.sampling?.stop?.length) {
    body.stop = generationIntent.sampling.stop;
  }
  if (stream) {
    body.stream_options = { include_usage: true };
  }
  const maxOutputTokens = resourcePolicy?.maxOutputTokens;
  if (
    typeof maxOutputTokens === 'number' &&
    Number.isFinite(maxOutputTokens) &&
    maxOutputTokens > 0
  ) {
    body.max_completion_tokens = Math.round(maxOutputTokens);
  }
  if (effectiveStructuredOutput === 'json_schema' && outputJsonSchema) {
    body.response_format = {
      type: 'json_schema',
      json_schema: {
        name: 'response',
        strict: false,
        schema: outputJsonSchema,
      },
    };
  } else if (effectiveStructuredOutput === 'json_object') {
    body.response_format = { type: 'json_object' };
  }
  return body;
};

export const buildOpenAiCompatibleRequestUrl = (
  baseUrl: string,
  query: Record<string, string> | undefined
): string => {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const useBaseAsEndpoint =
    normalizedBase.endsWith('/chat/completions') ||
    normalizedBase.endsWith('/direct/provider-call');
  const requestTarget = useBaseAsEndpoint
    ? normalizedBase
    : `${normalizedBase}/chat/completions`;
  const url = new URL(requestTarget);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
  }
  return url.toString();
};

export const readOpenAiCompatibleErrorMessage = async (
  providerLabel: string,
  response: Response
): Promise<string> => {
  try {
    const payload = (await response.json()) as unknown;
    if (isRecord(payload)) {
      return JSON.stringify(payload);
    }
  } catch (_error) {
    // Ignore JSON parse error and fall back to plain text.
  }
  const text = await response.text();
  return text || `${providerLabel} request failed.`;
};

export const createOpenAiCompatibleProviderError = (
  errorName: string,
  status: number,
  message: string
): Error => {
  const error = new Error(message);
  error.name = errorName;
  (error as { status?: number }).status = status;
  return error;
};

const buildOpenAiCompatibleAuthHeaders = (
  config: OpenAiCompatibleRunnerConfig,
  egressHeaders?: Record<string, string>
): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (config.apiKey.trim().length > 0) {
    headers.Authorization = `Bearer ${config.apiKey}`;
  }
  return {
    ...headers,
    ...(egressHeaders ?? {}),
  };
};

/**
 * 中文注释：统一执行请求和 json-mode 重试，避免 provider 各自处理循环。
 */
export const createOpenAiCompatibleRequestExecutor = (
  config: OpenAiCompatibleRunnerConfig
) => {
  return async (
    request: AiProviderRequest,
    stream: boolean
  ): Promise<{
    /** 中文：已经通过能力校验并收到的 Provider 响应。 */
    response: Response;
    /** 中文：本次真实出站参数的安全诊断摘要。 */
    generationDiagnostics: AiGenerationIntentDiagnostics;
  }> => {
    const requestedIntent: AiGenerationIntent = {
      reasoning: request.reasoning,
      sampling: request.sampling,
      resourcePolicy: request.resourcePolicy,
      outputJsonSchema: request.outputJsonSchema,
    };
    const generationResolution = resolveAiProviderGenerationIntent({
      request,
      capabilityProfile: config.capabilityProfile,
      requireStructuredOutput: Boolean(requestedIntent.outputJsonSchema),
    }).resolution;
    config.logger?.info('ai.provider.generation-intent', {
      providerId: config.protocolPlan.providerId,
      model: config.model,
      capabilitySource: config.capabilityProfile?.capabilitySource ?? null,
      omitted: generationResolution.omitted,
      warnings: generationResolution.warnings,
    });
    if (generationResolution.error) {
      throw createAiGenerationCapabilityError(generationResolution.error);
    }
    const effectiveIntent = generationResolution.effective;

    config.logger?.info('ai.provider.runner', {
      providerId: config.protocolPlan.providerId,
      providerLabel: config.providerLabel,
      sharedRunner: 'openai_compatible',
      protocolPlanApplied: true,
      protocolFamily: config.protocolPlan.protocolFamily.replace('-', '_'),
      stream,
      structuredOutputCapability:
        config.capabilityProfile.output.structuredOutputLevel ?? 'prompt_only',
    });

    let structuredOutput =
      config.adapter?.structuredOutputOverride ??
      config.capabilityProfile.output.structuredOutputLevel ??
      'prompt_only';
    const baseMessages = buildOpenAiCompatibleMessages(request);
    const messages = config.adapter?.transformMessages
      ? config.adapter.transformMessages(baseMessages)
      : baseMessages;

    while (true) {
      const requestBody = buildOpenAiCompatibleRequestBody(
        config.model,
        messages,
        config.capabilityProfile.generation.temperature.state === 'supported'
          ? config.temperature
          : undefined,
        stream,
        structuredOutput,
        effectiveIntent.outputJsonSchema,
        effectiveIntent.resourcePolicy,
        {
          reasoning: effectiveIntent.reasoning,
          sampling: effectiveIntent.sampling,
        }
      );
      const providerRequestBody = config.adapter?.transformRequestBody
        ? config.adapter.transformRequestBody(requestBody, {
            stream,
            resourcePolicy: effectiveIntent.resourcePolicy,
            reasoning: effectiveIntent.reasoning,
            sampling: effectiveIntent.sampling,
          })
        : requestBody;

      const generationDiagnostics = buildAiGenerationIntentDiagnostics({
        requested: requestedIntent,
        resolution: generationResolution,
        providerRequestBody,
        capabilitySource:
          config.capabilityProfile?.capabilitySource ?? 'unknown',
      });

      const response = await fetch(
        buildOpenAiCompatibleRequestUrl(
          config.baseUrl,
          request.egressAuth?.query
        ),
        {
          method: 'POST',
          headers: buildOpenAiCompatibleAuthHeaders(
            config,
            request.egressAuth?.headers
          ),
          body: JSON.stringify(providerRequestBody),
          signal: config.signalProvider?.(),
        }
      );

      if (response.ok) {
        return { response, generationDiagnostics };
      }

      const message = await readOpenAiCompatibleErrorMessage(
        config.providerLabel,
        response
      );
      if (
        structuredOutput !== 'prompt_only' &&
        config.adapter?.shouldRetryWithoutJsonMode?.(message)
      ) {
        config.logger?.info('ai.provider.retry', {
          providerId: config.protocolPlan.providerId,
          providerLabel: config.providerLabel,
          providerSpecificFallback: 'structured_output_downgrade',
          fromStructuredOutput: structuredOutput,
        });
        structuredOutput =
          structuredOutput === 'json_schema' ? 'json_object' : 'prompt_only';
        continue;
      }
      throw createOpenAiCompatibleProviderError(
        config.errorName,
        response.status,
        message
      );
    }
  };
};
