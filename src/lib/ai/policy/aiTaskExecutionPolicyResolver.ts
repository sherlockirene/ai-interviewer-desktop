import { resolveAiGenerationIntent } from 'lib/ai/aiGenerationIntent';
// 全部文本任务复用的生成意图与输入空间计算，不选择 Provider 或读取设置。
import {
  type AiTokenBudgetRange,
  DEFAULT_AI_MAX_OUTPUT_TOKENS,
  normalizeAiTokenLimit,
  readAiTaskParameterOverride,
} from 'lib/ai/aiTaskParameterConfig';
import type {
  AiReasoningPreference,
  AiRequestReasoning,
  AiRequestResourcePolicy,
  AiRequestSelectionSnapshot,
  AiTaskParameterConfig,
  AiTaskParameterOverride,
  AiTaskType,
} from 'lib/ai/types';
import { resolveModelCapabilityProfile } from 'shared/ai/modelCapabilities';
import type { AuthModelCapability } from 'shared/auth/types';
import { AI_CONTEXT_SAFETY_TOKENS } from './aiTaskExecutionPolicyConstants';

/** 中文：控件与执行共同读取精确模型限制，不按 Provider 硬编码范围。 */
export const resolveAiTaskBudgetRanges = (input: {
  /** 中文：当前来源、凭据与模型的能力声明。 */
  modelCapability?: AuthModelCapability;
  /** 中文：实际生成额度，用于计算窗口最低容量。 */
  maxOutputTokens: number;
  /** 中文：用户显式窗口约束；不改变未配置窗口时的既有执行裁剪。 */
  contextWindowTokens?: number;
}): { generation: AiTokenBudgetRange; contextWindow: AiTokenBudgetRange } => {
  // 中文：供应商声明不是用户旧配置；非法整数不能通过截断变成可信上限。
  const declaredLimit = (value: number | undefined) =>
    value !== undefined && Number.isSafeInteger(value) && value > 0
      ? value
      : undefined;
  const maxGeneration = declaredLimit(input.modelCapability?.maxOutputTokens);
  const maxWindow = declaredLimit(input.modelCapability?.contextWindowTokens);
  const outputCeiling = Math.min(
    maxGeneration ?? Number.POSITIVE_INFINITY,
    Math.min(
      maxWindow ?? Number.POSITIVE_INFINITY,
      input.contextWindowTokens ?? Number.POSITIVE_INFINITY
    ) -
      AI_CONTEXT_SAFETY_TOKENS -
      1
  );
  return {
    generation: {
      min: 1,
      ...(maxGeneration !== undefined && Number.isFinite(outputCeiling)
        ? { max: outputCeiling }
        : {}),
    },
    contextWindow: {
      min: input.maxOutputTokens + AI_CONTEXT_SAFETY_TOKENS + 1,
      ...(maxWindow === undefined ? {} : { max: maxWindow }),
    },
  };
};

export type AiTaskExecutionPolicyDiagnostics = {
  /** 中文：当前能力未应用的意图字段，供设置提示使用，不含凭据或正文。 */
  omitted: readonly string[];
  /** 中文：生成意图来自全局继承或任务覆盖。 */
  source: 'automatic' | 'custom';
  /** 中文：当前 Provider、模型和任务的设置值，不修改用户原值。 */
  configuredOverride?: AiTaskParameterOverride;
  /** 中文：模型总窗口是否已知；未知不伪造上限。 */
  modelCapabilityKnown: boolean;
  /** 中文：生成或窗口值是否被已知模型能力裁剪。 */
  clamped: boolean;
  /** 中文：当前有效总生成额度下仍可选择的最大思考预算。 */
  reasoningBudgetMaxTokens?: number;
  /** 中文：Adapter 是否可配置运行窗口。 */
  runtimeContextWindowConfigurable: boolean;
  /** 中文：未裁剪前用户实际设置或继承的生成上限。 */
  configuredMaxOutputTokens?: number;
  /** 中文：当前思考状态与协议是否能落实总生成额度；数值上限未知不等于协议未知。 */
  generationLimitSupported: boolean;
  /** 中文：用于 UI/debug 的稳定诊断。 */
  reason?: 'model_capability_unknown';
};

