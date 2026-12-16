// AI 请求资源诊断测试：只记录安全的预算与长度摘要，不保存 Prompt 正文。
import { describe, expect, it } from 'vitest';

import { createAiTaskPromptDiagnostics } from '../createExtractionPromptDiagnostics';

describe('createAiTaskPromptDiagnostics', () => {
  it('使用完整请求校验后的预算与估算，而不是准备前的策略', async () => {
    const diagnostics = await createAiTaskPromptDiagnostics({
      taskType: 'replay-card-review',
      prepared: {
        question: '请评价回答',
        resourcePolicy: {
          maxOutputTokens: 1024,
          contextWindowTokens: 1680,
          estimatedInputTokens: 400,
          inputEstimateScope: 'text_only',
        },
      },
      executionPolicy: {
        resourcePolicy: { maxOutputTokens: 1024 },
        diagnostics: {
          omitted: [],
          source: 'automatic',
          modelCapabilityKnown: false,
          generationLimitSupported: true,
          clamped: false,
          runtimeContextWindowConfigurable: true,
        },
      },
    });
    expect(diagnostics.resourcePolicy?.final).toEqual({
      maxOutputTokens: 1024,
      contextWindowTokens: 1680,
      estimatedInputTokens: 400,
      inputEstimateScope: 'text_only',
    });
    expect(diagnostics.resourcePolicy?.estimatedInputTokens).toBe(400);
  });
  it('记录配置值、最终策略、输入估算、裁剪与Provider运行时支持', async () => {
    const diagnostics = await createAiTaskPromptDiagnostics({
      taskType: 'replay-card-review',
      prepared: {
        question: '请评价这次回答',
        systemPrompt: '你是面试复盘教练',
        context: '问题、参考答案与实际回答',
        resourcePolicy: {
          inputBudgetTokens: 5000,
          contextWindowTokens: 8000,
          latencyClass: 'background',
        },
      },
      executionPolicy: {
        resourcePolicy: {
          inputBudgetTokens: 5000,
          contextWindowTokens: 8000,
          latencyClass: 'background',
        },
        diagnostics: {
          omitted: [],
          source: 'custom',
          configuredOverride: {
            inputCeilingTokens: 9000,
            contextWindowTokens: 12000,
            maxOutputTokens: 3000,
          },
          modelCapabilityKnown: true,
          generationLimitSupported: true,
          clamped: true,
          runtimeContextWindowConfigurable: false,
        },
      },
    });

    expect(diagnostics.resourcePolicy).toEqual({
      configured: {
        inputCeilingTokens: 9000,
        contextWindowTokens: 12000,
        maxOutputTokens: 3000,
      },
      final: {
        inputBudgetTokens: 5000,
        contextWindowTokens: 8000,
        latencyClass: 'background',
      },
      estimatedInputTokens: expect.any(Number),
      source: 'custom',
      modelCapabilityKnown: true,
      clamped: true,
      runtimeContextWindowConfigurable: false,
    });
    expect(diagnostics.resourcePolicy?.estimatedInputTokens).toBeGreaterThan(0);
  });
});
