// 验证任务资源预算设置在所有语言中均具备完整、可翻译的文案。
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { SUPPORTED_AI_TASK_TYPES } from 'lib/ai/taskTypes';

const LOCALES = ['en', 'zh-CN'] as const;
const BUDGET_KEYS = [
  'automaticBudget',
  'customBudget',
  'maxGeneration',
  'contextWindow',
  'defaultBudget',
  'effectiveBudget',
  'budgetRange',
  'budgetMinimum',
  'invalidBudget',
  'windowConflict',
  'globalBudgetRange',
  'budgetUnavailable',
  'unsupportedBudget',
  'budgetHelp',
  'modelCapabilityUnknown',
  'runtimeContextApplied',
  'clientBudgetOnly',
] as const;

describe('settings task resource budget i18n', () => {
  it.each(LOCALES)('%s 包含全部预算文案和任务名称', locale => {
    const settings = JSON.parse(
      readFileSync(
        resolve(process.cwd(), `src/locales/${locale}/settings.json`),
        'utf8'
      )
    ) as {
      page: {
        providerSettings: {
          available: {
            taskModelOverrides: Record<string, unknown> & {
              rows: Record<string, string>;
            };
          };
        };
      };
    };
    const taskText =
      settings.page.providerSettings.available.taskModelOverrides;

    for (const key of BUDGET_KEYS) {
      expect(taskText[key]).toEqual(expect.any(String));
      expect(taskText[key]).not.toBe('');
    }
    for (const taskType of SUPPORTED_AI_TASK_TYPES) {
      expect(taskText.rows[taskType]).toEqual(expect.any(String));
      expect(taskText.rows[taskType]).not.toBe('');
    }
  });

  it.each([
    ['en', 'Effective limit', 'Automatic · up to {{value}} Tokens'],
    ['zh-CN', '有效上限', '自动 · 可用上限 {{value}} Token'],
  ] as const)('%s 使用简洁的正常态预算文案', (locale, effectiveBudget, automaticWindowLimit) => {
    const settings = JSON.parse(
      readFileSync(
        resolve(process.cwd(), `src/locales/${locale}/settings.json`),
        'utf8'
      )
    ) as {
      page: {
        providerSettings: {
          available: {
            taskModelOverrides: {
              effectiveBudget: string;
              automaticWindowLimit: string;
            };
          };
        };
      };
    };
    const taskText = settings.page.providerSettings.available.taskModelOverrides;

    expect(taskText.effectiveBudget).toBe(effectiveBudget);
    expect(taskText.automaticWindowLimit).toBe(automaticWindowLimit);
  });
});
