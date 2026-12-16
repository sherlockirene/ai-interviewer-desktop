import { describe, expect, it } from 'vitest';
import {
  createZeroAiCapabilityUsage,
  normalizeAiCapabilityUsage,
} from '../capabilityUsage';

describe('capability usage contract', () => {
  it('归一化 Provider 返回的 token 用量', () => {
    expect(
      normalizeAiCapabilityUsage({
        inputTokens: 3,
        outputTokens: 2,
        totalTokens: 5,
      })
    ).toEqual({
      unit: 'token',
      quantity: 5,
      inputQuantity: 3,
      outputQuantity: 2,
    });
  });

  it('归一化 Provider 返回的 STT 秒数', () => {
    expect(normalizeAiCapabilityUsage({ seconds: 4 })).toEqual({
      unit: 'second',
      quantity: 4,
    });
  });

  it('缺少 Provider 用量时不伪造实际值', () => {
    expect(normalizeAiCapabilityUsage(undefined)).toBeUndefined();
  });

  it('没有明确单位的裸 quantity 不猜测为 token', () => {
    expect(normalizeAiCapabilityUsage({ quantity: 4 })).toBeUndefined();
  });

  it('公共层可以明确输出零用量，而不是省略终态', () => {
    expect(createZeroAiCapabilityUsage('request')).toEqual({
      unit: 'request',
      quantity: 0,
    });
  });
});


describe('character usage', () => {
  it('preserves explicitly normalized character usage instead of treating zero token fields as authoritative', () => {
    expect(normalizeAiCapabilityUsage({ unit: 'char', quantity: 12, inputTokens: 0, outputTokens: 0 }))
      .toEqual({ unit: 'char', quantity: 12 });
  });
  it('rejects invalid character quantities without falling back to token fields', () => {
    for (const quantity of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(normalizeAiCapabilityUsage({ unit: 'char', quantity, inputTokens: 0 })).toBeUndefined();
    }
  });
});
