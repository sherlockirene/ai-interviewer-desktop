import type { AppError } from 'shared/appError';
import { describe, expect, it, vi } from 'vitest';
import type {
  MeteredCloseoutResult,
  MeteredOperationDescriptor,
} from '../metered/meteredOperationDescriptor';
import { runMeteredOperation } from '../metered/meteredOperationLifecycle';

const descriptor: MeteredOperationDescriptor = {
  domain: 'ai',
  providerType: 'LLM',
  providerId: 'aliyun',
  operation: 'interview_answer',
  model: 'qwen-plus',
  mode: 'direct',
  isServerManaged: true,
  reserve: {
    usageUnit: 'tokens',
    usageQuantity: 1000,
    expiresInSeconds: 60,
    idempotencyKeyPrefix: 'ai-reserve',
  },
  authorize: {
    requestDigest: 'digest-1',
    requestedTtlSeconds: 60,
  },
};

const createControlPlane = () => ({
  reserve: vi.fn().mockResolvedValue({
    usageIntentId: 'usage-1',
    traceId: 'trace-1',
  }),
  authorize: vi.fn().mockResolvedValue({
    egressTicket: 'ticket-1',
    nonce: 'nonce-1',
    expiresAt: '2026-05-20T00:00:00.000Z',
    providerAuth: { delivery: 'none' as const },
  }),
  report: vi.fn().mockResolvedValue({ ok: true }),
  settle: vi.fn().mockResolvedValue({ ok: true }),
  cancel: vi.fn().mockResolvedValue({ ok: true }),
});

/** 中文：创建可手动推进的异步结果，用于验证业务结果与计费收口解耦。 */
const createDeferred = <T,>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });
  return { promise, resolve, reject };
};

