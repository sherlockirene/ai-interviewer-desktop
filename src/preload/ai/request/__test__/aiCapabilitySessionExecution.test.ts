import { describe, expect, it, vi } from 'vitest';
import type { MeteredOperationDescriptor } from 'preload/controlPlane/metered/meteredOperationDescriptor';
import type { MeteredProviderSession } from 'preload/controlPlane/metered/meteredSessionLifecycle';
import type { AiCapabilityUsageEvent } from 'shared/ai/capabilityUsage';
import { executeAiCapabilitySession } from '../aiCapabilitySessionExecution';

const descriptor: MeteredOperationDescriptor = {
  /** 中文：公共 AI 会话测试使用 STT 能力域，但执行入口不包含 STT 分支。 */
  domain: 'stt',
  /** 中文：控制面登记的能力类型。 */
  providerType: 'STT',
  /** 中文：测试会话选定的 Provider。 */
  providerId: 'future-stt',
  /** 中文：测试会话操作名称。 */
  operation: 'recognize_session',
  /** 中文：测试会话使用的模型。 */
  model: 'future-stream',
  /** 中文：Server 会话必须经过公共授权链。 */
  mode: 'server',
  /** 中文：测试验证 Server 会话正式结算。 */
  isServerManaged: true,
  reserve: {
    /** 中文：测试会话按秒预留用量。 */
    usageUnit: 'second',
    /** 中文：测试用量预留数量。 */
    usageQuantity: 1,
    /** 中文：测试请求幂等键前缀。 */
    idempotencyKeyPrefix: 'future-stt-session',
  },
  authorize: {
    /** 中文：测试请求摘要。 */
    requestDigest: 'future-stt-digest',
  },
};

const createControlPlane = () => ({
  /** 中文：模拟公共 Server 计费控制面。 */
  reserve: vi.fn().mockResolvedValue({
    usageIntentId: 'future-usage-1',
    traceId: 'future-trace-1',
  }),
  /** 中文：模拟公共授权结果。 */
  authorize: vi.fn().mockResolvedValue({
    egressTicket: 'future-ticket-1',
    nonce: 'future-nonce-1',
    expiresAt: '2026-09-03T00:00:00.000Z',
    providerAuth: { delivery: 'none' as const },
  }),
  /** 中文：记录公共会话的实际终态。 */
  report: vi.fn().mockResolvedValue({ ok: true }),
  /** 中文：记录公共会话的一次结算。 */
  settle: vi.fn().mockResolvedValue({ ok: true }),
  /** 中文：授权前才允许回收预留。 */
  cancel: vi.fn().mockResolvedValue({ ok: true }),
});

const createProviderSession = () => {
  let listener:
    | Parameters<MeteredProviderSession<string, string>['onEvent']>[0]
    | undefined;
  const session: MeteredProviderSession<string, string> = {
    /** 中文：模拟 Provider 接收音频片段。 */
    send: vi.fn().mockResolvedValue(undefined),
    /** 中文：模拟 Provider 正常结束并返回最终结果。 */
    stop: vi.fn().mockResolvedValue({
      value: 'final result',
      providerRequestId: 'future-provider-request',
      usage: { seconds: 3 },
    }),
    /** 中文：模拟真正关闭底层会话。 */
    cancel: vi.fn().mockResolvedValue(undefined),
    /** 中文：保存 Provider 事件订阅回调。 */
    onEvent: vi.fn(currentListener => {
      listener = currentListener;
      return () => {
        listener = undefined;
      };
    }),
  };
  return {
    session,
    emit: (event: Parameters<NonNullable<typeof listener>>[0]) =>
      listener?.(event),
  };
};

