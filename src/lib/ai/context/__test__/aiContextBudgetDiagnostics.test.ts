import { describe, expect, it } from 'vitest';
import { readAiContextBudgetDiagnostics } from '../aiContextBudgetDiagnostics';

describe('readAiContextBudgetDiagnostics', () => {
  it('只保留有效的白名单数值与诊断字段', () => {
    expect(
      readAiContextBudgetDiagnostics({
        budgetDiagnostics: {
          requiredTokens: 9000,
          budgetTokens: 8192,
          safetyTokens: 256,
          estimateScope: 'core_input',
          limitingFactor: 'input_budget',
          contextWindowTokens: 16384,
          credential: 'must-not-be-returned',
        },
      })
    ).toEqual({
      requiredTokens: 9000,
      budgetTokens: 8192,
      safetyTokens: 256,
      estimateScope: 'core_input',
      limitingFactor: 'input_budget',
      contextWindowTokens: 16384,
    });
  });

  it('诊断字段缺失或数值无效时返回 undefined', () => {
    expect(readAiContextBudgetDiagnostics(new Error('unrelated'))).toBeUndefined();
    expect(
      readAiContextBudgetDiagnostics({
        budgetDiagnostics: {
          requiredTokens: Number.NaN,
          budgetTokens: 8192,
          safetyTokens: 256,
          estimateScope: 'core_input',
          limitingFactor: 'input_budget',
        },
      })
    ).toBeUndefined();
  });
});
