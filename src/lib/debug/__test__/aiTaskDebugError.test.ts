// AI 任务调试错误序列化测试。

import { describe, expect, it } from 'vitest';

import { toAiTaskDebugError } from '../aiTaskDebugError';

describe('toAiTaskDebugError', () => {
  it('预算失败仅序列化白名单数值及稳定范围，不复制凭据或正文', () => {
    const error = {
      code: 'ai_context_budget_exceeded',
      budgetDiagnostics: {
        requiredTokens: 9000, budgetTokens: 8192, maxOutputTokens: 8192,
        safetyTokens: 256, limitingFactor: 'input_budget', estimateScope: 'core_input',
        apiKey: 'secret', rawText: '敏感正文',
      },
    };
    const result = toAiTaskDebugError(error);
    expect(result).toMatchObject({ budgetDiagnostics: { requiredTokens: 9000, budgetTokens: 8192, limitingFactor: 'input_budget', estimateScope: 'core_input' } });
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(JSON.stringify(result)).not.toContain('敏感正文');
  });
  it('保留统一任务阶段和原链路稳定字段', () => {
    const error = Object.assign(new Error('schema failed'), {
      code: 'invalid_ai_result',
      reason: 'invalid_extraction_payload',
      phase: 'renderer',
      aiTaskPhase: 'task_schema',
    });

    expect(toAiTaskDebugError(error)).toEqual({
      name: 'Error',
      message: 'schema failed',
      code: 'invalid_ai_result',
      reason: 'invalid_extraction_payload',
      phase: 'renderer',
      aiTaskPhase: 'task_schema',
    });
  });

  it('保留公共超时的生命周期诊断字段', () => {
    const error = Object.assign(new Error('AI request timed out'), {
      code: 'timeout',
      reason: 'timeout',
      __aiTimeout: true,
      cancelReason: 'timeout',
      timeoutPhase: 'total',
      timeoutMs: 60000,
      elapsedMs: 60000,
    });

    expect(toAiTaskDebugError(error)).toMatchObject({
      code: 'timeout',
      reason: 'timeout',
      cancelReason: 'timeout',
      timeoutPhase: 'total',
      timeoutMs: 60000,
      elapsedMs: 60000,
    });
  });
});
