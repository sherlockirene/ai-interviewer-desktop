import { describe, expect, it, vi } from 'vitest';
import type {
  MeteredCloseoutResult,
  MeteredOperationDescriptor,
} from '../metered/meteredOperationDescriptor';
import type {
  MeteredProviderSession,
  MeteredSessionEvent,
} from '../metered/meteredSessionLifecycle';
import { runMeteredSession } from '../metered/meteredSessionLifecycle';

const descriptor: MeteredOperationDescriptor = {
  /** 中文：会话计费测试使用 STT 能力域。 */
  domain: 'stt',
  /** 中文：控制面登记的能力类型。 */
  providerType: 'STT',
  /** 中文：测试 Provider 的固定标识。 */
  providerId: 'test-stt',
  /** 中文：长会话测试的计费操作名称。 */
  operation: 'recognize_session',
  /** 中文：测试会话使用的模型。 */
  model: 'test-stream',
  /** 中文：Server 会话由平台控制面授权。 */
  mode: 'server',
  /** 中文：测试必须验证 Server 计费收口。 */
  isServerManaged: true,
  reserve: {
    /** 中文：长会话预留按秒估算的最小用量。 */
    usageUnit: 'second',
    /** 中文：测试预留的一秒初始用量。 */
    usageQuantity: 1,
    /** 中文：测试预留幂等键前缀。 */
    idempotencyKeyPrefix: 'stt-session-reserve',
  },
  authorize: {
    /** 中文：测试请求摘要。 */
    requestDigest: 'stt-session-digest',
  },
};

const createControlPlane = () => ({
  /** 中文：模拟 Server 计费控制面完整接口。 */
  reserve: vi.fn().mockResolvedValue({
    usageIntentId: 'session-usage-1',
    traceId: 'session-trace-1',
  }),
  /** 中文：模拟一次会话授权。 */
  authorize: vi.fn().mockResolvedValue({
    egressTicket: 'session-ticket-1',
    nonce: 'session-nonce-1',
    expiresAt: '2026-09-03T00:00:00.000Z',
    providerAuth: { delivery: 'none' as const },
  }),
  /** 中文：记录 Provider 会话的最终用量和终态。 */
  report: vi.fn().mockResolvedValue({ ok: true }),
  /** 中文：记录一次最终结算。 */
  settle: vi.fn().mockResolvedValue({ ok: true }),
  /** 中文：只允许授权前回收预留意图。 */
  cancel: vi.fn().mockResolvedValue({ ok: true }),
});

const createProviderSession = () => {
  let listener:
    | ((event: MeteredSessionEvent<string>) => void)
    | undefined;
  const unsubscribe = vi.fn(() => {
    listener = undefined;
  });
  const providerSession: MeteredProviderSession<string, string> = {
    /** 中文：测试发送音频片段，不触发额外计费生命周期。 */
    send: vi.fn().mockResolvedValue(undefined),
    /** 中文：正常停止返回一次最终领域结果。 */
    stop: vi.fn().mockResolvedValue({
      value: 'final answer',
      providerRequestId: 'provider-session-1',
      usage: { seconds: 4 },
    }),
    /** 中文：真正停止底层长连接。 */
    cancel: vi.fn().mockResolvedValue(undefined),
    /** 中文：注册 Provider 增量和失败事件监听器。 */
    onEvent: vi.fn(currentListener => {
      listener = currentListener;
      return unsubscribe;
    }),
  };
  return {
    providerSession,
    unsubscribe,
    emit: (event: MeteredSessionEvent<string>) => listener?.(event),
  };
};

/** 中文：创建可手动推进的异步结果，用于验证会话结果不等待计费收口。 */
const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
};

