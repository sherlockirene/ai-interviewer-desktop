import type { AiStructuredOutputLevel } from 'shared/providers/types';
import type { AiModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { createAiGenerationCapabilityError } from '../../aiGenerationIntent';
import { prepareStructuredOutputMessages } from '../../structuredOutput/renderJsonSchemaInstruction';
import type {
  AiOutputJsonSchema,
  AiRequestReasoning,
  AiRequestResourcePolicy,
  AiSamplingOptions,
} from '../../types';
import type { OllamaChatMessage, OllamaChatRequest } from './ollamaChatTypes';

const resolveOllamaThinkValue = (
  /** 中文：公共层冻结的有效思考意图。 */
  reasoning?: AiRequestReasoning,
  /** 中文：同一冻结模型的控制能力，不再按模型名称猜测协议。 */
  capability?: AiModelCapabilityProfile['reasoning']
): OllamaChatRequest['think'] | undefined => {
  if (!reasoning) {
    return undefined;
  }
  if (reasoning.enabled && capability?.efforts?.length) {
    const effort = reasoning.effort ?? capability.defaultEffort;
    if (effort !== undefined && !capability.efforts.includes(effort)) {
      throw createAiGenerationCapabilityError({
        code: 'capability_unavailable',
        parameter: 'reasoning.effort',
        message:
          'Ollama model does not support the requested reasoning effort.',
      });
    }
    // 中文：未声明默认档位时保留服务商默认，不伪造档位；关闭则始终显式发送 false。
    return effort;
  }
  return reasoning.enabled;
};

/**
 * Build request body for Ollama Chat API (/api/chat).
 *
 * @param model - Model name to use
 * @param messages - Array of chat messages
 * @param stream - Whether to stream the response
 * @returns Request body object for Ollama Chat API
 */
export const buildOllamaChatRequestBody = (
  model: string,
  messages: OllamaChatMessage[],
  stream: boolean,
  reasoning?: AiRequestReasoning,
  /** 当前任务申请的资源约束。 */
  resourcePolicy?: AiRequestResourcePolicy,
  /** 当前任务声明的完整 JSON 输出结构。 */
  outputJsonSchema?: AiOutputJsonSchema,
  /** 能力协商后实际采用的结构化输出等级。 */
  structuredOutput: AiStructuredOutputLevel = outputJsonSchema
    ? 'json_schema'
    : 'json_object',
  /** 中文：能力确认后实际采用的通用采样参数。 */
  sampling?: AiSamplingOptions,
  /** 中文：与有效意图来自同一请求快照的思考控制能力。 */
  reasoningCapability?: AiModelCapabilityProfile['reasoning']
): OllamaChatRequest => {
  const think = resolveOllamaThinkValue(reasoning, reasoningCapability);
  const effectiveStructuredOutput =
    structuredOutput === 'json_schema' && !outputJsonSchema
      ? 'json_object'
      : structuredOutput;
  const contextWindowTokens = resourcePolicy?.contextWindowTokens;
  const maxOutputTokens = resourcePolicy?.maxOutputTokens;
  const options: Record<string, unknown> = {};
  if (
    typeof contextWindowTokens === 'number' &&
    Number.isFinite(contextWindowTokens) &&
    contextWindowTokens > 0
  ) {
    options.num_ctx = Math.round(contextWindowTokens);
  }
  if (
    typeof maxOutputTokens === 'number' &&
    Number.isFinite(maxOutputTokens) &&
    maxOutputTokens > 0
  ) {
    options.num_predict = Math.round(maxOutputTokens);
  }
  if (sampling?.temperature !== undefined) {
    options.temperature = sampling.temperature;
  }
  if (sampling?.topP !== undefined) {
    options.top_p = sampling.topP;
  }
  if (sampling?.stop?.length) {
    options.stop = [...sampling.stop];
  }
  const preparedMessages = prepareStructuredOutputMessages({
    messages,
    outputJsonSchema,
    structuredOutput: effectiveStructuredOutput,
  });
  const format =
    effectiveStructuredOutput === 'json_schema' && outputJsonSchema
      ? outputJsonSchema
      : effectiveStructuredOutput === 'json_object'
        ? 'json'
        : undefined;
  return {
    model,
    messages: preparedMessages,
    stream,
    ...(format !== undefined ? { format } : {}),
    ...(think !== undefined ? { think } : {}),
    ...(Object.keys(options).length > 0 ? { options } : {}),
  };
};

/**
 * Build request URL for Ollama Chat API (/api/chat).
 *
 * @param baseUrl - Base URL of the Ollama server
 * @param query - Optional query parameters to append
 * @returns Full URL string for the chat endpoint
 */
export const buildOllamaChatRequestUrl = (
  baseUrl: string,
  query: Record<string, string> | undefined
): string => {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, '');
  const url = new URL(`${normalizedBaseUrl}/api/chat`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
  }

  return url.toString();
};
