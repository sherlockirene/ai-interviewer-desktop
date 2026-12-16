// 中文：预算编辑与执行使用同一模型范围，未知能力不伪造上限。
import { describe, expect, it } from 'vitest';
import {
  isAiTokenBudgetValid,
  normalizeAiTokenLimit,
} from '../aiTaskParameterConfig';
import { resolveAiTaskBudgetRanges } from '../policy/aiTaskExecutionPolicyResolver';

describe('AI Token 预算范围', () => {
  it('非法模型声明不能被截断为已知范围', () => {
    expect(resolveAiTaskBudgetRanges({ modelCapability: { maxOutputTokens: 1.5, contextWindowTokens: 16000.5 },
      maxOutputTokens: 8192,
    })).toEqual({ generation: { min: 1 }, contextWindow: { min: 8449 } });
  });
  it('巨大旧窗口不能制造未知模型的最大输出', () => {
    expect(resolveAiTaskBudgetRanges({ modelCapability: { contextWindowTokens: 131072 },
      maxOutputTokens: 8192, contextWindowTokens: 11111111111,
    }).generation).toEqual({ min: 1 });
  });
  it('已知输出编辑同时受模型窗口和用户窗口限制', () => {
    expect(resolveAiTaskBudgetRanges({ modelCapability: { maxOutputTokens: 393216, contextWindowTokens: 16000 },
      maxOutputTokens: 8192, contextWindowTokens: 11111111111,
    }).generation.max).toBe(15743);
  });
  it('按精确能力声明输出范围和可容纳输出的窗口范围', () => {
    expect(
      resolveAiTaskBudgetRanges({
        modelCapability: { maxOutputTokens: 2048, contextWindowTokens: 16000 },
        maxOutputTokens: 1024,
      })
    ).toEqual({
      generation: { min: 1, max: 2048 },
      contextWindow: { min: 1281, max: 16000 },
    });
  });
  it('未知上限保持未知，全局不受当前模型上限限制', () => {
    expect(
      resolveAiTaskBudgetRanges({ maxOutputTokens: 8192 }).generation
    ).toEqual({ min: 1 });
    expect(isAiTokenBudgetValid(100000, { min: 1 })).toBe(true);
  });
  it.each([0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1, 2049])(
    '拒绝非法输出值 %s',
    value => {
      expect(isAiTokenBudgetValid(value, { min: 1, max: 2048 })).toBe(false);
    }
  );
  it('保留旧小数配置的归一化，但拒绝不安全整数', () => {
    expect(normalizeAiTokenLimit(12.5)).toBe(12);
    expect(normalizeAiTokenLimit(Number.MAX_SAFE_INTEGER + 1)).toBeUndefined();
  });
});
