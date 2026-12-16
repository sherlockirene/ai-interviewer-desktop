// DashScope request builder
// Uses shared image resolution and historical image stripping.
// Selects endpoint based on model capability (multimodal vs text-only).

import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import { createAiGenerationCapabilityError } from '../../aiGenerationIntent';
import type { AuthModelCapabilities } from 'shared/auth/types';
import type { AiModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AiStructuredOutputLevel } from 'shared/providers/types';
import { resolveImageRefs } from '../../requestComposers/resolveImageRefs';
import { stripHistoricalImages } from '../../requestComposers/stripHistoricalImages';
import { prepareStructuredOutputMessages } from '../../structuredOutput/renderJsonSchemaInstruction';
import type {
  AiMessage,
  AiRequestReasoning,
  AiOutputJsonSchema,
  AiRequestResourcePolicy,
} from '../../types';
import type { DashScopeMessage, DashScopeRequest } from './types';

export const DASH_SCOPE_TEXT_GENERATION_ENDPOINT =
  '/services/aigc/text-generation/generation' as const;

export const DASH_SCOPE_MULTIMODAL_GENERATION_ENDPOINT =
  '/services/aigc/multimodal-generation/generation' as const;

const ALIYUN_MODEL_NOT_MULTIMODAL_MESSAGE =
  '当前选择的模型不支持多模态，请切换到 qwen3.7-plus 等多模态模型，或使用 OCR 后提问。';

const extractReasoningEnabled = (
  parameters?: Record<string, unknown>
): boolean | undefined => {
  const reasoning = parameters?.reasoning;
  if (
    reasoning &&
    typeof reasoning === 'object' &&
    !Array.isArray(reasoning) &&
    typeof (reasoning as { enabled?: unknown }).enabled === 'boolean'
  ) {
    return (reasoning as { enabled: boolean }).enabled;
  }
  return undefined;
};

const extractReasoningBudgetTokens = (
  parameters?: Record<string, unknown>
): number | undefined => {
  const reasoning = parameters?.reasoning;
  if (
    !reasoning ||
    typeof reasoning !== 'object' ||
    Array.isArray(reasoning) ||
    typeof (reasoning as { budgetTokens?: unknown }).budgetTokens !== 'number'
  ) {
    return undefined;
  }
  const budgetTokens = (reasoning as { budgetTokens: number }).budgetTokens;
  return Number.isFinite(budgetTokens) && budgetTokens > 0
    ? Math.round(budgetTokens)
    : undefined;
};

const omitGenericAndProviderReasoningFields = (
  parameters?: Record<string, unknown>
): Record<string, unknown> => {
  const {
    reasoning: _reasoning,
    enable_thinking: _enableThinking,
    thinking_budget: _thinkingBudget,
    reasoning_effort: _reasoningEffort,
    ...providerParameters
  } = parameters ?? {};
  void _reasoning;
  void _enableThinking;
  void _thinkingBudget;
  void _reasoningEffort;
  return providerParameters;
};

/**
 * Builds a DashScope Native API request from normalized messages.
 *
 * Architecture:
 * - Endpoint selected by model capability, not image presence
 * - Model supports multimodal -> /services/aigc/multimodal-generation/generation
 * - Model is text-only -> /services/aigc/text-generation/generation
 * - Adds enable_thinking only from the resolved generic reasoning intent
 * - Current user message images: resolved to base64 data URLs
 * - Historical messages: images stripped (only content preserved)
 * - Prevents image accumulation in multi-turn conversations
 */
