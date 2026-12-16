// Shared helpers for estimating and normalizing AI token telemetry.
import type {
  AiProviderSource,
  AiTokenTelemetry,
  AiUsage,
} from './types';
import { estimateTextTokens } from './estimateTextTokens';

/**
 * Estimates prompt tokens from the final prompt payload used for the request.
 */
export const estimatePromptTokens = (input: {
  /** 已渲染的最终请求文本，优先于分段字段。 */
  renderedPrompt?: string;
  /** 未提供 renderedPrompt 时使用的用户问题。 */
  question?: string;
  /** 未提供 renderedPrompt 时使用的系统指令。 */
  systemPrompt?: string;
}): number => {
  const combined = input.renderedPrompt?.trim()
    ? input.renderedPrompt.trim()
    : `${input.systemPrompt?.trim() ?? ''}\n${input.question?.trim() ?? ''}`.trim();
  if (!combined) {
    return 1;
  }
  return estimateTextTokens(combined);
};

/**
 * Creates the pre-request telemetry snapshot shared by BYOK and server paths.
 */
export const createEstimatedAiTokenTelemetry = (input: {
  /** 已解析的请求模型；用于请求过程中的公共诊断。 */
  model?: string;
  /** 已解析的 Provider 来源；与 token 用量 source 字段分开记录。 */
  providerSource?: AiProviderSource;
  /** 最终发送给 Provider 的渲染后文本。 */
  renderedPrompt?: string;
  /** 调用方已经计算好的输入 token 估算；缺省时由 renderedPrompt 计算。 */
  estimatedInputTokens?: number;
  /** 请求开始时为模型输出预留的 token 估算。 */
  estimatedOutputTokens: number;
}): AiTokenTelemetry => ({
  ...(input.model ? { model: input.model } : {}),
  ...(input.providerSource ? { providerSource: input.providerSource } : {}),
  estimatedInputTokens:
    input.estimatedInputTokens ??
    estimatePromptTokens({
      renderedPrompt: input.renderedPrompt,
    }),
  estimatedOutputTokens: input.estimatedOutputTokens,
  source: 'estimated',
});

/**
 * Merges provider usage into the existing telemetry snapshot.
 */
export const mergeAiUsageIntoTokenTelemetry = (
  /** 当前请求已有的 telemetry 快照。 */
  telemetry: AiTokenTelemetry,
  /** Provider 返回的原生用量；缺失时不改变现有快照。 */
  usage?: AiUsage
): AiTokenTelemetry => {
  if (!usage) {
    return telemetry;
  }
  return {
    ...telemetry,
    ...(typeof usage.inputQuantity === 'number'
      ? { actualInputTokens: usage.inputQuantity }
      : {}),
    ...(typeof usage.outputQuantity === 'number'
      ? { actualOutputTokens: usage.outputQuantity }
      : {}),
    ...(typeof usage.textInputTokens === 'number'
      ? { actualTextInputTokens: usage.textInputTokens }
      : {}),
    ...(typeof usage.imageInputTokens === 'number'
      ? { actualImageInputTokens: usage.imageInputTokens }
      : {}),
    ...(typeof usage.audioInputTokens === 'number'
      ? { actualAudioInputTokens: usage.audioInputTokens }
      : {}),
    ...(typeof usage.videoInputTokens === 'number'
      ? { actualVideoInputTokens: usage.videoInputTokens }
      : {}),
    ...(typeof usage.cachedInputTokens === 'number'
      ? { actualCachedInputTokens: usage.cachedInputTokens }
      : {}),
    ...(usage.rawUsagePayload !== undefined
      ? { rawUsagePayload: usage.rawUsagePayload }
      : {}),
    source:
      typeof usage.inputQuantity === 'number' &&
      typeof usage.outputQuantity === 'number'
        ? 'provider_usage'
        : 'fallback_total_only',
  };
};