describe('runMeteredOperation', () => {
  it('runs reserve authorize provider report settle in order', async () => {
    const events: string[] = [];
    const controlPlane = createControlPlane();
    controlPlane.reserve.mockImplementation(async () => {
      events.push('reserve');
      return { usageIntentId: 'usage-1', traceId: 'trace-1' };
    });
    controlPlane.authorize.mockImplementation(async () => {
      events.push('authorize');
      return {
        egressTicket: 'ticket-1',
        nonce: 'nonce-1',
        expiresAt: '2026-05-20T00:00:00.000Z',
        providerAuth: { delivery: 'none' as const },
      };
    });
    const executeProvider = vi.fn(async () => {
      events.push('provider');
      return {
        value: 'answer',
        providerRequestId: 'provider-1',
        usage: { inputTokens: 10, outputTokens: 20 },
      };
    });
    controlPlane.report.mockImplementation(async () => {
      events.push('report');
      return { ok: true };
    });
    controlPlane.settle.mockImplementation(async () => {
      events.push('settle');
      return { ok: true };
    });

    const result = await runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(result.value).toBe('answer');
    expect(events).toEqual([
      'reserve',
      'authorize',
      'provider',
      'report',
      'settle',
    ]);
  });

  it('keeps one metered lifecycle when one task falls back from stream to one-shot', async () => {
    const events: string[] = [];
    const controlPlane = createControlPlane();
    controlPlane.reserve.mockImplementation(async () => {
      events.push('reserve');
      return { usageIntentId: 'usage-1', traceId: 'trace-1' };
    });
    controlPlane.authorize.mockImplementation(async () => {
      events.push('authorize');
      return {
        egressTicket: 'ticket-1',
        nonce: 'nonce-1',
        expiresAt: '2026-05-20T00:00:00.000Z',
        providerAuth: { delivery: 'none' as const },
      };
    });
    const executeProvider = vi.fn(async () => {
      events.push('stream');
      events.push('one-shot');
      return {
        value: 'context-result',
        providerRequestId: 'provider-2',
        usage: { inputTokens: 12, outputTokens: 8 },
      };
    });
    controlPlane.report.mockImplementation(async () => {
      events.push('report');
      return { ok: true };
    });
    controlPlane.settle.mockImplementation(async () => {
      events.push('settle');
      return { ok: true };
    });

    await runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(events).toEqual([
      'reserve',
      'authorize',
      'stream',
      'one-shot',
      'report',
      'settle',
    ]);
    expect(executeProvider).toHaveBeenCalledOnce();
    expect(controlPlane.report).toHaveBeenCalledOnce();
    expect(controlPlane.settle).toHaveBeenCalledOnce();
  });

  it('does not call provider when reserve fails', async () => {
    const controlPlane = createControlPlane();
    const error = {
      code: 'fatal',
      reason: 'insufficient_balance',
    } satisfies AppError;
    controlPlane.reserve.mockRejectedValue(error);
    const executeProvider = vi.fn();

    await expect(
      runMeteredOperation({ descriptor, controlPlane, executeProvider })
    ).rejects.toEqual(error);

    expect(executeProvider).not.toHaveBeenCalled();
    expect(controlPlane.authorize).not.toHaveBeenCalled();
  });

  it('does not call provider when authorize fails and cancels the reserved intent', async () => {
    const controlPlane = createControlPlane();
    const error = {
      code: 'fatal',
      reason: 'usage_intent_expired',
    } satisfies AppError;
    controlPlane.authorize.mockRejectedValue(error);
    const executeProvider = vi.fn();

    await expect(
      runMeteredOperation({ descriptor, controlPlane, executeProvider })
    ).rejects.toEqual(error);

    expect(executeProvider).not.toHaveBeenCalled();
    expect(controlPlane.cancel).toHaveBeenCalledWith(
      expect.objectContaining({ usageIntentId: 'usage-1' })
    );
  });

  it('取消发生在授权阶段时不启动 Provider，并在授权响应迟到后回收预留', async () => {
    const controller = new AbortController();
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
    const executeProvider = vi.fn(async () => ({ value: '不应发送' }));

    const pending = runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
      signal: controller.signal,
    });
    await vi.waitFor(() => {
      expect(controlPlane.authorize).toHaveBeenCalledOnce();
    });

    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });

    resolveAuthorize?.({
      egressTicket: 'late-ticket',
      nonce: 'late-nonce',
      expiresAt: '2026-05-20T00:00:00.000Z',
      providerAuth: { delivery: 'none' },
    });
    await vi.waitFor(() => {
      expect(controlPlane.cancel).toHaveBeenCalledWith(
        expect.objectContaining({ usageIntentId: 'usage-1' })
      );
    });
    expect(executeProvider).not.toHaveBeenCalled();
  });

  it('授权请求因取消而拒绝时仍回收已经创建的用量预留', async () => {
    const controller = new AbortController();
    const controlPlane = createControlPlane();
    let rejectAuthorize:
      | ((error: unknown) => void)
      | undefined;
    controlPlane.authorize.mockImplementation(
      () =>
        new Promise((_, reject) => {
          // 中文：模拟控制面 HTTP 请求收到 AbortSignal 后拒绝，而不是返回迟到授权。
          rejectAuthorize = reject;
        })
    );
    const executeProvider = vi.fn(async () => ({ value: '不应发送' }));

    const pending = runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
      signal: controller.signal,
    });
    await vi.waitFor(() => {
      expect(controlPlane.authorize).toHaveBeenCalledOnce();
    });

    controller.abort();
    rejectAuthorize?.(new DOMException('request aborted', 'AbortError'));

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => {
      expect(controlPlane.cancel).toHaveBeenCalledWith(
        expect.objectContaining({ usageIntentId: 'usage-1' })
      );
    });
    expect(executeProvider).not.toHaveBeenCalled();
  });

  it('Provider 已开始后被取消时按 cancelled 上报结算，不取消已授权用量', async () => {
    const controller = new AbortController();
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => {
      controller.abort();
      throw new DOMException('provider cancelled', 'AbortError');
    });

    await expect(
      runMeteredOperation({
        descriptor,
        controlPlane,
        executeProvider,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });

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
    expect(controlPlane.cancel).not.toHaveBeenCalled();
  });

  it('Provider 取消时上报异常仍继续结算，且不取消已授权用量', async () => {
    const controller = new AbortController();
    const controlPlane = createControlPlane();
    const reportError = new Error('egress report unavailable');
    controlPlane.report.mockRejectedValueOnce(reportError);
    const executeProvider = vi.fn(async () => {
      controller.abort();
      throw new DOMException('provider cancelled', 'AbortError');
    });

    await expect(
      runMeteredOperation({
        descriptor,
        controlPlane,
        executeProvider,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(controlPlane.settle).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'usage-1',
        finishReason: 'cancelled',
        failurePhase: 'provider_call',
      })
    );
    expect(controlPlane.cancel).not.toHaveBeenCalled();
  });

  it('Provider 成功结果不等待延迟的计费 report', async () => {
    const controlPlane = createControlPlane();
    const reportDeferred = createDeferred<MeteredCloseoutResult>();
    controlPlane.report.mockReturnValue(reportDeferred.promise);
    const executeProvider = vi.fn(async () => ({
      value: 'answer',
      providerRequestId: 'provider-1',
    }));
    const pending = runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    await vi.waitFor(() => {
      expect(controlPlane.report).toHaveBeenCalledOnce();
    });
    const delivery = await Promise.race([
      pending.then(() => 'delivered' as const),
      new Promise<'blocked'>(resolve => {
        setTimeout(() => resolve('blocked'), 50);
      }),
    ]);
    reportDeferred.resolve({ ok: true });
    await pending;

    expect(delivery).toBe('delivered');
  });

  it('Provider 成功结果不等待延迟的计费 settle', async () => {
    const controlPlane = createControlPlane();
    const settleDeferred = createDeferred<MeteredCloseoutResult>();
    controlPlane.settle.mockReturnValue(settleDeferred.promise);
    const executeProvider = vi.fn(async () => ({
      value: 'answer',
      providerRequestId: 'provider-1',
    }));
    const pending = runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    await vi.waitFor(() => {
      expect(controlPlane.settle).toHaveBeenCalledOnce();
    });
    const delivery = await Promise.race([
      pending.then(() => 'delivered' as const),
      new Promise<'blocked'>(resolve => {
        setTimeout(() => resolve('blocked'), 50);
      }),
    ]);
    settleDeferred.resolve({ ok: true });
    await pending;

    expect(delivery).toBe('delivered');
  });

  it('does not replay provider when report or settle is handled by control-plane client', async () => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => ({
      value: 'answer',
      providerRequestId: 'provider-1',
      usage: { inputTokens: 1, outputTokens: 1 },
    }));

    await runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(executeProvider).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
  });

  it('按 Provider 返回的失败终态结算，但不取消已授权用量', async () => {
    const controlPlane = createControlPlane();
    controlPlane.cancel.mockResolvedValue({ ok: false });
    const executeProvider = vi.fn(async () => ({
      /** 中文：Ollama 失败时保留的空向量降级值。 */
      value: [],
      /** 中文：Provider transport 已执行，但没有可交付向量。 */
      finishReason: 'failed',
    }));

    const result = await runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(result.value).toEqual([]);
    expect(controlPlane.report).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
    expect(controlPlane.cancel).not.toHaveBeenCalled();
    expect(controlPlane.settle).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
  });

  it('Provider 抛出网络异常时按可能出站正式结算', async () => {
    const controlPlane = createControlPlane();
    const providerError = Object.assign(new TypeError('Failed to fetch'), {
      cause: {
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED 127.0.0.1:11434',
      },
    });
    const executeProvider = vi.fn(async () => {
      throw providerError;
    });
    const operationInput = {
      /** 中文：Server 计费操作必须由公共生命周期统一收口。 */
      descriptor,
      controlPlane,
      executeProvider,
    };

    await expect(
      runMeteredOperation(operationInput)
    ).rejects.toBe(providerError);

    expect(controlPlane.report).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
    expect(controlPlane.cancel).not.toHaveBeenCalled();
    expect(controlPlane.settle).toHaveBeenCalledWith(
      expect.objectContaining({
        usageIntentId: 'usage-1',
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
  });

  it('旧 Provider 错误回调不能绕过公共 report/settle 收口', async () => {
    const controlPlane = createControlPlane();
    const providerError = new Error('provider failed');
    const legacyBypassError = new Error('legacy callback bypassed closeout');
    const executeProvider = vi.fn(async () => {
      throw providerError;
    });
    const operationInput = {
      /** 中文：使用 Server 计费描述，确保测试经过 reserve/authorize。 */
      descriptor,
      /** 中文：使用可观测的公共计费控制面替身。 */
      controlPlane,
      /** 中文：模拟 Provider 已进入执行边界后抛出错误。 */
      executeProvider,
    } as Parameters<typeof runMeteredOperation>[0];

    Object.assign(operationInput, {
      /** 中文：模拟历史错误旁路；公共生命周期不得再读取它。 */
      onProviderError: vi.fn(async () => {
        throw legacyBypassError;
      }),
    });

    await expect(runMeteredOperation(operationInput)).rejects.toBe(providerError);
    expect(controlPlane.report).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
    expect(controlPlane.settle).toHaveBeenCalledWith(
      expect.objectContaining({
        finishReason: 'failed',
        failurePhase: 'provider_call',
      })
    );
  });

  it('计费 settle 失败不覆盖已经交付的 Provider 业务结果', async () => {
    const controlPlane = createControlPlane();
    const settleError = new Error('settle failed');
    controlPlane.settle.mockRejectedValueOnce(settleError);
    const executeProvider = vi.fn(async () => ({
      value: 'answer',
      providerRequestId: 'provider-1',
      usage: { inputTokens: 1, outputTokens: 1 },
    }));

    const result = await runMeteredOperation({
      descriptor,
      controlPlane,
      executeProvider,
    });

    expect(result.value).toBe('answer');
    expect(executeProvider).toHaveBeenCalledTimes(1);
    expect(controlPlane.report).toHaveBeenCalledTimes(1);
    expect(controlPlane.settle).toHaveBeenCalledTimes(1);
    expect(controlPlane.cancel).not.toHaveBeenCalled();
  });

  it('Provider 结果观察器失败不改变成功结果或跳过计费收口', async () => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => ({
      /** 中文：测试 Provider 已经成功生成的领域结果。 */
      value: 'answer',
      /** 中文：测试 Provider 原生请求标识。 */
      providerRequestId: 'provider-observer-failed',
      /** 中文：测试 Provider 已返回的真实用量。 */
      usage: { inputTokens: 1, outputTokens: 2 },
    }));
    const onProviderResult = vi
      .fn()
      .mockRejectedValue(new Error('result observer failed'));

    const result = await runMeteredOperation({
      /** 中文：该测试必须经过 Server 公共计费生命周期。 */
      descriptor,
      controlPlane,
      executeProvider,
      /** 中文：模拟 Debug/用量观察器自身故障。 */
      onProviderResult,
    });

    expect(result).toMatchObject({
      value: 'answer',
      providerRequestId: 'provider-observer-failed',
    });
    expect(onProviderResult).toHaveBeenCalledOnce();
    expect(controlPlane.report).toHaveBeenCalledOnce();
    expect(controlPlane.settle).toHaveBeenCalledOnce();
  });

  it('skips server control-plane when descriptor is not server managed', async () => {
    const controlPlane = createControlPlane();
    const executeProvider = vi.fn(async () => ({
      value: 'local result',
      providerRequestId: 'local-provider',
    }));

    const result = await runMeteredOperation({
      descriptor: { ...descriptor, isServerManaged: false },
      controlPlane,
      executeProvider,
    });

    expect(result.value).toBe('local result');
    expect(controlPlane.reserve).not.toHaveBeenCalled();
    expect(controlPlane.authorize).not.toHaveBeenCalled();
    expect(controlPlane.report).not.toHaveBeenCalled();
    expect(controlPlane.settle).not.toHaveBeenCalled();
  });
});
