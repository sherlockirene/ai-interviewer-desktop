import { AI_CONTEXT_SAFETY_TOKENS } from '../policy/aiTaskExecutionPolicyConstants';
import type { AiRequestResourcePolicy } from '../types';
import type { AiContextBudgetDiagnostics } from './aiContextBudgetDiagnostics';

export const AI_CONTEXT_BUDGET_EXCEEDED = 'ai_context_budget_exceeded' as const;

/** 公共预算层发现不可拆分输入超出预算时抛出的稳定错误。 */
export class AiContextBudgetError extends Error {
  readonly code = AI_CONTEXT_BUDGET_EXCEEDED;
  /** 中文：供唯一通知与 Debug 共同读取的安全诊断。 */
  readonly budgetDiagnostics: AiContextBudgetDiagnostics;

  constructor(
    /** 中文：不可拆分输入实际占用的 Token 数。 */
    readonly requiredTokens: number,
    /** 中文：当前任务允许使用的输入 Token 数。 */
    readonly budgetTokens: number,
    /** 中文：与请求一起冻结的有效策略，仅用于解释失败，不修改预算。 */
    policy?: AiRequestResourcePolicy,
    /** 中文：触发预算校验的实际文本范围。 */
    estimateScope: AiContextBudgetDiagnostics['estimateScope'] = 'core_input'
  ) {
    super(
      `AI context requires ${requiredTokens} tokens but budget is ${budgetTokens}.`
    );
    this.name = 'AiContextBudgetError';
    const window =
      policy?.contextWindowTokens ?? policy?.contextWindowLimitTokens;
    const windowInput =
      window === undefined
        ? Number.POSITIVE_INFINITY
        : Math.max(
            0,
            window - (policy?.maxOutputTokens ?? 0) - AI_CONTEXT_SAFETY_TOKENS
          );
    this.budgetDiagnostics = {
      requiredTokens,
      budgetTokens,
      estimateScope,
      safetyTokens: AI_CONTEXT_SAFETY_TOKENS,
      ...(policy?.maxOutputTokens !== undefined
        ? { maxOutputTokens: policy.maxOutputTokens }
        : {}),
      ...(policy?.contextWindowTokens !== undefined
        ? { contextWindowTokens: policy.contextWindowTokens }
        : {}),
      ...(policy?.contextWindowLimitTokens !== undefined
        ? { contextWindowLimitTokens: policy.contextWindowLimitTokens }
        : {}),
      ...(policy?.inputBudgetTokens !== undefined
        ? { inputBudgetTokens: policy.inputBudgetTokens }
        : {}),
      limitingFactor:
        budgetTokens < windowInput
          ? 'input_budget'
          : policy?.contextWindowTokens !== undefined
            ? 'context_window'
            : policy?.contextWindowLimitTokens !== undefined
              ? 'model_window'
              : 'input_budget',
    };
  }
}
