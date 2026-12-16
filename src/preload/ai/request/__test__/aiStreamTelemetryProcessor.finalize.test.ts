// 流式 telemetry 完成阶段测试：仅在缺少 provider output usage 时最终精算。

import { beforeEach, describe, expect, it, vi } from 'vitest';

const { calculator } = vi.hoisted(() => ({
  calculator: {
    observeTextChunk: vi.fn(),
    observeTextState: vi.fn(),
    observeReasoningState: vi.fn(),
    observeRawResult: vi.fn(),
    finalizeOutputTokens: vi.fn(),
    onProviderUsage: vi.fn(),
    setProvider: vi.fn(),
    setModel: vi.fn(),
    snapshot: vi.fn(() => ({
      estimatedInputTokens: 1,
      estimatedOutputTokens: 1,
      source: 'estimated' as const,
    })),
  },
}));

vi.mock('lib/ai/tokenTelemetryCalculator', () => ({
  createTokenTelemetryCalculator: vi.fn(() => calculator),
}));

import { createStreamTelemetryProcessor } from '../aiStreamTelemetryProcessor';

const createProcessor = () =>
  createStreamTelemetryProcessor({
    requestKey: 'request-1',
    estimatedInputTokens: 1,
    estimatedOutputTokens: 1,
    onUpdate: vi.fn(),
  });

describe('aiStreamTelemetryProcessor final token calculation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('provider 未返回 output usage 时最终精算一次', () => {
    const processor = createProcessor();

    processor.onComplete();

    expect(calculator.finalizeOutputTokens).toHaveBeenCalledTimes(1);
    expect(calculator.onProviderUsage).toHaveBeenCalledWith(undefined);
  });

  it('provider 已返回 output usage 时跳过本地最终精算', () => {
    const processor = createProcessor();

    processor.onComplete({
      unit: 'token',
      quantity: 30,
      inputQuantity: 10,
      outputQuantity: 20,
    });

    expect(calculator.finalizeOutputTokens).not.toHaveBeenCalled();
    expect(calculator.onProviderUsage).toHaveBeenCalledTimes(1);
  });

  it('失败终态携带 Provider 用量时仍由公共 telemetry 接管原生值', () => {
    const processor = createProcessor();
    const usage = {
      unit: 'token' as const,
      inputQuantity: 18,
      outputQuantity: 5,
    };

    processor.onFailure('failed', usage);

    expect(calculator.onProviderUsage).toHaveBeenCalledWith(usage);
  });
});