export type AiTaskExecutionPolicy = {
  /** 中文：与预算同次能力校验的有效思考意图。 */
  reasoning?: AiRequestReasoning;
  /** 中文：设置层与预算一起冻结的正式选择，纯策略计算本身不选择路由。 */
  selectionSnapshot?: AiRequestSelectionSnapshot;
  /** 中文：共同冻结的资源意图，完整请求准备后确定实际运行窗口。 */
  resourcePolicy: AiRequestResourcePolicy;
  /** 中文：不包含正文或密钥的设置及有效值诊断。 */
  diagnostics: AiTaskExecutionPolicyDiagnostics;
};

/** 中文：冻结一次请求策略，不允许在途设置变化修改当前预算。 */
export const freezeAiTaskExecutionPolicy = (
  policy: AiTaskExecutionPolicy
): AiTaskExecutionPolicy =>
  Object.freeze({
    ...(policy.reasoning
      ? { reasoning: Object.freeze({ ...policy.reasoning }) }
      : {}),
    ...(policy.selectionSnapshot
      ? { selectionSnapshot: policy.selectionSnapshot }
      : {}),
    resourcePolicy: Object.freeze({ ...policy.resourcePolicy }),
    diagnostics: Object.freeze({
      ...policy.diagnostics,
      omitted: Object.freeze([...policy.diagnostics.omitted]),
      ...(policy.diagnostics.configuredOverride
        ? {
            configuredOverride: Object.freeze({
              ...policy.diagnostics.configuredOverride,
            }),
          }
        : {}),
    }),
  });

