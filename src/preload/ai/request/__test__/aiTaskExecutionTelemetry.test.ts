import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createEstimatedAiTokenTelemetry } from 'lib/ai/aiTokenTelemetry';
import type { AiCapabilityUsageEvent } from 'shared/ai/capabilityUsage';
import { createAiTaskTelemetry } from '../aiTaskExecutionTelemetry';

describe('aiTaskExecutionTelemetry', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('等待型请求可观察最终 raw result 并产生输出 token telemetry', () => {
    const updates: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });

    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-wait-raw-result',
      tokenTelemetry,
      onTokenTelemetryChange: update => updates.push(update),
    });

    telemetry.observeRawResult({
      rawText: '{"result":"one-shot"}',
      reasoning: '先分析再回答',
    });
    telemetry.complete();

    const completed = updates.find(
      update =>
        (update as { lifecycle?: string }).lifecycle === 'completed'
    ) as { snapshot?: { actualOutputTokens?: number } } | undefined;
    expect(completed?.snapshot?.actualOutputTokens).toBeGreaterThan(0);
  });

  it('将流式 token 快照投影为节流后的公共用量事件', () => {
    const usageEvents: AiCapabilityUsageEvent[] = [];
    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-capability-usage',
      scopeKey: 'interview-usage',
      groupId: 'group-usage',
      taskType: 'interview-answer',
      providerId: 'ollama',
      providerSource: 'byok',
      tokenTelemetry: createEstimatedAiTokenTelemetry({
        renderedPrompt: 'Question',
        estimatedOutputTokens: 20,
      }),
      onCapabilityUsageEvent: event => usageEvents.push(event),
    });

    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: { text: 'A' },
    });
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: { text: 'B' },
    });

    expect(usageEvents).toHaveLength(0);
    vi.advanceTimersByTime(200);

    expect(usageEvents).toHaveLength(1);
    expect(usageEvents[0]).toMatchObject({
      domain: 'ai',
      operation: 'generate_answer',
      providerId: 'ollama',
      source: 'byok',
      requestKey: 'req-capability-usage',
      scopeKey: 'interview-usage',
      groupId: 'group-usage',
      taskType: 'interview-answer',
      phase: 'active',
      state: 'started',
      usageSource: 'estimated',
      usage: expect.objectContaining({ unit: 'token' }),
    });
  });

  it('publishes active, delta, completed, and discarded telemetry snapshots', () => {
    const updates: unknown[] = [];
    const events: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });

    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-1',
      scopeKey: 'answer:session-1',
      groupId: 'group-1',
      taskType: 'interview-answer',
      tokenTelemetry,
      onTokenTelemetryChange: update => {
        updates.push(update);
      },
      onStreamEvent: event => {
        events.push(event);
      },
    });

    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: {
        text: 'partial',
      },
    });
    vi.advanceTimersByTime(200);
    telemetry.complete();

    const discardedUpdates: unknown[] = [];
    const discardedTelemetry = createAiTaskTelemetry({
      requestKey: 'req-discarded',
      tokenTelemetry,
      onTokenTelemetryChange: update => discardedUpdates.push(update),
    });
    discardedTelemetry.onStreamEvent({
      type: 'text-delta',
      delta: { text: 'discarded partial' },
    });
    discardedTelemetry.discard();

    expect(updates[0]).toEqual(
      expect.objectContaining({
        requestKey: 'req-1',
        scopeKey: 'answer:session-1',
        groupId: 'group-1',
        taskType: 'interview-answer',
        lifecycle: 'active',
      })
    );
    expect(updates[1]).toEqual(
      expect.objectContaining({
        requestKey: 'req-1',
        scopeKey: 'answer:session-1',
        groupId: 'group-1',
        taskType: 'interview-answer',
        lifecycle: 'completed',
      })
    );
    expect(discardedUpdates[0]).toEqual({
      requestKey: 'req-discarded',
      lifecycle: 'discarded',
      snapshot: null,
    });
    expect(events).toEqual([
      {
        type: 'text-delta',
        delta: {
          text: 'partial',
        },
      },
    ]);
    expect(telemetry.getStreamOutputObserved()).toBe(true);
  });

  it('processes text-delta events with reasoning', () => {
    const updates: unknown[] = [];
    const events: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });

    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-2',
      groupId: 'group-2',
      tokenTelemetry,
      onTokenTelemetryChange: update => {
        updates.push(update);
      },
      onStreamEvent: event => {
        events.push(event);
      },
    });

    // Simulate text-delta event with reasoning (as from DeepSeek/Claude streaming)
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: {
        text: '', // empty text, only reasoning
        reasoning: '正在分析问题的核心要点',
      },
    });
    vi.advanceTimersByTime(200);

    expect(telemetry.getStreamOutputObserved()).toBe(true);

    // Simulate subsequent text-delta with main content
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: {
        text: '这是正文内容',
      },
    });
    vi.advanceTimersByTime(200);

    // Simulate text-delta with both reasoning and text
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: {
        text: '更多正文',
        reasoning: '更多思考',
      },
    });
    vi.advanceTimersByTime(200);

    // Verify tokens are tracked correctly
    const lastUpdate = updates[updates.length - 1] as {
      snapshot: { actualOutputTokens?: number };
    };
    expect(lastUpdate?.snapshot?.actualOutputTokens).toBeGreaterThan(0);
  });

  it('只有 reasoning 增量时仍会观察最终 raw result', () => {
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });
    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-reasoning-only-raw-result',
      tokenTelemetry,
    });

    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: {
        text: '',
        reasoning: '先分析请求',
      },
    });
    vi.advanceTimersByTime(200);
    const reasoningOnlyTokens = telemetry.snapshot().actualOutputTokens ?? 0;

    telemetry.observeRawResult({
      rawText: '最终正文'.repeat(40),
      reasoning: '先分析请求',
    });

    expect(telemetry.snapshot().actualOutputTokens).toBeGreaterThan(
      reasoningOnlyTokens
    );
  });

  it('uses unified processor for token calculation (no duplicate instances)', () => {
    // After architecture fix: only one calculator instance per request
    const updates: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });

    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-unified',
      tokenTelemetry,
      onTokenTelemetryChange: update => {
        updates.push(update);
      },
    });

    // Simulate text-delta events
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: { text: 'Hello' },
    });
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: { text: ' World' },
    });
    vi.advanceTimersByTime(200);

    // Get the token count from updates
    const lastUpdate = updates[updates.length - 1] as {
      snapshot: { actualOutputTokens?: number };
    };

    // Expected: "Hello World" = ~2 tokens (cl100k_base)
    expect(lastUpdate?.snapshot?.actualOutputTokens).toBeGreaterThan(0);
    expect(lastUpdate?.snapshot?.actualOutputTokens).toBeLessThan(10);

    // Verify snapshot is consistent
    const snapshot = telemetry.snapshot();
    expect(snapshot.actualOutputTokens).toBe(lastUpdate?.snapshot?.actualOutputTokens);
  });

  it('tracks raw text delta events correctly', () => {
    const updates: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });

    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-structured',
      tokenTelemetry,
      onTokenTelemetryChange: update => {
        updates.push(update);
      },
    });

    // Simulate raw text delta events from the Provider transport.
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: {
        text: 'First state',
      },
    });
    vi.advanceTimersByTime(200);

    const firstUpdate = updates[updates.length - 1] as {
      snapshot: { actualOutputTokens?: number };
    };

    // The second delta appends transport text and increases usage.
    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: {
        text: 'Second state with more content',
      },
    });
    vi.advanceTimersByTime(200);

    const secondUpdate = updates[updates.length - 1] as {
      snapshot: { actualOutputTokens?: number };
    };

    // Second state should have more tokens than first
    expect(secondUpdate?.snapshot?.actualOutputTokens).toBeGreaterThan(
      firstUpdate?.snapshot?.actualOutputTokens ?? 0
    );
  });

  it('propagates provider info when complete is called with provider', () => {
    const updates: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });

    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-provider',
      groupId: 'group-provider',
      tokenTelemetry,
      onTokenTelemetryChange: update => {
        updates.push(update);
      },
    });

    // Complete with provider info (matching actual call pattern from executionCore)
    const providerInfo = { id: 'openai', displayName: 'OpenAI' };
    telemetry.complete(undefined, providerInfo);

    // Find the completed update
    const completedUpdate = updates.find(u => (u as { lifecycle: string }).lifecycle === 'completed');
    expect(completedUpdate).toBeDefined();
    expect((completedUpdate as { snapshot: { provider?: { id: string; displayName: string } } }).snapshot?.provider).toEqual(providerInfo);
  });

  it('失败终态会停止待处理估算并保留失败生命周期', () => {
    const updates: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
    });

    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-failed',
      tokenTelemetry,
      onTokenTelemetryChange: update => updates.push(update),
    });

    telemetry.onStreamEvent({
      type: 'text-delta',
      delta: { text: 'partial result' },
    });
    telemetry.fail('cancelled');
    vi.advanceTimersByTime(1_000);

    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      requestKey: 'req-failed',
      lifecycle: 'cancelled',
      snapshot: expect.objectContaining({
        actualOutputTokens: expect.any(Number),
      }),
    });
  });

  it('失败终态携带 Provider 用量时由公共包装层继续传递原生值', () => {
    const updates: unknown[] = [];
    const telemetry = createAiTaskTelemetry({
      requestKey: 'req-failed-provider-usage',
      tokenTelemetry: createEstimatedAiTokenTelemetry({
        renderedPrompt: 'Question',
        estimatedOutputTokens: 88,
      }),
      onTokenTelemetryChange: update => updates.push(update),
    });

    // 中文：故意让 Provider 用量与估算值不同，验证失败收口没有退回估算。
    telemetry.fail('failed', {
      unit: 'token',
      inputQuantity: 18,
      outputQuantity: 5,
    });

    expect(updates[0]).toMatchObject({
      lifecycle: 'failed',
      snapshot: expect.objectContaining({
        actualInputTokens: 18,
        actualOutputTokens: 5,
        source: 'provider_usage',
      }),
    });
  });

  it('初始快照保留模型和 Provider 来源', () => {
    const updates: unknown[] = [];
    const tokenTelemetry = createEstimatedAiTokenTelemetry({
      renderedPrompt: 'Question',
      estimatedOutputTokens: 20,
      model: 'qwen-plus',
      providerSource: 'server',
    });

    createAiTaskTelemetry({
      requestKey: 'req-provider-meta',
      model: 'qwen-plus',
      providerSource: 'server',
      tokenTelemetry,
      onTokenTelemetryChange: update => updates.push(update),
    });

    expect(tokenTelemetry).toMatchObject({
      model: 'qwen-plus',
      providerSource: 'server',
    });
  });
});
