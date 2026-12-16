/**
 * 中文：预算失败可安全展示的诊断摘要；不包含输入正文、凭据或原始异常。
 */
export type AiContextBudgetDiagnostics = {
  /** 中文：核心原文或最终完整请求文本的估算范围。 */
  estimateScope: 'core_input' | 'complete_request_text';
  /** 中文：本次估算需要的输入 Token，不是精确计费量。 */
  requiredTokens: number;
  /** 中文：完成生成额度与包装预留后允许的输入 Token。 */
  budgetTokens: number;
  /** 中文：实际生效的生成额度；未配置时保持缺省。 */
  maxOutputTokens?: number;
  /** 中文：公共安全预留。 */
  safetyTokens: number;
  /** 中文：用户显式窗口，未配置时缺省。 */
  contextWindowTokens?: number;
  /** 中文：冻结策略中的窗口上限，缺失不伪造模型容量。 */
  contextWindowLimitTokens?: number;
  /** 中文：冻结策略中的输入上限，包含任务取舍后的核心可用空间。 */
  inputBudgetTokens?: number;
  /** 中文：实际阻止输入的约束，不指示切换 Provider。 */
  limitingFactor: 'input_budget' | 'context_window' | 'model_window';
};

/** 中文：跨通知和 Debug 只读取白名单数值，禁止展开任意错误属性。 */
export const readAiContextBudgetDiagnostics = (
  /** 中文：原始错误；未知形状或不合法诊断保持缺省。 */
  error: unknown
): AiContextBudgetDiagnostics | undefined => {
  if (!error || typeof error !== 'object') return undefined;
  const raw = (error as { budgetDiagnostics?: unknown }).budgetDiagnostics;
  if (!raw || typeof raw !== 'object') return undefined;
  const value = raw as Record<string, unknown>;
  const isTokenCount = (count: unknown): count is number =>
    typeof count === 'number' && Number.isSafeInteger(count) && count >= 0;
  if (
    !isTokenCount(value.requiredTokens) ||
    !isTokenCount(value.budgetTokens) ||
    !isTokenCount(value.safetyTokens) ||
    (value.estimateScope !== 'core_input' &&
      value.estimateScope !== 'complete_request_text') ||
    (value.limitingFactor !== 'input_budget' &&
      value.limitingFactor !== 'context_window' &&
      value.limitingFactor !== 'model_window')
  ) {
    return undefined;
  }
  return {
    requiredTokens: value.requiredTokens,
    budgetTokens: value.budgetTokens,
    safetyTokens: value.safetyTokens,
    estimateScope: value.estimateScope,
    limitingFactor: value.limitingFactor,
    ...Object.fromEntries(
      [
        'maxOutputTokens',
        'contextWindowTokens',
        'contextWindowLimitTokens',
        'inputBudgetTokens',
      ]
        .filter(key => isTokenCount(value[key]))
        .map(key => [key, value[key]])
    ),
  };
};
