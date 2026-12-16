// 公共生成预算：覆盖归属、能力裁剪、未知窗口与 QA 同路径。
import { describe, expect, it } from 'vitest';
import { resolveAiTaskExecutionPolicy } from 'lib/ai/policy/aiTaskExecutionPolicyResolver';
import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';

describe('aiTaskExecutionPolicyResolver', () => {
  it('异常小窗口不能产生负生成额度，完整请求预检仍可拒绝', () => {
    const result = resolveAiTaskExecutionPolicy({ taskType: 'interview-answer', providerId: 'deepseek', modelId: 'model',
      modelCapability: { contextWindowTokens: 128, maxOutputTokens: 1024 },
    });
    expect(result.resourcePolicy.maxOutputTokens).toBeGreaterThan(0);
    expect(result.resourcePolicy.inputBudgetTokens).toBe(0);
  });
  it.each(SUPPORTED_AI_TASK_TYPES)(
    '%s 生成上限与统一安全余量共同约束输入',
    taskType => {
      const result = resolveAiTaskExecutionPolicy({
        taskType,
        providerId: 'ollama',
        modelId: 'model',
        defaultMaxOutputTokens: 2048,
        modelCapability: {
          contextWindowTokens: 8192,
          maxOutputTokens: 8192,
          runtimeContextWindowConfigurable: true,
        },
      });
      expect(result.resourcePolicy).toMatchObject({
        generationLimitScope: 'total',
        maxOutputTokens: 2048,
        inputBudgetTokens: 5888,
        contextWindowLimitTokens: 8192,
      });
      expect(result.resourcePolicy.contextWindowTokens).toBeUndefined();
      expect(result.diagnostics.runtimeContextWindowConfigurable).toBe(true);
    }
  );

  it('只读取当前 Provider/模型/任务覆盖，并受模型能力裁剪', () => {
    const result = resolveAiTaskExecutionPolicy({
      taskType: 'replay-card-review',
      providerId: 'ollama',
      modelId: 'model',
      modelCapability: { contextWindowTokens: 8000, maxOutputTokens: 2000 },
      bindingId: 'selected-binding',
      resourceConfig: {
        openai: { model: { 'replay-card-review': { maxOutputTokens: 999 } } },
        'selected-binding': {
          other: { 'replay-card-review': { maxOutputTokens: 888 } },
          model: {
            'replay-session-review': { maxOutputTokens: 777 },
            'replay-card-review': {
              inputCeilingTokens: 7000,
              contextWindowTokens: 10000,
              maxOutputTokens: 2500,
            },
          },
        },
      },
    });
    expect(result.resourcePolicy).toEqual({
      generationLimitScope: 'total',
      maxOutputTokens: 2000,
      inputBudgetTokens: 5744,
      contextWindowTokens: 8000,
      contextWindowLimitTokens: 8000,
      latencyClass: 'background',
    });
    expect(result.diagnostics).toMatchObject({
      source: 'custom',
      clamped: true,
      configuredOverride: {
        inputCeilingTokens: 7000,
        contextWindowTokens: 10000,
        maxOutputTokens: 2500,
      },
    });
  });

  it('未知模型保留用户输入上限，不伪造窗口', () => {
    const result = resolveAiTaskExecutionPolicy({
      taskType: 'review-plan-generation',
      providerId: 'private',
      bindingId: 'private-binding',
      modelId: 'model',
      resourceConfig: {
        'private-binding': {
          model: { 'review-plan-generation': { inputCeilingTokens: 5000 } },
        },
      },
    });
    expect(result.resourcePolicy).toEqual({
      generationLimitScope: 'total',
      maxOutputTokens: 8192,
      inputBudgetTokens: 5000,
      latencyClass: 'background',
    });
    expect(result.diagnostics.reason).toBe('model_capability_unknown');
  });

  it('QA 自定义窗口与生成覆盖没有独立旁路', () => {
    const result = resolveAiTaskExecutionPolicy({
      taskType: 'interview-answer',
      providerId: 'ollama',
      modelId: 'model',
      taskResourcePolicy: { contextWindowTokens: 4096 },
      bindingId: 'qa-binding',
      resourceConfig: {
        'qa-binding': { model: { 'interview-answer': { maxOutputTokens: 1000 } } },
      },
    });
    expect(result.resourcePolicy).toEqual({
      generationLimitScope: 'total',
      maxOutputTokens: 1000,
      contextWindowTokens: 4096,
      contextWindowLimitTokens: 4096,
      inputBudgetTokens: 2840,
      latencyClass: 'realtime',
    });
  });

  it('窗口不能容纳生成额度时保留零输入，交给完整请求明确报错', () => {
    const result = resolveAiTaskExecutionPolicy({
      taskType: 'review-plan-generation',
      providerId: 'ollama',
      modelId: 'model',
      modelCapability: { contextWindowTokens: 8192 },
    });
    expect(result.resourcePolicy.inputBudgetTokens).toBe(0);
    expect(result.resourcePolicy.maxOutputTokens).toBe(8192);
  });
});
