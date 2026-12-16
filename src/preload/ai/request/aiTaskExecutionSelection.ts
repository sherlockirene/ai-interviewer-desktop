import type { AiRequestSelectionSnapshot, AiTaskType } from 'lib/ai/types';
// Resolves selection for one AI task execution and normalizes selection-stage failures.
import { readSettingsSnapshot } from '../core/aiConfig';
import type { AiProviderRegistry } from '../core/providerRegistry';
import { createAiTaskStageError } from './aiTaskFailure';
import { resolveAiTaskSelection } from './aiTaskSelection';

/**
 * Reads settings and resolves the provider/model selection for one task.
 */
export const resolveAiTaskExecutionSelection = async (input: {
  /** 中文：业务准备开始前冻结的正式选择，不含密钥。 */
  selectionSnapshot?: AiRequestSelectionSnapshot;
  taskType?: AiTaskType;
  /** 中文：Preload 装配根注入的 LLM Provider Registry。 */
  providerRegistry: AiProviderRegistry;
}) => {
  const snapshot = await readSettingsSnapshot();
  try {
    return await resolveAiTaskSelection(snapshot, {
      taskType: input.taskType,
      ...(input.selectionSnapshot
        ? { selectionSnapshot: input.selectionSnapshot }
        : {}),
      providerRegistry: input.providerRegistry,
    });
  } catch (error) {
    throw createAiTaskStageError('selection', error);
  }
};
