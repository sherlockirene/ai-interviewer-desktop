import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  MeteredControlPlane,
  MeteredOperationDescriptor,
} from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { AiCapabilityUsageEvent } from 'shared/ai/capabilityUsage';
import {
  type AiCapabilityLifecycleEvent,
  type AiCapabilityProviderContext,
  executeAiCapabilityOperation,
} from '../aiCapabilityExecution';

const descriptor: MeteredOperationDescriptor = {
  /** 中文：本测试模拟 Embedding 能力域。 */
  domain: 'embedding',
  /** 中文：本次能力操作名称。 */
  operation: 'generate_embedding',
  /** 中文：Provider 的计费类型。 */
  providerType: 'EMBEDDING',
  /** 中文：本次请求选择的 Provider。 */
  providerId: 'aliyun',
  /** 中文：本次请求使用的模型。 */
  model: 'text-embedding-v4',
  /** 中文：Server 控制面下的外部调用模式。 */
  mode: 'direct',
  /** 中文：本请求是否需要平台计费控制面。 */
  isServerManaged: true,
  reserve: {
    /** 中文：本次请求的输入 token 估算。 */
    estimatedInputTokens: 3,
    /** 中文：Embedding 没有输出 token 预估。 */
    estimatedOutputTokens: 0,
    /** 中文：预留记录有效期。 */
    expiresInSeconds: 300,
    /** 中文：预留幂等键前缀。 */
    idempotencyKeyPrefix: 'embedding-reserve',
  },
  authorize: {
    /** 中文：请求摘要由能力适配层在授权前生成。 */
    requestDigest: 'pending',
  },
};

const createControlPlane = (): MeteredControlPlane => ({
  reserve: vi.fn(async () => ({
    usageIntentId: 'intent-1',
    traceId: 'trace-1',
  })),
  authorize: vi.fn(async () => ({
    egressTicket: 'ticket-1',
    nonce: 'nonce-1',
    expiresAt: new Date(Date.now() + 30_000).toISOString(),
    providerAuth: {
      delivery: 'headers' as const,
      headers: { Authorization: 'Bearer provider-key' },
    },
  })),
  report: vi.fn(async () => ({ ok: true })),
  settle: vi.fn(async () => ({ ok: true })),
  cancel: vi.fn(async () => ({ ok: true })),
});

const byokExecutionContext = {
  /** 中文：本次测试请求所属的能力域。 */
  domain: 'embedding' as const,
  /** 中文：本次测试能力域内的操作名称。 */
  operation: 'generate_embedding',
  /** 中文：本次测试选择的 Provider。 */
  providerId: 'ollama',
  /** 中文：本次测试选择的模型。 */
  model: 'embeddinggemma',
  /** 中文：本次测试使用用户直连模式。 */
  source: 'byok' as const,
  /** 中文：本次测试请求的稳定关联键。 */
  requestKey: 'embedding-test-request',
};

