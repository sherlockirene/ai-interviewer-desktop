// 旧三项预算仅在设置加载边界迁移，执行层不认识旧设置字段。
import {
  normalizeAiTaskParameterConfig,
  normalizeAiTaskParameterOverride,
} from 'lib/ai/aiTaskParameterConfig';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';
import type { AiTaskParameterConfig, AiTaskType } from 'lib/ai/types';
import {
  resolveCapabilitySelectionBinding,
  type CapabilityBinding,
  type CapabilitySelection,
} from 'shared/capabilities/capabilitySelection';

/** 中文：规范化旧任务预算并删除输出预留；新输入上限优先，重复加载幂等。 */
export const migrateAiTaskParameterConfig = (
  /** 中文：持久化存储中的未知格式，不含任何密钥。 */
  value: unknown
) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const migrated: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const [provider, models] of Object.entries(value)) {
    if (!models || typeof models !== 'object' || Array.isArray(models))
      continue;
    migrated[provider] = {};
    for (const [model, tasks] of Object.entries(models)) {
      if (!tasks || typeof tasks !== 'object' || Array.isArray(tasks)) continue;
      migrated[provider][model] = {};
      for (const [task, override] of Object.entries(tasks)) {
        if (
          !override ||
          typeof override !== 'object' ||
          Array.isArray(override)
        )
          continue;
        const raw = override as Record<string, unknown>;
        migrated[provider][model][task] = {
          maxOutputTokens: raw.maxOutputTokens,
          contextWindowTokens: raw.contextWindowTokens,
          inputCeilingTokens: raw.inputCeilingTokens ?? raw.inputBudgetTokens,
          reasoning: raw.reasoning,
        };
      }
    }
  }
  return normalizeAiTaskParameterConfig(migrated);
};

/** 中文：旧 Provider/模型偏好只在加载时迁移到当前实际使用的任务 Binding。 */
export const migrateAiTaskParameters = (input: {
  /** 中文：新的绑定级参数。 */
  current?: unknown;
  /** 中文：旧预算和旧模型开关，不得在执行时读取。 */
  legacyResources?: unknown;
  legacyReasoning?: unknown;
  /** 中文：迁移已完成的正式路由身份。 */
  bindings: Record<string, CapabilityBinding>;
  domainSelection?: CapabilitySelection;
  taskSelections: Partial<Record<AiTaskType, CapabilitySelection>>;
}): AiTaskParameterConfig => {
  const next = normalizeAiTaskParameterConfig(input.current);
  const resources = migrateAiTaskParameterConfig(input.legacyResources);
  const reasoning = input.legacyReasoning as
    | Record<string, Record<string, unknown>>
    | undefined;
  for (const task of SUPPORTED_AI_TASK_TYPES) {
    const binding = resolveCapabilitySelectionBinding(
      input.taskSelections[task] ?? input.domainSelection,
      Object.values(input.bindings)
    );
    if (!binding || binding.domain !== 'ai' || !binding.modelId) continue;
    const oldEnabled = reasoning?.[binding.providerId]?.[binding.modelId];
    const old = normalizeAiTaskParameterOverride({
      ...resources[binding.providerId]?.[binding.modelId]?.[task],
      ...(typeof oldEnabled === 'boolean'
        ? { reasoning: { mode: oldEnabled ? 'enabled' : 'disabled' } }
        : {}),
    });
    if (!old) continue;
    next[binding.bindingId] ??= {};
    next[binding.bindingId][binding.modelId] ??= {};
    next[binding.bindingId][binding.modelId][task] = {
      ...old,
      ...next[binding.bindingId][binding.modelId][task],
    };
  }
  return next;
};
