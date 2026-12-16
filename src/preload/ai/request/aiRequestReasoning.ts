// 中文：优先使用公共策略冻结的完整思考意图；直接 Provider 请求才采用防守性默认。
import type { AiRequestReasoning } from 'lib/ai/types';
import type { AiProviderId } from 'shared/ai/types';
import type { AuthModelCapabilities } from 'shared/auth/types';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';

/**
 * 中文：只读取已解析意图，不在执行层重新选择用户模型或任务参数。
 */
export const resolveRequestReasoning = (input: {
  /** 中文：直接请求的显式意图；不能覆盖公共策略已经冻结的任务意图。 */
  explicitReasoning?: AiRequestReasoning;
  /** 中文：设置层已解析的模型能力和用户偏好，不是完整设置快照。 */
  reasoningConfig?: {
    /** 中文：选择层已完成解析；空意图也应原样保留，不重新读取默认值。 */
    resolved?: boolean;
    /** 中文：与任务预算一起冻结的完整思考意图。 */
    reasoning?: AiRequestReasoning;
    modelCapabilities?: Partial<Record<AiProviderId, AuthModelCapabilities>>;
  };
  /** 中文：本次路由最终选中的 Provider。 */
  providerId: AiProviderId;
  /** 中文：本次路由最终选中的模型。 */
  model: string;
}): AiRequestReasoning | undefined => {
  if (input.reasoningConfig?.resolved) {
    return input.reasoningConfig.reasoning;
  }
  if (input.explicitReasoning) {
    return input.explicitReasoning;
  }
  if (!input.model.trim()) {
    return undefined;
  }
  const modelCapabilities =
    input.reasoningConfig?.modelCapabilities?.[input.providerId];
  const capabilityProfile = resolveModelCapabilityProfile({
    providerId: input.providerId,
    model: input.model,
    modelCapabilities,
  });
  if (
    capabilityProfile.reasoning.state !== 'supported' &&
    capabilityProfile.reasoning.state !== 'fixed'
  ) {
    return undefined;
  }
  return {
    enabled: capabilityProfile.reasoning.defaultEnabled ?? false,
  };
};