describe('executeAiCapabilityOperation', () => {
  it.each(['byok', 'server'] as const)('%s 服务商输入超限不自动重复调用或重复预留', async source => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => { throw Object.assign(new Error('Range of input length should be [1, 32768]'), { status: 400 }); });
    const { mapAliyunError } = await import('lib/ai/providers/providerErrorMapper');
    await expect(executeAiCapabilityOperation({
      executionContext: { ...byokExecutionContext, source, providerId: 'aliyun' },
      descriptor: { ...descriptor, isServerManaged: source === 'server' },
      controlPlane, executeProvider,
      mapProviderError: ({ error }) => mapAliyunError(error),
    })).rejects.toBeDefined();
    expect(executeProvider).toHaveBeenCalledTimes(1);
    expect(controlPlane.reserve).toHaveBeenCalledTimes(source === 'server' ? 1 : 0);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('BYOK 只调用一次 Provider，不触发控制面', async () => {
    const executeProvider = vi.fn(async () => ({
      value: { embedding: [0.1, 0.2] },
      providerRequestId: 'provider-request-1',
    }));

    const result = await executeAiCapabilityOperation({
      executionContext: byokExecutionContext,
      descriptor: { ...descriptor, isServerManaged: false },
      executeProvider,
    });

    expect(result.value.embedding).toEqual([0.1, 0.2]);
    expect(executeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        providerId: 'ollama',
        source: 'byok',
        requestKey: 'embedding-test-request',
      })
    );
  });

  it('把能力域无关的请求身份和来源传给 Provider，并返回统一传输元数据', async () => {
    const executeProvider = vi.fn(async () => ({
      value: { embedding: [0.11, 0.22] },
    }));

    const result = await executeAiCapabilityOperation({
      executionContext: {
        /** 中文：本次请求所属的能力域。 */
        domain: 'embedding',
        /** 中文：本次能力域内的操作名称。 */
        operation: 'generate_embedding',
        /** 中文：本次实际选择的 Provider。 */
        providerId: 'aliyun',
        /** 中文：本次实际选择的模型。 */
        model: 'text-embedding-v4',
        /** 中文：本次请求使用 BYOK，不进入平台计费。 */
        source: 'byok',
        /** 中文：本次请求的稳定关联键。 */
        requestKey: 'embedding-request-1',
        /** 中文：本次请求所属的并发隔离作用域。 */
        scopeKey: 'memory-session-1',
      },
      descriptor: { ...descriptor, isServerManaged: false },
      executeProvider,
    });

    expect(executeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        domain: 'embedding',
        operation: 'generate_embedding',
        providerId: 'aliyun',
        model: 'text-embedding-v4',
        source: 'byok',
        requestKey: 'embedding-request-1',
        scopeKey: 'memory-session-1',
      })
    );
    expect(result).toMatchObject({
      value: { embedding: [0.11, 0.22] },
      providerId: 'aliyun',
      model: 'text-embedding-v4',
      source: 'byok',
      requestKey: 'embedding-request-1',
      scopeKey: 'memory-session-1',
    });
  });

  it('把估算或零值用量作为公共 active/terminal 事件交付', async () => {
    const usageEvents: AiCapabilityUsageEvent[] = [];
    const result = await executeAiCapabilityOperation({
      executionContext: byokExecutionContext,
      descriptor: { ...descriptor, isServerManaged: false },
      usageUnit: 'token',
      estimatedUsage: {
        unit: 'token',
        quantity: 6,
        inputQuantity: 6,
        outputQuantity: 0,
      },
      onUsageEvent: event => usageEvents.push(event),
      executeProvider: async () => ({
        value: { embedding: [0.3, 0.4] },
      }),
    });

    expect(result).toMatchObject({
      usageSource: 'estimated',
      capabilityUsage: {
        unit: 'token',
        quantity: 6,
      },
    });
    expect(usageEvents).toEqual([
      expect.objectContaining({
        phase: 'active',
        state: 'started',
        usageSource: 'estimated',
        usage: expect.objectContaining({ unit: 'token', quantity: 6 }),
      }),
      expect.objectContaining({
        phase: 'terminal',
        state: 'succeeded',
        usageSource: 'estimated',
        usage: expect.objectContaining({ unit: 'token', quantity: 6 }),
      }),
    ]);
  });

  it('Provider 实报优先于客户端估算，并保持原始结果兼容', async () => {
    const usageEvents: AiCapabilityUsageEvent[] = [];
    const result = await executeAiCapabilityOperation({
      executionContext: {
        ...byokExecutionContext,
        domain: 'stt',
        operation: 'transcribe_audio',
      },
      descriptor: { ...descriptor, domain: 'stt', isServerManaged: false },
      usageUnit: 'second',
      estimatedUsage: { unit: 'second', quantity: 99 },
      onUsageEvent: event => usageEvents.push(event),
      executeProvider: async () => ({
        value: { text: 'hello' },
        usage: { seconds: 4 },
      }),
    });

    expect(result).toMatchObject({
      usage: { seconds: 4 },
      usageSource: 'provider',
      capabilityUsage: { unit: 'second', quantity: 4 },
    });
    expect(usageEvents.at(-1)).toEqual(
      expect.objectContaining({
        phase: 'terminal',
        usageSource: 'provider',
        usage: expect.objectContaining({ unit: 'second', quantity: 4 }),
      })
    );
  });

  it('通过公共生命周期事件暴露请求开始和终态，供 telemetry/debug 统一关联', async () => {
    const events: string[] = [];
    const lifecycleEvents: AiCapabilityLifecycleEvent[] = [];

    await executeAiCapabilityOperation({
      executionContext: {
        ...byokExecutionContext,
        /** 中文：验证单次 Operation 的生命周期也保留公共聚合元数据。 */
        groupId: 'embedding-group-1',
        /** 中文：验证任务类型只透传，不改变公共执行分支。 */
        taskType: 'embedding-test',
      },
      descriptor: { ...descriptor, isServerManaged: false },
      executeProvider: async () => ({
        value: { embedding: [0.21, 0.32] },
        providerRequestId: 'provider-request-lifecycle',
        usage: { inputTokens: 2, totalTokens: 2 },
      }),
      onLifecycleEvent: event => {
        events.push(event.state);
        lifecycleEvents.push(event);
      },
    });

    expect(events).toEqual(['started', 'succeeded']);
    expect(lifecycleEvents[0]).toMatchObject({
      state: 'started',
      requestKey: 'embedding-test-request',
      providerId: 'ollama',
      groupId: 'embedding-group-1',
      taskType: 'embedding-test',
    });
    expect(lifecycleEvents[1]).toMatchObject({
      state: 'succeeded',
      groupId: 'embedding-group-1',
      taskType: 'embedding-test',
      usage: {
        inputTokens: 2,
        totalTokens: 2,
      },
    });
    expect(lifecycleEvents[1]).not.toHaveProperty('value');
  });

  it('等待型 LLM 的总超时由公共 Operation 触发并中止 Provider', async () => {
    vi.useFakeTimers();
    const providerSignal: { current?: AbortSignal } = {};
    const operation = executeAiCapabilityOperation({
      executionContext: {
        ...byokExecutionContext,
        domain: 'ai',
        operation: 'generate_answer',
        requestKey: 'llm-wait-timeout',
      },
      descriptor: { ...descriptor, domain: 'ai', isServerManaged: false },
      // 中文：等待型 LLM 只允许公共总超时，不启用流式阶段计时。
      timingPolicy: {
        mode: 'wait',
        totalTimeoutMs: 100,
      },
      executeProvider: async (context: AiCapabilityProviderContext) => {
        providerSignal.current = context.signal;
        return new Promise<never>(() => undefined);
      },
    } as never);

    const rejection = expect(operation).rejects.toMatchObject({
      name: 'AbortError',
      __aiTimeout: true,
      timeoutPhase: 'total',
      timeoutMs: 100,
    });
    await vi.advanceTimersByTimeAsync(100);
    await rejection;
    expect(providerSignal.current?.aborted).toBe(true);
  });

  it('流式 LLM 首次有效输出前超时由公共 Operation 触发', async () => {
    vi.useFakeTimers();
    const operation = executeAiCapabilityOperation({
      executionContext: {
        ...byokExecutionContext,
        domain: 'ai',
        operation: 'generate_answer',
        requestKey: 'llm-first-activity-timeout',
      },
      descriptor: { ...descriptor, domain: 'ai', isServerManaged: false },
      // 中文：首次有效文本活动的超时策略属于公共生命周期，不属于 QA。
      timingPolicy: {
        mode: 'stream',
        firstActivityTimeoutMs: 100,
        idleTimeoutMs: 200,
        hardDeadlineMs: 500,
      },
      executeProvider: async () => new Promise(() => undefined),
    } as never);

    const rejection = expect(operation).rejects.toMatchObject({
      __aiTimeout: true,
      timeoutPhase: 'first_token',
      timeoutMs: 100,
    });
    await vi.advanceTimersByTimeAsync(100);
    await rejection;
  });

  it('流式 LLM 的有效活动切换到 idle 计时，并由硬截止限制总时长', async () => {
    vi.useFakeTimers();
    let notifyActivity: (() => void) | undefined;
    const operation = executeAiCapabilityOperation({
      executionContext: {
        ...byokExecutionContext,
        domain: 'ai',
        operation: 'generate_answer',
        requestKey: 'llm-stream-timeout-phases',
      },
      descriptor: { ...descriptor, domain: 'ai', isServerManaged: false },
      // 中文：流式请求先等首个活动，之后等空闲，同时受硬截止保护。
      timingPolicy: {
        mode: 'stream',
        firstActivityTimeoutMs: 100,
        idleTimeoutMs: 80,
        hardDeadlineMs: 250,
      },
      executeProvider: async (context: AiCapabilityProviderContext) => {
        notifyActivity = context.notifyActivity;
        return new Promise(() => undefined);
      },
    } as never);

    await Promise.resolve();
    notifyActivity?.();
    await vi.advanceTimersByTimeAsync(79);
    expect(notifyActivity).toEqual(expect.any(Function));

    const rejection = expect(operation).rejects.toMatchObject({
      __aiTimeout: true,
      timeoutPhase: 'idle',
      timeoutMs: 80,
    });
    await vi.advanceTimersByTimeAsync(1);
    await rejection;
  });

  it('流式 LLM 持续有活动时仍由硬截止触发公共超时', async () => {
    vi.useFakeTimers();
    let notifyActivity: (() => void) | undefined;
    const operation = executeAiCapabilityOperation({
      executionContext: {
        ...byokExecutionContext,
        domain: 'ai',
        operation: 'generate_answer',
        requestKey: 'llm-hard-deadline-timeout',
      },
      descriptor: { ...descriptor, domain: 'ai', isServerManaged: false },
      // 中文：硬截止不能因持续收到增量而被重置。
      timingPolicy: {
        mode: 'stream',
        firstActivityTimeoutMs: 100,
        idleTimeoutMs: 100,
        hardDeadlineMs: 250,
      },
      executeProvider: async (context: AiCapabilityProviderContext) => {
        notifyActivity = context.notifyActivity;
        return new Promise(() => undefined);
      },
    } as never);

    await Promise.resolve();
    for (let elapsed = 0; elapsed < 200; elapsed += 50) {
      notifyActivity?.();
      await vi.advanceTimersByTimeAsync(50);
    }
    const rejection = expect(operation).rejects.toMatchObject({
      __aiTimeout: true,
      timeoutPhase: 'hard_deadline',
      timeoutMs: 250,
    });
    await vi.advanceTimersByTimeAsync(50);
    await rejection;
  });

  it('可交付的降级结果仍携带公共错误码', async () => {
    const lifecycleEvents: AiCapabilityLifecycleEvent[] = [];

    const result = await executeAiCapabilityOperation({
      executionContext: byokExecutionContext,
      descriptor: { ...descriptor, isServerManaged: false },
      executeProvider: async () => ({
        /** 中文：Provider 失败时仍可交给业务层判断的降级值。 */
        value: { embedding: [] },
        /** 中文：该值不是成功向量，而是一次已分类的失败终态。 */
        finishReason: 'failed',
        /** 中文：Provider 层映射出的公共错误码。 */
        errorCode: 'retryable',
      }),
      onLifecycleEvent: event => lifecycleEvents.push(event),
    });

    expect(result.value.embedding).toEqual([]);
    expect(lifecycleEvents[1]).toMatchObject({
      state: 'failed',
      errorCode: 'retryable',
    });
  });

  it('Server 复用统一的 reserve 到 settle 生命周期', async () => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => ({
      value: { embedding: [0.3, 0.4] },
      providerRequestId: 'provider-request-2',
    }));

    const result = await executeAiCapabilityOperation({
      executionContext: {
        ...byokExecutionContext,
        source: 'server',
        providerId: 'aliyun',
        model: 'text-embedding-v4',
        requestKey: 'embedding-server-request',
      },
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(result.value.embedding).toEqual([0.3, 0.4]);
    expect(controlPlane.reserve).toHaveBeenCalledTimes(1);
    expect(controlPlane.authorize).toHaveBeenCalledTimes(1);
    expect(executeProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'intent-1',
        traceId: 'trace-1',
        authorize: expect.any(Object),
      })
    );
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
  });

  it('Server 能力预检失败时不进入计费生命周期', async () => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => ({
      value: { answer: '不应执行' },
    }));
    const capabilityError = Object.assign(
      new Error('structured output unavailable'),
      { name: 'capability_unavailable', code: 'capability_unavailable' }
    );
    const preflight = vi.fn(async () => {
      throw capabilityError;
    });

    const input = {
      executionContext: {
        ...byokExecutionContext,
        source: 'server' as const,
        providerId: 'aliyun',
        model: 'qwen-plus',
        requestKey: 'llm-capability-preflight-failure',
      },
      descriptor: {
        ...descriptor,
        domain: 'ai' as const,
        operation: 'generate_answer',
        providerType: 'LLM' as const,
        model: 'qwen-plus',
      },
      controlPlane,
      /** 中文：预检在任何 Server 计费动作之前拒绝本次请求。 */
      preflight,
      executeProvider,
    } as unknown as Parameters<typeof executeAiCapabilityOperation>[0];

    await expect(executeAiCapabilityOperation(input)).rejects.toBe(
      capabilityError
    );
    expect(preflight).toHaveBeenCalledOnce();
    expect(executeProvider).not.toHaveBeenCalled();
    expect(controlPlane.reserve).not.toHaveBeenCalled();
    expect(controlPlane.authorize).not.toHaveBeenCalled();
    expect(controlPlane.report).not.toHaveBeenCalled();
    expect(controlPlane.settle).not.toHaveBeenCalled();
  });

  it('Server 授权失败完成公共回收并原样透传错误', async () => {
    const controlPlane = createControlPlane();
    const authorizeError = new Error('authorize unavailable');
    vi.mocked(controlPlane.authorize).mockRejectedValue(authorizeError);
    const executeProvider = vi.fn();

    await expect(
      executeAiCapabilityOperation({
        executionContext: {
          ...byokExecutionContext,
          source: 'server',
          providerId: 'aliyun',
          model: 'text-embedding-v4',
          requestKey: 'embedding-authorize-failure',
        },
        descriptor,
        controlPlane,
        executeProvider,
      })
    ).rejects.toBe(authorizeError);

    expect(executeProvider).not.toHaveBeenCalled();
    expect(controlPlane.cancel).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).not.toHaveBeenCalled();
  });

  it('Server 流式已有活动后超时仍完成报告和正式结算', async () => {
    vi.useFakeTimers();
    const controlPlane = createControlPlane();
    let notifyActivity: (() => void) | undefined;
    const operation = executeAiCapabilityOperation({
      executionContext: {
        /** 中文：测试 Server LLM 流式请求的公共生命周期。 */
        domain: 'ai',
        /** 中文：本次请求模拟问答生成，但不依赖 QA 解析字段。 */
        operation: 'generate_answer',
        /** 中文：模拟实际使用的 Server Provider。 */
        providerId: 'aliyun',
        /** 中文：模拟实际使用的模型。 */
        model: 'qwen-plus',
        /** 中文：Server 请求必须进入公共计费控制面。 */
        source: 'server',
        /** 中文：请求关联键用于日志和计费审计。 */
        requestKey: 'llm-server-stream-timeout-after-output',
      },
      descriptor: {
        ...descriptor,
        domain: 'ai',
        operation: 'generate_answer',
        providerType: 'LLM',
        model: 'qwen-plus',
      },
      controlPlane,
      timingPolicy: {
        /** 中文：流式阶段策略由公共 Operation 冻结并执行。 */
        mode: 'stream',
        /** 中文：测试先收到一次有效活动，再进入 idle 阶段。 */
        firstActivityTimeoutMs: 100,
        idleTimeoutMs: 50,
        /** 中文：硬截止足够长，确保本次由 idle 超时触发。 */
        hardDeadlineMs: 500,
      },
      executeProvider: async (context: AiCapabilityProviderContext) => {
        /** 中文：Provider Adapter 通过公共回调报告有效文本活动。 */
        notifyActivity = context.notifyActivity;
        /** 中文：模拟底层流式请求尚未返回 done，等待公共取消信号结束。 */
        return new Promise<never>(() => undefined);
      },
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(notifyActivity).toEqual(expect.any(Function));
    notifyActivity?.();

    const rejection = expect(operation).rejects.toMatchObject({
      name: 'AbortError',
      __aiTimeout: true,
      timeoutPhase: 'idle',
      timeoutMs: 50,
    });
    await vi.advanceTimersByTimeAsync(50);
    await rejection;

    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledWith(
      expect.objectContaining({ finishReason: 'timeout' })
    );
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledWith(
      expect.objectContaining({ finishReason: 'timeout' })
    );
    /** 中文：已有 Provider 活动后不能把已授权用量错误回收为 cancel。 */
    expect(controlPlane.cancel).not.toHaveBeenCalled();
  });

  it('Provider 失败先交付能力层错误，公共生命周期后台完成报告和结算', async () => {
    const controlPlane = createControlPlane();
    const order: string[] = [];
    vi.mocked(controlPlane.report).mockImplementation(async () => {
      order.push('report');
      return { ok: true };
    });
    vi.mocked(controlPlane.settle).mockImplementation(async () => {
      order.push('settle');
      return { ok: true };
    });
    const providerError = new TypeError('provider unavailable');
    const mappedError = {
      code: 'retryable',
      reason: 'provider_unavailable',
    };

    await expect(
      executeAiCapabilityOperation({
        /** 中文：测试公共 Server 失败收口，不绑定具体业务页面。 */
        executionContext: {
          ...byokExecutionContext,
          source: 'server',
          providerId: 'aliyun',
          requestKey: 'embedding-provider-failure',
        },
        /** 中文：Server 失败必须沿用统一计费描述。 */
        descriptor,
        /** 中文：Provider 失败测试使用公共控制面。 */
        controlPlane,
        /** 中文：记录 Provider 失败已进入公共收口边界。 */
        onProviderFailure: () => {
          order.push('provider_failure');
        },
        /** 中文：能力层只负责把原始错误转换为领域错误，不负责结算。 */
        mapProviderError: () => {
          order.push('map_error');
          return mappedError;
        },
        /** 中文：模拟已进入 Provider 调用阶段但请求失败。 */
        executeProvider: async () => {
          throw providerError;
        },
      })
    ).rejects.toEqual(mappedError);
    await vi.waitFor(() => {
      expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    });

    expect(order).toEqual([
      'provider_failure',
      'report',
      'map_error',
      'settle',
    ]);
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
  });

  it('公共超时会中止 Provider 并返回可识别的超时错误', async () => {
    vi.useFakeTimers();
    const executeProvider = vi.fn(
      ({ signal }: { signal?: AbortSignal }) =>
        new Promise<never>((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Capability timed out', 'AbortError'));
          });
        })
    );

    const pending = executeAiCapabilityOperation({
      executionContext: byokExecutionContext,
      descriptor: { ...descriptor, isServerManaged: false },
      timeoutMs: 10,
      executeProvider,
    });
    const settled = pending.then(
      value => ({ value }),
      error => ({ error })
    );
    await vi.advanceTimersByTimeAsync(10);

    const result = await settled;
    expect(result).toMatchObject({
      error: {
        name: 'AbortError',
        __aiTimeout: true,
        timeoutMs: 10,
      },
    });
    expect(executeProvider).toHaveBeenCalledWith(
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('外部取消信号会中止 Provider 且不误报为超时', async () => {
    const controller = new AbortController();
    const executeProvider = vi.fn(
      ({ signal }: { signal?: AbortSignal }) =>
        new Promise<never>((_resolve, reject) => {
          signal?.addEventListener('abort', () => {
            reject(new DOMException('Capability cancelled', 'AbortError'));
          });
        })
    );

    const pending = executeAiCapabilityOperation({
      executionContext: byokExecutionContext,
      descriptor: { ...descriptor, isServerManaged: false },
      signal: controller.signal,
      executeProvider,
    });
    const settled = pending.then(
      value => ({ value }),
      error => ({ error })
    );
    controller.abort();

    const result = await settled;
    expect(result).toMatchObject({ error: { name: 'AbortError' } });
    expect(result).not.toMatchObject({ error: { __aiTimeout: true } });
  });

  it('Server 来源缺少计费描述或控制面时拒绝执行', async () => {
    const executeProvider = vi.fn(async () => ({
      value: { embedding: [0.5, 0.6] },
    }));

    await expect(
      executeAiCapabilityOperation({
        executionContext: {
          ...byokExecutionContext,
          source: 'server',
          requestKey: 'server-without-control-plane',
        },
        executeProvider,
      })
    ).rejects.toThrow('Server capability execution requires metering');

    expect(executeProvider).not.toHaveBeenCalled();
  });

  it('BYOK 来源不能携带 Server 计费描述', async () => {
    const executeProvider = vi.fn(async () => ({
      value: { embedding: [0.7, 0.8] },
    }));

    await expect(
      executeAiCapabilityOperation({
        executionContext: {
          ...byokExecutionContext,
          requestKey: 'byok-with-server-descriptor',
        },
        descriptor,
        controlPlane: createControlPlane(),
        executeProvider,
      })
    ).rejects.toThrow('Capability source and metering descriptor mismatch');

    expect(executeProvider).not.toHaveBeenCalled();
  });
});
