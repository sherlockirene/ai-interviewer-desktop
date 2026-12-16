import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';

import {
  createAiTaskStageError,
  unwrapAiTaskStageError,
} from '../aiTaskFailure';
import { resolveAiTaskExecutionSelection } from '../aiTaskExecutionSelection';
import { createAiCapabilityRuntime } from '../../aiCapabilityRuntime';

/** 中文：选择编排测试显式注入测试 Registry。 */
const providerRegistry = createAiCapabilityRuntime().llmProviderRegistry;

const readSettingsSnapshot = vi.hoisted(() => vi.fn());
const resolveAiTaskSelection = vi.hoisted(() => vi.fn());

vi.mock('../../core/aiConfig', () => ({
  readSettingsSnapshot,
}));

vi.mock('../aiTaskSelection', async () => {
  const actual = await vi.importActual<
    typeof import('../aiTaskSelection')
  >('../aiTaskSelection');
  return {
    ...actual,
    resolveAiTaskSelection: resolveAiTaskSelection,
  };
});

describe('aiTaskExecutionSelection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(SUPPORTED_AI_TASK_TYPES)(
    '为任务 %s 读取同一设置快照并将正确任务类型交给路由选择',
    /** 中文：当前参数是运行时支持的一个业务 AI 任务。 */
    async taskType => {
      const snapshot = {};
      const selection = { providerId: 'openai' };
      readSettingsSnapshot.mockResolvedValue(snapshot);
      resolveAiTaskSelection.mockResolvedValue(selection);

      const result = await resolveAiTaskExecutionSelection({
        taskType,
        providerRegistry,
      });

      expect(readSettingsSnapshot).toHaveBeenCalledOnce();
      expect(resolveAiTaskSelection).toHaveBeenCalledWith(snapshot, {
        taskType,
        providerRegistry,
      });
      expect(result).toBe(selection);
    }
  );

  it('wraps selection errors with the selection stage', async () => {
    const error = new Error('selection failed');
    readSettingsSnapshot.mockResolvedValue({});
    resolveAiTaskSelection.mockRejectedValue(error);

    const wrapped = await resolveAiTaskExecutionSelection({
      taskType: 'interview-answer',
      providerRegistry,
    }).catch(cause => cause);

    expect(unwrapAiTaskStageError(wrapped)).toEqual(
      unwrapAiTaskStageError(
        createAiTaskStageError('selection', error)
      )
    );
  });
});
