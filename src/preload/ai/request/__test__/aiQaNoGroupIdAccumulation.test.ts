// 验证多个没有 groupId 的请求仍可通过 requestKey 精确隔离 token telemetry。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAiTokenTelemetryStore } from 'preload/ai/request/aiTokenTelemetryStore';
import { createStreamTelemetryProcessor } from 'preload/ai/request/aiStreamTelemetryProcessor';

describe('按请求键隔离 token telemetry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('多个没有 groupId 的并发请求不会被 requestKey 订阅混合', () => {
    // 模拟多个没有业务分组的并发问答请求。

    const store = createAiTokenTelemetryStore();
    const listener = vi.fn();

    store.subscribe(listener, { requestKey: 'qa-request-1' });

    const processor1 = createStreamTelemetryProcessor({
      requestKey: 'qa-request-1',
      estimatedInputTokens: 1000,
      estimatedOutputTokens: 500,
      onUpdate: (update) => store.publish(update),
    });

    const processor2 = createStreamTelemetryProcessor({
      requestKey: 'qa-request-2',
      estimatedInputTokens: 800,
      estimatedOutputTokens: 400,
      onUpdate: (update) => store.publish(update),
    });

    const processor3 = createStreamTelemetryProcessor({
      requestKey: 'qa-request-3',
      estimatedInputTokens: 1200,
      estimatedOutputTokens: 600,
      onUpdate: (update) => store.publish(update),
    });

    processor1.onTextDelta({ text: 'Answer one content' });
    processor2.onTextDelta({ text: 'Answer two content here' });
    processor3.onTextDelta({ text: 'Answer three content is here' });
    vi.advanceTimersByTime(200);

    const lastSnapshot = listener.mock.calls[listener.mock.calls.length - 1][0];

    expect(lastSnapshot?.estimatedInputTokens).toBe(1000);
  });

  it('每个请求有自己的 groupId 时仍保持分组隔离', () => {
    const store = createAiTokenTelemetryStore();
    const listener1 = vi.fn();
    const listener2 = vi.fn();
    const listener3 = vi.fn();

    store.subscribe(listener1, { groupId: 'qa-session-1' });
    store.subscribe(listener2, { groupId: 'qa-session-2' });
    store.subscribe(listener3, { groupId: 'qa-session-3' });

    const processor1 = createStreamTelemetryProcessor({
      requestKey: 'qa-req-1',
      groupId: 'qa-session-1',
      estimatedInputTokens: 1000,
      estimatedOutputTokens: 500,
      onUpdate: (update) => store.publish(update),
    });

    const processor2 = createStreamTelemetryProcessor({
      requestKey: 'qa-req-2',
      groupId: 'qa-session-2',
      estimatedInputTokens: 800,
      estimatedOutputTokens: 400,
      onUpdate: (update) => store.publish(update),
    });

    const processor3 = createStreamTelemetryProcessor({
      requestKey: 'qa-req-3',
      groupId: 'qa-session-3',
      estimatedInputTokens: 1200,
      estimatedOutputTokens: 600,
      onUpdate: (update) => store.publish(update),
    });

    processor1.onTextDelta({ text: 'Answer one' });
    processor2.onTextDelta({ text: 'Answer two' });
    processor3.onTextDelta({ text: 'Answer three' });
    vi.advanceTimersByTime(200);

    const snapshot1 = listener1.mock.calls[listener1.mock.calls.length - 1][0];
    const snapshot2 = listener2.mock.calls[listener2.mock.calls.length - 1][0];
    const snapshot3 = listener3.mock.calls[listener3.mock.calls.length - 1][0];

    expect(snapshot1?.estimatedInputTokens).toBe(1000);
    expect(snapshot2?.estimatedInputTokens).toBe(800);
    expect(snapshot3?.estimatedInputTokens).toBe(1200);
  });

  it('大量并发请求时按 requestKey 只返回订阅请求的 token', () => {

    const store = createAiTokenTelemetryStore();
    const listener = vi.fn();

    store.subscribe(listener, { requestKey: 'qa-bulk-0' });

    const processors = [];
    for (let i = 0; i < 50; i++) {
      const processor = createStreamTelemetryProcessor({
        requestKey: `qa-bulk-${i}`,
        estimatedInputTokens: 1000,
        estimatedOutputTokens: 500,
        onUpdate: (update) => store.publish(update),
      });
      processors.push(processor);
    }

    for (const processor of processors) {
      processor.onTextDelta({ text: 'Response content here ' });
    }
    vi.advanceTimersByTime(200);

    const lastSnapshot = listener.mock.calls[listener.mock.calls.length - 1][0];

    expect(lastSnapshot?.estimatedInputTokens).toBe(1000);
  });
});
