import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STREAM_TOKEN_ESTIMATE_INTERVAL_MS } from 'lib/ai/streamTokenEstimateScheduler';

const { calculator } = vi.hoisted(() => ({
  calculator: {
    observeTextChunk: vi.fn(),
    observeReasoningState: vi.fn(),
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

describe('aiStreamTelemetryProcessor token estimation throttle', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('不会为每个高频 text-delta 同步调用 token calculator', () => {
    const updates: string[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'request-1',
      estimatedInputTokens: 1,
      estimatedOutputTokens: 1,
      onUpdate: update => updates.push(update.lifecycle),
    });

    processor.onTextDelta({ text: 'A' });
    processor.onTextDelta({ text: 'B' });
    processor.onTextDelta({ text: 'C' });
    processor.onTextDelta({ text: 'D' });

    expect(calculator.observeTextChunk).not.toHaveBeenCalled();
    expect(updates).toEqual([]);

    vi.advanceTimersByTime(200);

    expect(calculator.observeTextChunk).toHaveBeenCalledTimes(1);
    expect(calculator.observeTextChunk).toHaveBeenCalledWith('ABCD');
    expect(updates).toEqual(['active']);
  });

  it('连续收到1000个增量时也只在估算窗口结束后调用一次 calculator', () => {
    const processor = createStreamTelemetryProcessor({
      requestKey: 'request-1000-deltas',
      estimatedInputTokens: 1,
      estimatedOutputTokens: 1,
      onUpdate: () => undefined,
    });

    // 关键数据：模拟高频流事件，验证调用次数按时间窗口而不是字符数增长。
    for (let index = 0; index < 1000; index += 1) {
      processor.onTextDelta({ text: 'x' });
    }

    expect(calculator.observeTextChunk).not.toHaveBeenCalled();

    vi.advanceTimersByTime(DEFAULT_STREAM_TOKEN_ESTIMATE_INTERVAL_MS);

    expect(calculator.observeTextChunk).toHaveBeenCalledTimes(1);
    expect(calculator.observeTextChunk).toHaveBeenCalledWith('x'.repeat(1000));
  });

  it('完成请求时刷新剩余批次并只执行一次最终精算', () => {
    const updates: string[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'request-1',
      estimatedInputTokens: 1,
      estimatedOutputTokens: 1,
      onUpdate: update => updates.push(update.lifecycle),
    });

    processor.onTextDelta({ text: 'partial' });
    processor.onComplete();
    vi.advanceTimersByTime(1000);

    expect(calculator.observeTextChunk).toHaveBeenCalledTimes(1);
    expect(calculator.finalizeOutputTokens).toHaveBeenCalledTimes(1);
    expect(updates).toEqual(['completed']);
  });

  it('discard 后不会发布迟到的 active telemetry', () => {
    const updates: string[] = [];
    const processor = createStreamTelemetryProcessor({
      requestKey: 'request-1',
      estimatedInputTokens: 1,
      estimatedOutputTokens: 1,
      onUpdate: update => updates.push(update.lifecycle),
    });

    processor.onTextDelta({ text: 'partial' });
    processor.onDiscard();
    vi.advanceTimersByTime(1000);

    expect(updates).toEqual(['discarded']);
  });
});
