import { beforeEach, describe, expect, it, vi } from 'vitest';

const counterMocks = vi.hoisted(() => {
  const createCounter = () => ({
    appendChunk: vi.fn(() => ({ text: '', tokens: 1 })),
    observeState: vi.fn(() => ({ text: '', tokens: 1 })),
    replaceFinal: vi.fn(() => ({ text: '', tokens: 1 })),
    finalize: vi.fn(() => ({ text: '', tokens: 1 })),
    snapshot: vi.fn(() => ({ text: '', tokens: 1 })),
    reset: vi.fn(),
  });

  return {
    content: createCounter(),
    reasoning: createCounter(),
    createIncrementalTextTokenCounter: vi.fn(),
  };
});

vi.mock('../incrementalTextTokenCounter', () => ({
  createIncrementalTextTokenCounter:
    counterMocks.createIncrementalTextTokenCounter,
}));

import { createTokenTelemetryCalculator } from '../tokenTelemetryCalculator';

describe('tokenTelemetryCalculator infrastructure', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    counterMocks.createIncrementalTextTokenCounter
      .mockReturnValueOnce(counterMocks.content)
      .mockReturnValueOnce(counterMocks.reasoning);
  });

  it('内容与推理流统一委托给通用增量 token counter', () => {
    const estimateTokens = vi.fn((text: string) => text.length);
    const calculator = createTokenTelemetryCalculator(
      {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
      },
      { estimateTokens }
    );

    calculator.observeTextChunk('文本块');
    calculator.observeTextState('完整文本');
    calculator.observeReasoningState('推理文本');
    calculator.observeRawResult({
      rawText: '最终文本',
      reasoning: '完整推理',
    });

    expect(counterMocks.createIncrementalTextTokenCounter).toHaveBeenCalledTimes(
      2
    );
    expect(counterMocks.createIncrementalTextTokenCounter).toHaveBeenCalledWith(
      { estimateTokens }
    );
    expect(counterMocks.content.appendChunk).toHaveBeenCalledWith('文本块');
    expect(counterMocks.content.observeState).toHaveBeenCalledWith('完整文本');
    expect(counterMocks.reasoning.observeState).toHaveBeenCalledWith(
      '推理文本'
    );
    expect(counterMocks.content.replaceFinal).toHaveBeenCalledWith(
      '完整推理\n最终文本'
    );
    expect(counterMocks.reasoning.reset).toHaveBeenCalledOnce();
  });

  it('公共 token calculator 不暴露任务专用结构化输出接口', () => {
    const calculator = createTokenTelemetryCalculator({
      estimatedInputTokens: 10,
      estimatedOutputTokens: 20,
    });

    expect(calculator).not.toHaveProperty('observeStructuredOutput');
  });
});
