import type { AiProviderTransportResult } from './types';

/** 文本 Provider 空结果校验参数。 */
export type AiProviderTextResultValidationOptions = {
  /** Provider 需要保留的空结果错误消息；缺省使用公共消息。 */
  emptyMessage?: string;
};

/**
 * 保证文本任务只接收包含正文的 Provider transport 结果。
 */
export const requireProviderTextResult = (
  /** Provider 已完成协议解析的原始结果。 */
  result: AiProviderTransportResult,
  /** 当前 Provider 的空结果诊断选项。 */
  options: AiProviderTextResultValidationOptions = {}
): AiProviderTransportResult => {
  if (result.rawText.trim()) {
    return result;
  }

  const providerUsage = result.usage
    ? {
        inputQuantity: result.usage.inputQuantity ?? 0,
        outputQuantity: result.usage.outputQuantity ?? 0,
      }
    : undefined;
  const streamDebug = result._streamDebug ?? {
    providerId: result.provider?.id,
    model: result.model,
    providerRequestId: result.providerRequestId,
    accumulatedContent: result.rawText,
    reasoning: result.reasoning ?? '',
    tokenUsage: providerUsage
      ? {
          input: providerUsage.inputQuantity,
          output: providerUsage.outputQuantity,
        }
      : undefined,
  };

  throw Object.assign(
    new Error(
      options.emptyMessage ?? 'AI provider response did not include content.'
    ),
    {
      code: 'provider_empty_response',
      aiTaskPhase: 'provider_transport' as const,
      streamDebug,
      providerUsage,
    }
  );
};
