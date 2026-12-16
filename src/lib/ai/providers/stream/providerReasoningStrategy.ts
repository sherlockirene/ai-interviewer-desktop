import { extractReasoning } from './reasoningUtils';
import type { ProviderReasoningPlan } from '../providerProtocolPlanner';

export type ProviderReasoningStrategy = {
  enabled: boolean;
  read: (record: Record<string, unknown> | undefined) => string | undefined;
};

export function createProviderReasoningStrategy(
  plan: ProviderReasoningPlan
): ProviderReasoningStrategy {
  return {
    enabled: plan.enabled,
    read(record) {
      if (!plan.enabled || !record) {
        return undefined;
      }
      return extractReasoning(record);
    },
  };
}