/** 中文：按最终 Binding 合并生成意图；QA 和其他文本任务使用完全相同的路径。 */
export const resolveAiTaskExecutionPolicy = (input: {
  /** 中文：当前业务任务，仅决定覆盖归属及交互延迟等级。 */
  taskType: AiTaskType;
  /** 中文：正式绑定已选定的 Provider。 */
  providerId: string;
  /** 中文：正式 Binding 身份，隔离来源及凭据；纯预算调用可无覆盖。 */
  bindingId?: string;
  /** 中文：正式绑定已选定的模型。 */
  modelId: string;
  /** 中文：当前来源、档案、凭据的精确模型能力。 */
  modelCapability?: AuthModelCapability;
  /** 中文：冻结设置中的思考意图；未指定时采用模型声明的默认状态。 */
  reasoning?: AiReasoningPreference;
  /** 中文：设置中的全局生成上限。 */
  defaultMaxOutputTokens?: number;
  /** 中文：TaskSpec 的资源需求；用户意图优先。 */
  taskResourcePolicy?: AiRequestResourcePolicy;
  /** 中文：用户的精确任务覆盖。 */
  resourceConfig?: AiTaskParameterConfig;
}): AiTaskExecutionPolicy => {
  const override = input.bindingId
    ? readAiTaskParameterOverride({ ...input, bindingId: input.bindingId })
    : undefined;
  const configured =
    override?.maxOutputTokens ??
    normalizeAiTokenLimit(input.defaultMaxOutputTokens) ??
    DEFAULT_AI_MAX_OUTPUT_TOKENS;
  const ranges = resolveAiTaskBudgetRanges({
    modelCapability: input.modelCapability,
    maxOutputTokens: configured,
  });
  // 中文：范围无解时仍保留正生成额度和零输入，由完整请求预检明确拒绝。
  const numericMaxOutputTokens = Math.max(
    1,
    Math.min(configured, ranges.generation.max ?? Number.POSITIVE_INFINITY)
  );
  const profile = resolveModelCapabilityProfile({
    providerId: input.providerId,
    model: input.modelId,
    modelCapabilities: input.modelCapability
      ? { [input.modelId]: input.modelCapability }
      : undefined,
  });
  const preference = override?.reasoning ?? input.reasoning;
  // 中文：模型默认只采用能力声明，不应用历史自定义强度和预算。
  const customReasoning =
    preference?.mode === 'model_default' ? undefined : preference;
  const enabled =
    preference?.mode === 'enabled'
      ? true
      : preference?.mode === 'disabled'
        ? false
        : profile.reasoning.defaultEnabled;
  const allocation = resolveAiGenerationIntent({
    capabilityProfile: profile,
    intent: {
      ...(enabled === undefined
        ? {}
        : {
            reasoning: {
              enabled,
              ...(customReasoning?.effort ? { effort: customReasoning.effort } : {}),
              ...(customReasoning?.budgetTokens
                ? { budgetTokens: customReasoning.budgetTokens }
                : {}),
            },
          }),
      resourcePolicy: {
        generationLimitScope: 'total',
        maxOutputTokens: numericMaxOutputTokens,
      },
    },
  });
  const maxOutputTokens =
    allocation.effective.resourcePolicy?.maxOutputTokens ??
    numericMaxOutputTokens;
  const customWindow =
    override?.contextWindowTokens ??
    input.taskResourcePolicy?.contextWindowTokens;
  const modelWindow = ranges.contextWindow.max;
  const windowLimit = Math.min(
    customWindow ?? Number.POSITIVE_INFINITY,
    modelWindow ?? Number.POSITIVE_INFINITY
  );
  const inputLimit = Math.min(
    override?.inputCeilingTokens ?? Number.POSITIVE_INFINITY,
    input.taskResourcePolicy?.inputBudgetTokens ?? Number.POSITIVE_INFINITY,
    Number.isFinite(windowLimit)
      ? Math.max(0, windowLimit - maxOutputTokens - AI_CONTEXT_SAFETY_TOKENS)
      : Number.POSITIVE_INFINITY
  );
  const latencyClass =
    input.taskType === 'interview-answer'
      ? 'realtime'
      : input.taskType === 'interviewer-first-question' ||
          input.taskType === 'interviewer-next-question-suggestion'
        ? 'interactive'
        : 'background';
  const configuredReasoningBudget =
    preference?.mode === 'model_default' ? undefined : preference?.budgetTokens;
  const effectiveReasoningBudget = allocation.effective.reasoning?.budgetTokens;
  const reasoningBudgetMaxTokens =
    allocation.effective.reasoning?.enabled &&
    input.modelCapability?.reasoning?.maxBudgetTokens !== undefined
      ? Math.max(
          0,
          Math.min(
            input.modelCapability.reasoning.maxBudgetTokens,
            maxOutputTokens - 1
          )
        )
      : undefined;
  return freezeAiTaskExecutionPolicy({
    ...(allocation.effective.reasoning
      ? { reasoning: allocation.effective.reasoning }
      : {}),
    resourcePolicy: {
      generationLimitScope: 'total',
      maxOutputTokens,
      ...(allocation.effective.resourcePolicy?.maxAnswerTokens !== undefined
        ? {
            maxAnswerTokens:
              allocation.effective.resourcePolicy.maxAnswerTokens,
          }
        : {}),
      latencyClass,
      ...(Number.isFinite(inputLimit) ? { inputBudgetTokens: inputLimit } : {}),
      ...(Number.isFinite(windowLimit)
        ? { contextWindowLimitTokens: windowLimit }
        : {}),
      ...(customWindow !== undefined
        ? { contextWindowTokens: windowLimit }
        : {}),
    },
    diagnostics: {
      omitted: allocation.omitted,
      source: override ? 'custom' : 'automatic',
      ...(override ? { configuredOverride: override } : {}),
      configuredMaxOutputTokens: configured,
      generationLimitSupported: !allocation.error,
      modelCapabilityKnown: modelWindow !== undefined,
      clamped:
        maxOutputTokens !== configured ||
        (configuredReasoningBudget !== undefined &&
          effectiveReasoningBudget !== undefined &&
          configuredReasoningBudget !== effectiveReasoningBudget) ||
        (customWindow !== undefined && windowLimit !== customWindow),
      ...(reasoningBudgetMaxTokens !== undefined
        ? { reasoningBudgetMaxTokens }
        : {}),
      runtimeContextWindowConfigurable:
        input.modelCapability?.runtimeContextWindowConfigurable ?? false,
      ...(modelWindow === undefined
        ? { reason: 'model_capability_unknown' }
        : {}),
    },
  });
};
