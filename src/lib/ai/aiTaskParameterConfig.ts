// 中文：任务参数归一化与精确 Binding 读取，复用统一预算数值规则。
import { isAiTaskType } from './taskTypes';
import type {
  AiReasoningPreference,
  AiTaskParameterConfig,
  AiTaskParameterOverride,
  AiTaskType,
} from './types';

/** 中文：清洗用户思考偏好，不把未知能力或非法档位转换成另一档位。 */
export const normalizeAiReasoningPreference = (
  /** 中文：设置提交或持久化的未知数据。 */
  value: unknown
): AiReasoningPreference | undefined => {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as Record<string, unknown>;
  if (!['model_default', 'enabled', 'disabled'].includes(String(raw.mode)))
    return undefined;
  const effort = ['low', 'medium', 'high', 'max'].includes(String(raw.effort))
    ? (raw.effort as AiReasoningPreference['effort'])
    : undefined;
  const budgetTokens = normalizeAiTokenLimit(raw.budgetTokens);
  return {
    mode: raw.mode as AiReasoningPreference['mode'],
    ...(effort ? { effort } : {}),
    ...(budgetTokens ? { budgetTokens } : {}),
  };
};

/** 全局生成上限的安装默认值，不代表模型能力或计费预估。 */
export const DEFAULT_AI_MAX_OUTPUT_TOKENS = 8192;

/** 归一化设置中的正整数 token 数；不足一个 token 的数值无效。 */
export const normalizeAiTokenLimit = (value: unknown): number | undefined =>
  typeof value === 'number' &&
  Number.isSafeInteger(Math.floor(value)) &&
  value >= 1
    ? Math.floor(value)
    : undefined;

/** 中文：已知模型允许的编辑范围；缺少 max 表示上限未知而不是无限能力。 */
export interface AiTokenBudgetRange {
  /** 中文：允许的最小安全整数。 */
  min: number;
  /** 中文：模型明确声明的最大值，未知时省略。 */
  max?: number;
}

/** 中文：严格验证用户提交值，不静默舍入或改写意图。 */
export const isAiTokenBudgetValid = (
  value: number,
  range: AiTokenBudgetRange
): boolean =>
  Number.isSafeInteger(value) &&
  value >= range.min &&
  (range.max === undefined || value <= range.max);

/** 清洗单项任务资源覆盖，非法数值不会进入设置真相源。 */
export const normalizeAiTaskParameterOverride = (
  value: unknown
): AiTaskParameterOverride | undefined => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return undefined;
  }
  const raw = value as Record<string, unknown>;
  const maxOutputTokens = normalizeAiTokenLimit(raw.maxOutputTokens);
  const inputCeilingTokens = normalizeAiTokenLimit(raw.inputCeilingTokens);
  const contextWindowTokens = normalizeAiTokenLimit(raw.contextWindowTokens);
  const reasoning = normalizeAiReasoningPreference(raw.reasoning);
  const normalized: AiTaskParameterOverride = {
    ...(reasoning ? { reasoning } : {}),
    ...(maxOutputTokens !== undefined ? { maxOutputTokens } : {}),
    ...(inputCeilingTokens !== undefined ? { inputCeilingTokens } : {}),
    ...(contextWindowTokens !== undefined ? { contextWindowTokens } : {}),
  };
  return Object.keys(normalized).length > 0 ? normalized : undefined;
};

/** 清洗按 Provider、模型和任务分层保存的资源配置。 */
export const normalizeAiTaskParameterConfig = (
  value: unknown
): AiTaskParameterConfig => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }
  const normalized: AiTaskParameterConfig = {};
  for (const [providerId, rawModels] of Object.entries(value)) {
    const normalizedProviderId = providerId.trim();
    if (
      !normalizedProviderId ||
      !rawModels ||
      typeof rawModels !== 'object' ||
      Array.isArray(rawModels)
    ) {
      continue;
    }
    for (const [modelId, rawTasks] of Object.entries(rawModels)) {
      const normalizedModelId = modelId.trim();
      if (
        !normalizedModelId ||
        !rawTasks ||
        typeof rawTasks !== 'object' ||
        Array.isArray(rawTasks)
      ) {
        continue;
      }
      for (const [taskType, rawOverride] of Object.entries(rawTasks)) {
        if (!isAiTaskType(taskType)) {
          continue;
        }
        const override = normalizeAiTaskParameterOverride(rawOverride);
        if (!override) {
          continue;
        }
        normalized[normalizedProviderId] ??= {};
        normalized[normalizedProviderId][normalizedModelId] ??= {};
        normalized[normalizedProviderId][normalizedModelId][taskType] =
          override;
      }
    }
  }
  return normalized;
};

/** 中文：读取与正式 Binding、模型和任务精确匹配的参数覆盖。 */
export const readAiTaskParameterOverride = (input: {
  /** 中文：已解析的正式 Binding 身份，含来源与凭据归属。 */
  bindingId: string;
  /** 已解析的模型标识。 */
  modelId: string;
  /** 当前 AI 任务类型。 */
  taskType: AiTaskType;
  /** 用户保存的完整任务资源配置。 */
  resourceConfig?: AiTaskParameterConfig;
}): AiTaskParameterOverride | undefined =>
  normalizeAiTaskParameterOverride(
    input.resourceConfig?.[input.bindingId]?.[input.modelId]?.[input.taskType]
  );
