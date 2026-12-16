// Tests for aggregated AI request token telemetry snapshots.
import { describe, expect, it } from 'vitest';

import type { AiCapabilityUsageEvent } from 'shared/ai/capabilityUsage';
import { createAiTokenTelemetryStore } from '../aiTokenTelemetryStore';

describe('aiTokenTelemetryStore', () => {
  it('把公共 token 用量事件投影为兼容的 Token Telemetry', () => {
    const store = createAiTokenTelemetryStore();
    const event: AiCapabilityUsageEvent = {
      domain: 'ai',
      operation: 'generate_answer',
      providerId: 'ollama',
      model: 'llama',
      source: 'byok',
      requestKey: 'request-capability-event',
      phase: 'active',
      state: 'started',
      usage: {
        unit: 'token',
        quantity: 5,
        inputQuantity: 2,
        outputQuantity: 3,
      },
      usageSource: 'estimated',
    };

    store.publishCapabilityUsageEvent(event);

    expect(store.getSnapshot({ requestKey: event.requestKey })).toEqual({
      estimatedInputTokens: 2,
      estimatedOutputTokens: 3,
      source: 'estimated',
      model: 'llama',
      providerSource: 'byok',
    });
  });

  it('保留公共用量事件的分组和任务过滤元数据', () => {
    const store = createAiTokenTelemetryStore();
    const event: AiCapabilityUsageEvent = {
      domain: 'ai',
      operation: 'generate_answer',
      providerId: 'ollama',
      source: 'byok',
      requestKey: 'request-group-event',
      groupId: 'group-event',
      taskType: 'interview-answer',
      phase: 'active',
      state: 'started',
      usage: {
        unit: 'token',
        quantity: 3,
        inputQuantity: 1,
        outputQuantity: 2,
      },
      usageSource: 'estimated',
    };

    store.publishCapabilityUsageEvent(event);

    expect(store.getSnapshot({ groupId: 'group-event' })).toMatchObject({
      estimatedInputTokens: 1,
      estimatedOutputTokens: 2,
    });
    expect(
      store.getSnapshot({ taskType: 'interview-answer' })
    ).toMatchObject({
      estimatedInputTokens: 1,
      estimatedOutputTokens: 2,
    });
  });

  it('aggregates active request telemetry across request keys', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'request-a',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'request-b',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 7,
        estimatedOutputTokens: 9,
        source: 'estimated',
      },
    });

    expect(store.getSnapshot()).toEqual({
      estimatedInputTokens: 17,
      estimatedOutputTokens: 29,
      source: 'estimated',
    });
  });

  it('falls back to the last completed snapshot when no request is active', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'request-a',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'request-a',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        actualInputTokens: 8,
        actualOutputTokens: 12,
        source: 'provider_usage',
      },
    });

    expect(store.getSnapshot()).toEqual({
      estimatedInputTokens: 10,
      estimatedOutputTokens: 20,
      actualInputTokens: 8,
      actualOutputTokens: 12,
      source: 'provider_usage',
    });
  });

  it('aggregates active request telemetry by group id', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'request-a',
      groupId: 'group-1',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'request-b',
      groupId: 'group-1',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 7,
        estimatedOutputTokens: 9,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'request-c',
      groupId: 'group-2',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 5,
        estimatedOutputTokens: 6,
        source: 'estimated',
      },
    });

    expect(store.getSnapshot({ groupId: 'group-1' })).toEqual({
      estimatedInputTokens: 17,
      estimatedOutputTokens: 29,
      source: 'estimated',
    });
  });

  it('按 requestKey 精确读取请求，不返回其他请求的快照', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'request-a',
      scopeKey: 'session-a',
      groupId: 'group-a',
      taskType: 'interview-context-resume',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        actualOutputTokens: 3,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'request-b',
      scopeKey: 'session-b',
      groupId: 'group-b',
      taskType: 'interview-context-job',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 30,
        estimatedOutputTokens: 40,
        actualOutputTokens: 7,
        source: 'estimated',
      },
    });

    expect(store.getSnapshot({ requestKey: 'request-a' })).toMatchObject({
      estimatedInputTokens: 10,
      actualOutputTokens: 3,
    });
    expect(store.getSnapshot({ requestKey: 'request-a' })).not.toMatchObject({
      estimatedInputTokens: 30,
    });
  });

  it('按 scopeKey 保持会话隔离，并保留各会话最后完成结果', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'request-a',
      scopeKey: 'session-a',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'request-b',
      scopeKey: 'session-b',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 30,
        estimatedOutputTokens: 40,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'request-a',
      scopeKey: 'session-a',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        actualOutputTokens: 11,
        source: 'provider_usage',
      },
    });
    store.publish({
      requestKey: 'request-b',
      scopeKey: 'session-b',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 30,
        estimatedOutputTokens: 40,
        actualOutputTokens: 31,
        source: 'provider_usage',
      },
    });

    expect(store.getSnapshot({ scopeKey: 'session-a' })).toMatchObject({
      estimatedInputTokens: 10,
      actualOutputTokens: 11,
    });
    expect(store.getSnapshot({ scopeKey: 'session-a' })).not.toMatchObject({
      estimatedInputTokens: 30,
    });
    expect(store.getSnapshot({ scopeKey: 'session-b' })).toMatchObject({
      estimatedInputTokens: 30,
      actualOutputTokens: 31,
    });
  });

  it('支持按 taskType 查询同类任务，但不会把不同 taskType 混入结果', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'resume-request',
      taskType: 'interview-context-resume',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        actualOutputTokens: 11,
        source: 'provider_usage',
      },
    });
    store.publish({
      requestKey: 'job-request',
      taskType: 'interview-context-job',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 30,
        estimatedOutputTokens: 40,
        actualOutputTokens: 31,
        source: 'provider_usage',
      },
    });

    expect(
      store.getSnapshot({ taskType: 'interview-context-resume' })
    ).toMatchObject({
      estimatedInputTokens: 10,
      actualOutputTokens: 11,
    });
  });

  it('精确请求查询保留模型、Provider 来源和 Provider 展示信息', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'request-meta',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        model: 'qwen-plus',
        providerSource: 'server',
        provider: { id: 'aliyun', displayName: '阿里云 DashScope' },
        source: 'provider_usage',
      },
    });

    expect(store.getSnapshot({ requestKey: 'request-meta' })).toMatchObject({
      model: 'qwen-plus',
      providerSource: 'server',
      provider: { id: 'aliyun', displayName: '阿里云 DashScope' },
    });

    store.publish({
      requestKey: 'request-meta',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        model: 'qwen-plus',
        providerSource: 'server',
        provider: { id: 'aliyun', displayName: '阿里云 DashScope' },
        source: 'provider_usage',
      },
    });
  });

  it('聚合同一分组的多模态请求时累加各请求明细，不取第一条覆盖总量', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'multimodal-request-a',
      groupId: 'multimodal-group',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 2,
        actualTextInputTokens: 3,
        actualImageInputTokens: 7,
        actualOutputTokens: 2,
        rawUsagePayload: { request: 'a' },
        source: 'provider_usage',
      },
    });
    store.publish({
      requestKey: 'multimodal-request-b',
      groupId: 'multimodal-group',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 20,
        estimatedOutputTokens: 4,
        actualTextInputTokens: 5,
        actualImageInputTokens: 11,
        actualOutputTokens: 4,
        rawUsagePayload: { request: 'b' },
        source: 'provider_usage',
      },
    });

    expect(store.getSnapshot({ groupId: 'multimodal-group' })).toEqual({
      estimatedInputTokens: 30,
      estimatedOutputTokens: 6,
      actualOutputTokens: 6,
      actualTextInputTokens: 8,
      actualImageInputTokens: 18,
      source: 'provider_usage',
    });
  });

  it('失败或取消终态封存当前请求快照，不回退到旧请求结果', () => {
    const store = createAiTokenTelemetryStore();

    store.publish({
      requestKey: 'old-request',
      lifecycle: 'completed',
      snapshot: {
        estimatedInputTokens: 1,
        estimatedOutputTokens: 2,
        actualOutputTokens: 2,
        source: 'provider_usage',
      },
    });
    store.publish({
      requestKey: 'cancelled-request',
      lifecycle: 'active',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        actualOutputTokens: 7,
        source: 'estimated',
      },
    });
    store.publish({
      requestKey: 'cancelled-request',
      lifecycle: 'cancelled',
      snapshot: {
        estimatedInputTokens: 10,
        estimatedOutputTokens: 20,
        actualOutputTokens: 7,
        source: 'estimated',
      },
    });

    expect(store.getSnapshot({ requestKey: 'cancelled-request' })).toMatchObject({
      estimatedInputTokens: 10,
      actualOutputTokens: 7,
    });
    expect(store.getSnapshot({ requestKey: 'cancelled-request' })).not.toMatchObject({
      actualOutputTokens: 2,
    });
  });
});
