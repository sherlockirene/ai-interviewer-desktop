import { describe, expect, it } from 'vitest';

import {
  AI_CONTEXT_BUDGET_EXCEEDED,
  AiContextBudgetError,
} from '../aiContextBudgetError';
import {
  createAiContextBudgetTools,
  resolveAiRequestContextBudget,
} from '../aiContextBudget';

describe('aiContextBudget', () => {
  it.each([
    { policy: { maxOutputTokens: 8192, contextWindowTokens: 8193 }, limitingFactor: 'context_window' },
    { policy: { maxOutputTokens: 8192, contextWindowLimitTokens: 8193 }, limitingFactor: 'model_window' },
    { policy: { maxOutputTokens: 8192, contextWindowLimitTokens: 20000, inputBudgetTokens: 1 }, limitingFactor: 'input_budget' },
  ])('完整预检区分限制来源 $limitingFactor', ({ policy, limitingFactor }) => {
    let failure: unknown;
    try {
      resolveAiRequestContextBudget({ messages: [{ role: 'user', content: '必须发送的内容' }], structuredOutput: 'prompt_only', resourcePolicy: policy });
    } catch (error) { failure = error; }
    expect(failure).toMatchObject({
      code: 'ai_context_budget_exceeded',
      budgetDiagnostics: {
        estimateScope: 'complete_request_text',
        limitingFactor,
        requiredTokens: expect.any(Number),
        budgetTokens: limitingFactor === 'input_budget' ? 1 : 0,
        maxOutputTokens: 8192,
        safetyTokens: 256,
      },
    });
  });
  it('自动窗口随本次输入变化，显式窗口不被自动计算覆盖', () => {
    const run = (content: string, contextWindowTokens?: number) => resolveAiRequestContextBudget({
      messages: [{ role: 'user', content }], structuredOutput: 'prompt_only',
      resourcePolicy: { maxOutputTokens: 8192, contextWindowLimitTokens: 131072, ...(contextWindowTokens ? { contextWindowTokens } : {}) },
    });
    const short = run('短输入');
    const long = run('更长的输入'.repeat(100));
    expect(short.resourcePolicy.contextWindowTokens).toBe(short.estimatedInputTokens + 8192 + 256);
    expect(long.resourcePolicy.contextWindowTokens).toBeGreaterThan(short.resourcePolicy.contextWindowTokens ?? 0);
    expect(run('短输入', 131072).resourcePolicy.contextWindowTokens).toBe(131072);
  });
  it('最终资源诊断明确为文本估算而非图片或精确计数', () => {
    const result = resolveAiRequestContextBudget({
      messages: [{ role: 'user', content: '问题' }],
      structuredOutput: 'prompt_only',
      resourcePolicy: { maxOutputTokens: 100 },
    });
    expect(result.resourcePolicy).toMatchObject({
      inputEstimateScope: 'text_only',
      estimatedInputTokens: result.estimatedInputTokens,
    });
  });
  const tools = createAiContextBudgetTools({
    estimateTokens: content => content.length,
  });

  it('uses the shared estimator and keeps complete items within budget', () => {
    const items = [
      { id: 'low', priority: 3, content: '3333' },
      { id: 'high', priority: 1, content: '111' },
      { id: 'medium', priority: 2, content: '22' },
    ];

    expect(tools.estimateTokens('abcd')).toBe(4);
    expect(
      tools.selectWithinBudget(items, {
        budgetTokens: 5,
        compare: (left, right) => left.priority - right.priority,
        serialize: item => item.content,
      })
    ).toEqual([
      { id: 'high', priority: 1, content: '111' },
      { id: 'medium', priority: 2, content: '22' },
    ]);
  });

  it('does not truncate an item that is larger than the remaining budget', () => {
    const selected = tools.selectWithinBudget(['1234', '56', '7'], {
      budgetTokens: 5,
      compare: () => 0,
      serialize: item => item,
    });

    expect(selected).toEqual(['1234', '7']);
  });

  it('returns deterministic order when task priority compares equal', () => {
    const options = {
      budgetTokens: 4,
      compare: () => 0,
      serialize: (item: string) => item,
    };

    expect(tools.selectWithinBudget(['aa', 'b', 'c'], options)).toEqual([
      'aa',
      'b',
      'c',
    ]);
    expect(tools.selectWithinBudget(['aa', 'b', 'c'], options)).toEqual([
      'aa',
      'b',
      'c',
    ]);
  });

  it('throws a stable error when an indivisible core input exceeds budget', () => {
    expect(() => tools.assertWithinBudget('required', 3)).toThrowError(
      AiContextBudgetError
    );
    try {
      tools.assertWithinBudget('required', 3);
    } catch (error) {
      expect(error).toMatchObject({ code: AI_CONTEXT_BUDGET_EXCEEDED });
    }
  });
});