export const buildDashScopeRequest = async (
  messages: AiMessage[],
  model: string,
  parameters?: Record<string, unknown>,
  modelCapabilities?: AuthModelCapabilities,
  /** 当前任务声明的完整 JSON Schema。 */
  outputJsonSchema?: AiOutputJsonSchema,
  /** 能力协商后实际采用的结构化输出等级。 */
  structuredOutput: AiStructuredOutputLevel = 'json_object',
  /** 当前任务要求 Provider 执行的资源参数。 */
  resourcePolicy?: AiRequestResourcePolicy,
  /** 中文：上层 Provider 已冻结的模型能力 Profile。 */
  capabilityProfile?: AiModelCapabilityProfile
): Promise<DashScopeRequest> => {
  const preparedMessages = prepareStructuredOutputMessages({
    messages,
    outputJsonSchema,
    structuredOutput,
  });
  // Detect images BEFORE stripHistoricalImages mutates the array
  const hasImageInInput = preparedMessages.some(
    m => m.images && m.images.length > 0
  );

  const { messages: strippedMessages, currentImages } =
    stripHistoricalImages(preparedMessages);
  const currentImagesBase64 = await resolveImageRefs(currentImages, {
    strategy: 'base64',
  });

  if (currentImagesBase64.length > 0) {
    attachImagesToLastUserMessage(strippedMessages, currentImagesBase64);
  }

  // Combine: images found in input OR current round resolved to base64
  const hasImage = hasImageInInput || currentImagesBase64.length > 0;
  const resolvedProfile =
    capabilityProfile ??
    resolveModelCapabilityProfile({
      providerId: 'aliyun',
      model,
      modelCapabilities,
    });
  const modelIsMultimodal = resolvedProfile.inputModalities.includes('image');
  if (hasImage && !modelIsMultimodal) {
    throw {
      code: 'provider_not_configured',
      reason: 'aliyun_model_not_multimodal',
      message: ALIYUN_MODEL_NOT_MULTIMODAL_MESSAGE,
    };
  }

  // Select endpoint based on model capability (not just presence of images).
  // Multimodal models (qwen-vl-max, qwen3.7-plus, qwen3.6-flash, etc.)
  // use the multimodal endpoint even for text-only input.
  const useMultimodalEndpoint = modelIsMultimodal;
  const endpoint = useMultimodalEndpoint
    ? DASH_SCOPE_MULTIMODAL_GENERATION_ENDPOINT
    : DASH_SCOPE_TEXT_GENERATION_ENDPOINT;

  // 中文：协议字段只能由已解析的公共 reasoning 意图产生，不再从模型名或旧字段推断。
  const providerParameters = omitGenericAndProviderReasoningFields(parameters);
  const genericReasoningEnabled = extractReasoningEnabled(parameters);
  const reasoningBudgetTokens = extractReasoningBudgetTokens(parameters);
  // 中文：只翻译公共层确认的档位，不允许旧协议字段绕过能力协商。
  const reasoning = parameters?.reasoning as AiRequestReasoning | undefined;
  const effort = genericReasoningEnabled && reasoning?.effort &&
    resolvedProfile.reasoning.efforts?.includes(reasoning.effort) ? reasoning.effort : undefined;
  const nativeEffort = effort === 'max' &&
    (model === 'qwen3.8-max' || model === 'qwen3.8-flash') ? 'xhigh' : effort;
  // 中文：单独调用 Adapter 时也不发送已知非法组合；这里不重新分配用户预算。
  if (effort && reasoningBudgetTokens !== undefined &&
    resolvedProfile.constraints.some(constraint => constraint.when === 'reasoning.effort' &&
      constraint.incompatibleWith.includes('reasoning.budgetTokens'))) {
    throw createAiGenerationCapabilityError({ code: 'capability_unavailable',
      parameter: 'reasoning.budgetTokens', message: 'reasoning.budgetTokens conflicts with reasoning.effort' });
  }

  const mergedParameters: Record<string, unknown> = {
    result_format: 'message',
    ...(structuredOutput === 'json_schema' && outputJsonSchema
      ? {
          response_format: {
            type: 'json_schema',
            json_schema: {
              name: 'response',
              strict: false,
              schema: outputJsonSchema,
            },
          },
        }
      : structuredOutput === 'json_object'
        ? { response_format: { type: 'json_object' } }
        : {}),
    ...providerParameters,
    ...(resourcePolicy?.generationLimitScope === 'total'
      ? resolvedProfile.output.generationLimit === 'total'
        ? { max_completion_tokens: resourcePolicy.maxOutputTokens }
        : { max_tokens: resourcePolicy.maxAnswerTokens }
      : structuredOutput !== 'json_schema' &&
          typeof resourcePolicy?.maxOutputTokens === 'number' &&
          Number.isFinite(resourcePolicy.maxOutputTokens) &&
          resourcePolicy.maxOutputTokens > 0
        ? { max_tokens: Math.round(resourcePolicy.maxOutputTokens) }
        : {}),
    ...(genericReasoningEnabled !== undefined
      ? { enable_thinking: genericReasoningEnabled }
      : {}),
    ...(genericReasoningEnabled && reasoningBudgetTokens !== undefined
      ? { thinking_budget: reasoningBudgetTokens }
      : {}),
    ...(nativeEffort ? { reasoning_effort: nativeEffort } : {}),
  };

  if (useMultimodalEndpoint) {
    // Multimodal format: content as array [{text}, {image}]
    const multimodalMessages = strippedMessages.map(msg => {
      const contentItems: Array<{ text?: string; image?: string }> = [];
      contentItems.push({ text: msg.content || '' });
      if (msg.images && msg.images.length > 0) {
        for (const img of msg.images) {
          contentItems.push({ image: img });
        }
      }
      return {
        role: msg.role,
        content: contentItems,
      };
    });

    return {
      endpoint,
      model,
      input: { messages: multimodalMessages },
      parameters: mergedParameters,
    };
  }

  // Text format: messages as string content, wrapped in input per HTTP API spec
  return {
    endpoint,
    model,
    input: { messages: strippedMessages },
    parameters: mergedParameters,
  };
};

const attachImagesToLastUserMessage = (
  messages: DashScopeMessage[],
  images: string[]
): void => {
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].role === 'user') {
      messages[i].images = images;
      return;
    }
  }
};