describe('runMeteredSession', () => {
  it('一个长会话只打开一次并在正常停止后只报告和结算一次', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const onEvent = vi.fn();
    const openProviderSession = vi.fn(async () => provider.providerSession);
    const session = runMeteredSession({
      /** 中文：会话使用固定的 Server 计费描述。 */
      descriptor,
      /** 中文：公共生命周期使用同一个控制面。 */
      controlPlane,
      /** 中文：Provider 只创建一次长连接会话。 */
      openProviderSession,
      /** 中文：业务观察统一的 Provider 增量事件。 */
      onEvent,
    });

    await session.ready;
    await session.send('audio-chunk-1');
    provider.emit({ phase: 'partial', value: 'partial answer' });
    const result = await session.stop();
    await vi.waitFor(() => {
      expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    });

    expect(openProviderSession).toHaveBeenCalledTimes(1);
    expect(provider.providerSession.send).toHaveBeenCalledWith('audio-chunk-1');
    expect(provider.providerSession.stop).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledWith({
      phase: 'partial',
      value: 'partial answer',
    });
    expect(result.value).toBe('final answer');
    expect(controlPlane.reserve).toHaveBeenCalledTimes(1);
    expect(controlPlane.authorize).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'succeeded',
        providerRequestId: 'provider-session-1',
      })
    );
  });

  it('最终 Provider 结果先交给计费适配器，再执行 report 和 settle', async () => {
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
      expect(result.usage?.seconds).toBe(4);
    });
    const session = runMeteredSession({
      /** 中文：最终用量时序测试使用固定的 Server 会话计费描述。 */
      descriptor,
      controlPlane,
      /** 中文：测试 Provider 返回带真实秒数的最终结果。 */
      openProviderSession: async () => provider.providerSession,
      /** 中文：计费适配器必须在公共 report 前接收最终用量。 */
      onProviderResult,
    });

    await session.ready;
    await session.stop();
    await vi.waitFor(() => {
      expect(order).toContain('settle');
    });

    expect(onProviderResult).toHaveBeenCalledOnce();
    expect(order).toEqual(['provider_result', 'report', 'settle']);
  });

  it('正常停止先返回最终结果，不等待计费收口', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const settleDeferred = createDeferred<MeteredCloseoutResult>();
    controlPlane.settle.mockReturnValue(settleDeferred.promise);
    const session = runMeteredSession({
      /** 中文：会话结果交付测试使用固定的 Server 计费描述。 */
      descriptor,
      controlPlane,
      /** 中文：Provider 只负责返回最终领域结果。 */
      openProviderSession: async () => provider.providerSession,
    });

    await session.ready;
    const stopPromise = session.stop();
    await vi.waitFor(() => {
      expect(controlPlane.settle).toHaveBeenCalledOnce();
    });
    const delivery = await Promise.race([
      stopPromise.then(() => 'delivered' as const),
      new Promise<'blocked'>(resolve => {
        setTimeout(() => resolve('blocked'), 50);
      }),
    ]);
    settleDeferred.resolve({ ok: true });
    await stopPromise;

    expect(delivery).toBe('delivered');
  });

  it('授权后用户取消只取消底层会话并完成正式结算，不回收已授权用量', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const session = runMeteredSession({
      /** 中文：取消测试仍使用 Server 长会话计费。 */
      descriptor,
      controlPlane,
      /** 中文：测试 Provider 会话已打开后再触发取消。 */
      openProviderSession: async () => provider.providerSession,
    });

    await session.ready;
    await session.cancel();
    await session.cancel();

    expect(provider.providerSession.cancel).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'cancelled',
        failurePhase: 'provider_call',
      })
    );
    expect(controlPlane.settle).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'cancelled',
        failurePhase: 'provider_call',
      })
    );
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    expect(controlPlane.cancel).not.toHaveBeenCalled();
  });

  it('授权尚未完成时取消会回收预留且不会打开 Provider 会话', async () => {
    const controlPlane = createControlPlane();
    let resolveAuthorize:
      | ((value: {
          egressTicket: string;
          nonce: string;
          expiresAt: string;
          providerAuth: { delivery: 'none' };
        }) => void)
      | undefined;
    controlPlane.authorize.mockImplementation(
      () =>
        new Promise(resolve => {
          resolveAuthorize = resolve;
        })
    );
    const openProviderSession = vi.fn();
    const session = runMeteredSession({
      /** 中文：取消阶段测试固定同一 Server 计费描述。 */
      descriptor,
      controlPlane,
      /** 中文：授权前不应建立任何 Provider 会话。 */
      openProviderSession,
    });

    await vi.waitFor(() => {
      expect(controlPlane.authorize).toHaveBeenCalledTimes(1);
    });
    await session.cancel();
    resolveAuthorize?.({
      egressTicket: 'late-ticket',
      nonce: 'late-nonce',
      expiresAt: '2026-09-03T00:00:00.000Z',
      providerAuth: { delivery: 'none' },
    });

    await vi.waitFor(() => {
      expect(controlPlane.cancel).toHaveBeenCalledWith(
        expect.objectContaining({ usageIntentId: 'session-usage-1' })
      );
    });
    expect(openProviderSession).not.toHaveBeenCalled();
    expect(controlPlane.report).not.toHaveBeenCalled();
    expect(controlPlane.settle).not.toHaveBeenCalled();
  });

  it('Provider 会话打开迟迟未返回时取消也立即完成，并关闭迟到会话', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    let resolveOpen:
      | ((session: MeteredProviderSession<string, string>) => void)
      | undefined;
    const openProviderSession = vi.fn(
      () =>
        new Promise<MeteredProviderSession<string, string>>(resolve => {
          /** 中文：模拟 Provider 已收到打开请求但连接尚未返回。 */
          resolveOpen = resolve;
        })
    );
    const session = runMeteredSession({
      /** 中文：迟到打开测试使用固定的 Server 会话描述。 */
      descriptor,
      controlPlane,
      /** 中文：Provider 打开阶段故意暂不返回会话句柄。 */
      openProviderSession,
    });

    await vi.waitFor(() => {
      expect(controlPlane.authorize).toHaveBeenCalledTimes(1);
    });
    const cancelPromise = session.cancel();
    let cancelFinished = false;
    void cancelPromise.then(() => {
      cancelFinished = true;
    });
    const cancelRace = await Promise.race([
      cancelPromise.then(() => 'finished' as const),
      new Promise<'timed_out'>(resolve => {
        /** 中文：测试取消不能依赖迟到的 Provider open 才结束。 */
        setTimeout(() => resolve('timed_out'), 100);
      }),
    ]);

    expect(cancelRace).toBe('finished');
    expect(cancelFinished).toBe(true);
    resolveOpen?.(provider.providerSession);
    await cancelPromise;

    await vi.waitFor(() => {
      expect(provider.providerSession.cancel).toHaveBeenCalledTimes(1);
    });
    expect(controlPlane.report).toHaveBeenCalledWith(
      expect.objectContaining({ finishReason: 'cancelled' })
    );
    expect(controlPlane.settle).toHaveBeenCalledWith(
      expect.objectContaining({ finishReason: 'cancelled' })
    );
  });

  it('公共超时会真正取消 Provider，并以 timeout 完成正式计费收口', async () => {
    vi.useFakeTimers();
    try {
      const controlPlane = createControlPlane();
      const provider = createProviderSession();
      const onTerminal = vi.fn();
      const session = runMeteredSession({
        /** 中文：超时测试使用固定的 Server 长会话描述。 */
        descriptor,
        controlPlane,
        /** 中文：测试 Provider 会话可以被公共超时信号关闭。 */
        openProviderSession: async () => provider.providerSession,
        /** 中文：记录公共会话完成的 timeout 终态。 */
        onTerminal,
        /** 中文：使用很短的公共超时预算验证自动关闭。 */
        timeoutMs: 100,
      });

      await session.ready;
      await vi.advanceTimersByTimeAsync(100);
      await session.cancel();

      expect(provider.providerSession.cancel).toHaveBeenCalledTimes(1);
      expect(controlPlane.report).toHaveBeenCalledWith(
        expect.objectContaining({
          finishReason: 'timeout',
          failurePhase: 'provider_call',
        })
      );
      expect(controlPlane.settle).toHaveBeenCalledWith(
        expect.objectContaining({
          finishReason: 'timeout',
          failurePhase: 'provider_call',
        })
      );
      expect(controlPlane.cancel).not.toHaveBeenCalled();
      expect(onTerminal).toHaveBeenCalledWith(
        expect.objectContaining({ reason: 'timeout' })
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('Provider 主动失败会关闭底层会话并正式结算失败终态', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const onTerminal = vi.fn();
    const session = runMeteredSession({
      /** 中文：Provider 失败测试使用固定的 Server 长会话描述。 */
      descriptor,
      controlPlane,
      /** 中文：测试 Provider 会话在打开后主动报告失败。 */
      openProviderSession: async () => provider.providerSession,
      /** 中文：记录公共失败终态。 */
      onTerminal,
    });

    await session.ready;
    provider.emit({
      phase: 'failed',
      errorCode: 'provider_disconnected',
    });
    await vi.waitFor(() => {
      expect(controlPlane.settle).toHaveBeenCalledWith(
        expect.objectContaining({
          finishReason: 'failed',
          failurePhase: 'provider_call',
        })
      );
    });
    await session.cancel();

    expect(provider.providerSession.cancel).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    expect(controlPlane.cancel).not.toHaveBeenCalled();
    expect(onTerminal).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'failed' })
    );
    expect(provider.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('Provider 失败完成公共收口后自动解除事件订阅，不保留会话引用', async () => {
    const controlPlane = createControlPlane();
    const provider = createProviderSession();
    const onEvent = vi.fn();
    const session = runMeteredSession({
      /** 中文：订阅清理测试使用固定的 Server 会话计费描述。 */
      descriptor,
      controlPlane,
      /** 中文：测试 Provider 在授权后提供可解除的事件订阅。 */
      openProviderSession: async () => provider.providerSession,
      /** 中文：观察公共层交付的增量事件。 */
      onEvent,
    });

    await session.ready;
    provider.emit({ phase: 'failed', errorCode: 'provider_disconnected' });
    await vi.waitFor(() => {
      expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    });
    provider.emit({ phase: 'partial', value: 'late-event' });

    expect(provider.unsubscribe).toHaveBeenCalledTimes(1);
    expect(onEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ value: 'late-event' })
    );
  });
});
