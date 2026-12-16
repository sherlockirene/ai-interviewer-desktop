import type { Logger } from 'lib/logger/Logger';
import { resolveBuiltinAiProviderManifest } from 'shared/providers';
import type { ProviderCapabilityDefaults } from 'shared/providers/types';

export type ProviderReasoningPlan = {
  /** 中文：是否按该协议读取响应中的 reasoning 字段；不是模型是否支持 reasoning。 */
  enabled: boolean;
  deltaField?: string;
  messageField?: string;
};

/** 中文：只描述 Provider 固定协议规则，不承载模型能力判断。 */
export type ProviderProtocolPlan = {
  providerId: string;
  protocolFamily: 'openai-compatible' | 'ollama' | 'anthropic' | 'custom';
  reasoning: ProviderReasoningPlan;
};

type ProtocolPlanInput = {
  providerId: string;
};

const createBasePlan = (
  providerId: string,
  overrides?: {
    protocolFamily?: ProviderProtocolPlan['protocolFamily'];
    reasoning?: ProviderProtocolPlan['reasoning'];
  }
): ProviderProtocolPlan => ({
  providerId,
  protocolFamily: overrides?.protocolFamily ?? 'custom',
  reasoning: overrides?.reasoning ?? { enabled: false },
});

const buildPlanFromDefaults = (
  providerId: string,
  defaults?: ProviderCapabilityDefaults
): ProviderProtocolPlan =>
  createBasePlan(providerId, {
    protocolFamily: defaults?.protocolFamily,
    reasoning: defaults?.reasoning,
  });

export function resolveProviderProtocolPlan(
  input: ProtocolPlanInput
): ProviderProtocolPlan {
  const providerId = input.providerId.trim();

  return buildPlanFromDefaults(
    providerId,
    resolveBuiltinAiProviderManifest(providerId)?.capabilityDefaults
  );
}

/**
 * 中文注释：统一记录 Provider 协议规划日志，避免各 Provider 重复拼装字段。
 */
export function logProviderProtocolPlan(
  logger: Logger | undefined,
  input: ProtocolPlanInput,
  plan: ProviderProtocolPlan
): void {
  if (!logger) {
    return;
  }
  logger.info('provider.protocol.plan', {
    providerId: plan.providerId,
    protocolFamily: plan.protocolFamily.replace('-', '_'),
    reasoningEnabled: plan.reasoning.enabled,
    reasoningDeltaField: plan.reasoning.deltaField ?? null,
    reasoningMessageField: plan.reasoning.messageField ?? null,
  });
}