describe('executeAiCapabilitySession', () => {
  it('只使用公共执行上下文包装 Provider 会话并交付带身份的增量', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const events: unknown[] = [];
    const usageEvents: AiCapabilityUsageEvent[] = [];
    const lifecycle = vi.fn();
    const session = executeAiCapabilitySession({
      /** 中文：公共层接收能力身份，不读取任何设置或业务 Store。 */
      executionContext: {
        domain: 'stt',
        operation: 'recognize_session',
        providerId: 'future-stt',
        model: 'future-stream',
        source: 'server',
        requestKey: 'future-request-1',
        scopeKey: 'interview-1',
        /** 中文：验证普通会话事件和用量事件都保留业务聚合元数据。 */
        groupId: 'interview-group-1',
        /** 中文：验证任务类型只作为观察元数据透传，不参与 Provider 执行。 */
        taskType: 'stt-session',
      },
      /** 中文：Server 计费描述由能力任务层准备后传入。 */
      descriptor,
      /** 中文：公共层统一调用同一个控制面。 */
      controlPlane,
      /** 中文：测试 Provider 会话由适配器注入，不在公共层分支。 */
      openProviderSession: vi.fn(async () => provider.session),
      /** 中文：接收公共层补齐的增量身份。 */
      onEvent: event => events.push(event),
      usageUnit: 'second',
      onUsageEvent: event => usageEvents.push(event),
      /** 中文：观察公共能力生命周期。 */
      onLifecycleEvent: lifecycle,
    });

    await session.ready;
    await session.send('audio-1');
    provider.emit({ phase: 'partial', value: 'partial result' });
    const result = await session.stop();

    expect(provider.session.send).toHaveBeenCalledWith('audio-1');
    expect(events).toEqual([
      expect.objectContaining({
        phase: 'partial',
        value: 'partial result',
        domain: 'stt',
        operation: 'recognize_session',
        providerId: 'future-stt',
        requestKey: 'future-request-1',
        scopeKey: 'interview-1',
        groupId: 'interview-group-1',
        taskType: 'stt-session',
      }),
    ]);
    expect(result).toEqual(
      expect.objectContaining({
        value: 'final result',
        providerId: 'future-stt',
        source: 'server',
        requestKey: 'future-request-1',
        usageSource: 'provider',
        capabilityUsage: { unit: 'second', quantity: 3 },
      })
    );
    expect(usageEvents).toEqual([
      expect.objectContaining({
        phase: 'active',
        state: 'started',
        usage: { unit: 'second', quantity: 0 },
        usageSource: 'zero',
        groupId: 'interview-group-1',
        taskType: 'stt-session',
      }),
      expect.objectContaining({
        phase: 'terminal',
        state: 'succeeded',
        usage: { unit: 'second', quantity: 3 },
        usageSource: 'provider',
        groupId: 'interview-group-1',
        taskType: 'stt-session',
      }),
    ]);
    expect(lifecycle).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'started', providerId: 'future-stt' })
    );
    expect(lifecycle).toHaveBeenCalledWith(
      expect.objectContaining({
        state: 'succeeded',
        providerRequestId: 'future-provider-request',
      })
    );
  });

  it('在公共 Server report 前交付最终结果给能力计费适配器', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const order: string[] = [];
    controlPlane.report.mockImplementation(async () => {
      order.push('report');
      return { ok: true };
    });
    controlPlane.settle.mockImplementation(async () => {
      order.push('settle');
      return { ok: true };
    });
    const onProviderResult = vi.fn(async result => {
      order.push('provider_result');
      expect(result.value).toBe('final result');
    });
    const session = executeAiCapabilitySession({
      /** 中文：公共会话使用固定的 Server 计费描述和控制面。 */
      executionContext: {
        domain: 'stt',
        operation: 'recognize_session',
        providerId: 'future-stt',
        model: 'future-stream',
        source: 'server',
        requestKey: 'future-request-provider-result',
      },
      /** 中文：Server 会话必须沿用统一计费生命周期。 */
      descriptor,
      controlPlane,
      /** 中文：Provider 会话由测试适配器注入。 */
      openProviderSession: vi.fn(async () => provider.session),
      /** 中文：最终结果用于在 report 前更新能力域实际用量。 */
      onProviderResult,
    });

    await session.ready;
    await session.stop();

    expect(onProviderResult).toHaveBeenCalledOnce();
    expect(order).toEqual(['provider_result', 'report', 'settle']);
  });

  it('Server 会话缺少计费描述或控制面时拒绝执行，不得静默直连 Provider', () => {
    const openProviderSession = vi.fn(async () => createProviderSession().session);

    expect(() =>
      executeAiCapabilitySession({
        /** 中文：故意声明 Server 来源，验证不能自动降级为直连。 */
        executionContext: {
          domain: 'stt',
          operation: 'recognize_session',
          providerId: 'future-stt',
          model: 'future-stream',
          source: 'server',
          requestKey: 'future-request-missing-metering',
        },
        /** 中文：故意省略 Server 计费描述和控制面。 */
        openProviderSession,
      })
    ).toThrow(
      'Server capability session requires metering descriptor and control plane'
    );

    expect(openProviderSession).not.toHaveBeenCalled();
  });

  it('非 Server 会话不能携带 Server 计费描述，避免来源和计费语义漂移', () => {
    expect(() =>
      executeAiCapabilitySession({
        /** 中文：故意声明 BYOK 来源，验证不能复用 Server 计费描述。 */
        executionContext: {
          domain: 'stt',
          operation: 'recognize_session',
          providerId: 'future-stt',
          model: 'future-stream',
          source: 'byok',
          requestKey: 'future-request-mismatched-metering',
        },
        /** 中文：故意传入 Server 描述，验证公共入口立即拒绝。 */
        descriptor,
        openProviderSession: vi.fn(),
      })
    ).toThrow('Capability session source and metering descriptor mismatch');
  });

  it('Provider 打开失败先把错误交付给会话 ready，公共收口后台完成', async () => {
    const controlPlane = createControlPlane();
    const order: string[] = [];
    const onProviderFailure = vi.fn(() => {
      order.push('provider_failure');
    });
    const mapProviderError = vi.fn(() => {
      order.push('map_error');
      return {
        code: 'retryable' as const,
        reason: 'network_unreachable',
      };
    });
    controlPlane.report.mockImplementation(async () => {
      order.push('report');
      return { ok: true };
    });
    controlPlane.settle.mockImplementation(async () => {
      order.push('settle');
      return { ok: true };
    });

    const session = executeAiCapabilitySession({
      /** 中文：Provider 打开失败测试仍使用 Server 公共会话契约。 */
      executionContext: {
        domain: 'stt',
        operation: 'recognize_session',
        providerId: 'future-stt',
        model: 'future-stream',
        source: 'server',
        requestKey: 'future-request-open-failure',
      },
      /** 中文：失败请求必须沿用同一份计费描述。 */
      descriptor,
      controlPlane,
      /** 中文：模拟底层 WebSocket/长连接打开阶段的网络错误。 */
      openProviderSession: vi.fn(async () => {
        throw new TypeError('socket unavailable');
      }),
      /** 中文：失败观察只记录，不承担计费收口。 */
      onProviderFailure,
      /** 中文：错误映射只转换用户可见语义。 */
      mapProviderError,
    });

    await expect(session.ready).rejects.toEqual({
      code: 'retryable',
      reason: 'network_unreachable',
    });
    await vi.waitFor(() => {
      expect(controlPlane.settle).toHaveBeenCalledOnce();
    });
    expect(order).toEqual([
      'provider_failure',
      'report',
      'map_error',
      'settle',
    ]);
    expect(controlPlane.report).toHaveBeenCalledOnce();
    expect(controlPlane.settle).toHaveBeenCalledOnce();
  });

  it('Provider 已打开后发送失败事件也完成公共收口', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const events: unknown[] = [];
    const session = executeAiCapabilitySession({
      /** 中文：运行中失败测试使用已经完成授权的 Server 会话。 */
      executionContext: {
        domain: 'stt',
        operation: 'recognize_session',
        providerId: 'future-stt',
        model: 'future-stream',
        source: 'server',
        requestKey: 'future-request-event-failure',
      },
      /** 中文：Provider 失败事件仍必须使用同一份计费描述。 */
      descriptor,
      controlPlane,
      /** 中文：适配器先成功打开，再通过事件报告 Provider 失败。 */
      openProviderSession: vi.fn(async () => provider.session),
      /** 中文：失败事件应带着公共身份交付给业务观察者。 */
      onEvent: event => events.push(event),
    });

    await session.ready;
    provider.emit({
      phase: 'failed',
      usage: { seconds: 4 },
      errorCode: 'provider_stream_failed',
    });
    await session.cancel();

    expect(events).toContainEqual(
      expect.objectContaining({
        phase: 'failed',
        usage: { seconds: 4 },
        errorCode: 'provider_stream_failed',
        requestKey: 'future-request-event-failure',
      })
    );
    expect(provider.session.cancel).toHaveBeenCalledOnce();
    expect(controlPlane.report).toHaveBeenCalledOnce();
    expect(controlPlane.settle).toHaveBeenCalledOnce();
    expect(controlPlane.cancel).not.toHaveBeenCalled();
  });

  it('返回的 onEvent 可以订阅公共会话事件并在取消订阅后停止接收', async () => {
    const provider = createProviderSession();
    const events: unknown[] = [];
    const session = executeAiCapabilitySession({
      /** 中文：订阅测试使用非计费 BYOK 会话。 */
      executionContext: {
        domain: 'stt',
        operation: 'recognize_session',
        providerId: 'future-stt',
        model: 'future-stream',
        source: 'byok',
        requestKey: 'future-request-subscription',
      },
      /** 中文：Provider 事件由公共入口转换后交给订阅者。 */
      openProviderSession: vi.fn(async () => provider.session),
    });
    const unsubscribe = session.onEvent(event => events.push(event));

    await session.ready;
    provider.emit({ phase: 'partial', value: 'before-unsubscribe' });
    unsubscribe();
    provider.emit({ phase: 'partial', value: 'after-unsubscribe' });
    await session.stop();

    expect(events).toHaveLength(1);
    expect(events[0]).toEqual(
      expect.objectContaining({ value: 'before-unsubscribe' })
    );
  });
});
