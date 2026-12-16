import { preloadLogger } from '../../logger';
import type {
  MeteredAuthorizeContext,
  MeteredControlPlane,
  MeteredOperationDescriptor,
  MeteredProviderResult,
} from './meteredOperationDescriptor';
import {
  createMeteredAbortError,
  createMeteredAbortRace,
} from './meteredLifecycleAbort';
import { runMeteredOperation } from './meteredOperationLifecycle';

/** 中文：Provider 长会话向公共生命周期上报的归一化事件。 */
export type MeteredSessionEvent<
  TValue,
  TMetadata extends object = Record<never, never>,
> = {
  /** 中文：当前会话的增量或 Provider 失败阶段。 */
  phase: 'partial' | 'final' | 'failed';
  /** 中文：Provider 已归一化的可选领域增量结果。 */
  value?: TValue;
  /** 中文：Provider 能提供的本次会话用量摘要。 */
  usage?: MeteredProviderResult<TValue>['usage'];
  /** 中文：Provider 原生会话请求标识；缺失时不伪造。 */
  providerRequestId?: string;
  /** 中文：Provider 失败时的稳定错误分类。 */
  errorCode?: string;
  /** 中文：Provider 提供的终止原因。 */
  finishReason?: string;
} & TMetadata;

/** 中文：长会话 Provider 适配器暴露给公共计费层的最小端口。 */
export type MeteredProviderSession<
  TInput,
  TValue,
  TMetadata extends object = Record<never, never>,
> = {
  /** 中文：向同一 Provider 会话发送一个输入片段。 */
  send: (input: TInput) => Promise<void>;
  /** 中文：正常结束会话并返回最终领域结果。 */
  stop: () => Promise<MeteredProviderResult<TValue>>;
  /** 中文：真正中止底层会话；不改变已经发生的计费事实。 */
  cancel: () => Promise<void>;
  /** 中文：订阅 Provider 增量和失败事件，并返回取消订阅函数。 */
  onEvent: (
    listener: (event: MeteredSessionEvent<TValue, TMetadata>) => void
  ) => () => void;
};

/** 中文：公共计费会话句柄；业务只能通过该句柄发送、停止或取消。 */
export type MeteredSessionHandle<
  TInput,
  TValue,
  TMetadata extends object = Record<never, never>,
> = {
  /** 中文：Provider 会话已经完成授权并可以接收输入的就绪 Promise。 */
  ready: Promise<void>;
  /** 中文：向已打开的 Provider 会话发送一个输入片段。 */
  send: (input: TInput) => Promise<void>;
  /** 中文：正常停止并等待 Provider 最终结果；计费收口在公共层后台完成。 */
  stop: () => Promise<MeteredProviderResult<TValue>>;
  /** 中文：真正取消底层会话；已授权后的 report/settle 不阻塞取消返回。 */
  cancel: () => Promise<void>;
  /** 中文：订阅公共会话事件，并在业务销毁时返回取消订阅函数。 */
  onEvent: (
    listener: (event: MeteredSessionEvent<TValue, TMetadata>) => void
  ) => () => void;
};

/** 中文：公共长会话完成后的唯一终态通知。 */
export type MeteredSessionTerminal<TValue> = {
  /** 中文：本次会话最终是成功、失败、取消还是超时。 */
  reason: 'succeeded' | 'failed' | 'cancelled' | 'timeout';
  /** 中文：正常停止或 Provider 可交付失败时保留的最终结果。 */
  result?: MeteredProviderResult<TValue>;
  /** 中文：失败、取消或超时时的错误对象，仅在进程内传递。 */
  error?: unknown;
};

/** 中文：创建公共计费会话所需的 Provider 和控制面依赖。 */
export type MeteredSessionInput<
  TInput,
  TValue,
  TMetadata extends object = Record<never, never>,
> = {
  /** 中文：本次会话的能力和计费描述。 */
  descriptor: MeteredOperationDescriptor;
  /** 中文：Server 会话的公共控制面；本地/BYOK 会话可省略。 */
  controlPlane?: MeteredControlPlane;
  /** 中文：外部取消信号；不会传给 report/settle。 */
  signal?: AbortSignal;
  /** 中文：公共会话最大执行时间，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：授权完成后打开一个具体 Provider Service 会话。 */
  openProviderSession: (context: {
    /** 中文：Server 预留的用量意图标识。 */
    usageIntentId?: string;
    /** 中文：控制面或 Provider 生成的链路追踪标识。 */
    traceId?: string;
    /** 中文：Server 授权后交给 Provider 的凭证上下文。 */
    authorize?: MeteredAuthorizeContext;
    /** 中文：Provider 必须真正使用的公共取消信号。 */
    signal: AbortSignal;
  }) => Promise<MeteredProviderSession<TInput, TValue, TMetadata>>;
  /** 中文：接收已经由 Provider 归一化的公共会话事件。 */
  onEvent?: (event: MeteredSessionEvent<TValue, TMetadata>) => void;
  /** 中文：最终结果进入公共 report/settle 前交给计费适配器更新真实用量。 */
  onProviderResult?: (
    /** 中文：Provider 会话正常停止返回的最终领域结果和用量。 */
    result: MeteredProviderResult<TValue>
  ) => void | Promise<void>;
  /** 中文：Provider 打开或运行失败进入公共计费收口前的只读观察回调。 */
  onProviderFailure?: (context: {
    /** 中文：Provider Adapter 抛出的原始错误。 */
    error: unknown;
    /** 中文：Server 预留返回的请求身份。 */
    reserve: { usageIntentId: string; traceId: string };
    /** 中文：Server 授权返回的 Provider 凭证和绑定。 */
    authorize: MeteredAuthorizeContext;
  }) => void | Promise<void>;
  /** 中文：公共 report/settle 完成后转换 Provider 错误，不负责计费收口。 */
  mapProviderError?: (context: {
    /** 中文：Provider Adapter 抛出的原始错误。 */
    error: unknown;
    /** 中文：Server 预留返回的请求身份。 */
    reserve: { usageIntentId: string; traceId: string };
    /** 中文：Server 授权返回的 Provider 凭证和绑定。 */
    authorize: MeteredAuthorizeContext;
  }) => unknown | Promise<unknown>;
  /** 中文：接收一次已经完成计费收口的会话终态。 */
  onTerminal?: (terminal: MeteredSessionTerminal<TValue>) => void;
};

const createSessionProviderError = <TValue, TMetadata extends object>(
  /** 中文：Provider 失败事件，用于构造不暴露原始协议的应用错误。 */
  event: MeteredSessionEvent<TValue, TMetadata>
): Error & { code?: string } => {
  const error = new Error(
    event.errorCode ?? 'Provider session failed'
  ) as Error & {
    code?: string;
  };
  error.code = event.errorCode;
  return error;
};

/**
 * 创建公共 Server/BYOK 长会话生命周期。
 *
 * Provider 只打开和操作会话；reserve、authorize、report、settle、取消、
 * 超时和重复终态全部由这里统一控制。会话初始化异步进行，因此调用方
 * 可以在 authorize 或 Provider open 尚未返回时立即执行 cancel。
 */
export const runMeteredSession = <
  TInput,
  TValue,
  TMetadata extends object = Record<never, never>,
>(
  /** 中文：本次长会话的计费和 Provider 适配依赖。 */
  input: MeteredSessionInput<TInput, TValue, TMetadata>
): MeteredSessionHandle<TInput, TValue, TMetadata> => {
  const controller = new AbortController();
  let didTimeout = false;
  let terminal = false;
  let terminalReason: 'succeeded' | 'failed' | 'cancelled' | 'timeout' | null =
    null;
  let terminalNotified = false;
  let providerSession: MeteredProviderSession<
    TInput,
    TValue,
    TMetadata
  > | null = null;
  const eventListeners = new Set<
    (event: MeteredSessionEvent<TValue, TMetadata>) => void
  >();
  let providerCancelPromise: Promise<void> | null = null;
  let unsubscribeProviderEvents: (() => void) | null = null;
  let stopPromise: Promise<MeteredProviderResult<TValue>> | null = null;
  let cancelPromise: Promise<void> | null = null;
  let executionFailure: unknown;
  let resolveCompletion: (result: MeteredProviderResult<TValue>) => void = () =>
    undefined;
  let rejectCompletion: (error: unknown) => void = () => undefined;
  let resolveReady: () => void = () => undefined;
  let rejectReady: (error: unknown) => void = () => undefined;
  let readySettled = false;
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = () => {
      if (readySettled) return;
      readySettled = true;
      resolve();
    };
    rejectReady = error => {
      if (readySettled) return;
      readySettled = true;
      reject(error);
    };
  });
  // 中文：即使调用方直接取消而不等待 ready，也必须消费初始化失败。
  void ready.catch(() => undefined);

  const completion = new Promise<MeteredProviderResult<TValue>>(
    (resolve, reject) => {
      resolveCompletion = resolve;
      rejectCompletion = reject;
    }
  );
  // 中文：取消、Provider 失败和超时都会让底层完成 Promise 拒绝，必须消费迟到拒绝。
  void completion.catch(() => undefined);

  const createAbortError = () =>
    createMeteredAbortError({
      timedOut: didTimeout,
      timeoutMs: input.timeoutMs,
    });

  const notifyTerminal = (
    terminalInput: MeteredSessionTerminal<TValue>
  ): void => {
    if (terminalNotified) {
      return;
    }
    terminalNotified = true;
    try {
      input.onTerminal?.(terminalInput);
    } catch {
      // 中文：终态观察器异常不能影响 Provider 和计费结果。
    }
  };

  const notifyProviderResult = async (
    /** 中文：Provider 会话正常停止返回的最终结果。 */
    result: MeteredProviderResult<TValue>
  ): Promise<void> => {
    try {
      await input.onProviderResult?.(result);
    } catch (error) {
      // 中文：用量观察器异常不能阻断已授权请求的 report/settle 收口。
      preloadLogger.warn(
        '[ai] metered session provider result observer failed',
        {
          error: error instanceof Error ? error.message : String(error),
        }
      );
    }
  };

  const cancelProviderOnce = async (): Promise<void> => {
    if (providerCancelPromise) {
      return providerCancelPromise;
    }
    const currentProviderSession = providerSession;
    if (!currentProviderSession) {
      return;
    }
    providerCancelPromise = Promise.resolve()
      .then(() => currentProviderSession.cancel())
      .catch(error => {
        // 中文：底层取消失败不能回滚已授权用量，继续完成公共结算。
        preloadLogger.warn('[ai] metered session provider cancel failed', {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    return providerCancelPromise;
  };

  const onProviderEvent = (
    /** 中文：Provider 已归一化的会话事件，扩展元数据只负责透传。 */
    event: MeteredSessionEvent<TValue, TMetadata>
  ): void => {
    if (terminal) {
      return;
    }
    try {
      input.onEvent?.(event);
    } catch {
      // 中文：业务观察器异常不能阻断 Provider 会话的计费和资源收口。
    }
    for (const listener of eventListeners) {
      try {
        listener(event);
      } catch {
        // 中文：单个订阅者异常不能影响其他订阅者和公共生命周期。
      }
    }
    if (event.phase !== 'failed') {
      return;
    }
    terminal = true;
    terminalReason = 'failed';
    void cancelProviderOnce();
    rejectCompletion(createSessionProviderError(event));
  };

  const openProviderSession = async (context: {
    usageIntentId?: string;
    traceId?: string;
    authorize?: MeteredAuthorizeContext;
  }): Promise<MeteredProviderResult<TValue>> => {
    let providerOpenPromise: Promise<
      MeteredProviderSession<TInput, TValue, TMetadata>
    > | null = null;
    if (controller.signal.aborted) {
      throw createAbortError();
    }
    providerOpenPromise = Promise.resolve().then(() =>
      input.openProviderSession({
        ...context,
        /** 中文：公共计费层创建的取消信号贯穿 Provider 会话。 */
        signal: controller.signal,
      })
    );
    const openAbortRace = createMeteredAbortRace({
      signal: controller.signal,
      isTimedOut: () => didTimeout,
      timeoutMs: input.timeoutMs,
    });
    let openedSession: MeteredProviderSession<TInput, TValue, TMetadata>;
    try {
      openedSession = await (openAbortRace
        ? Promise.race([providerOpenPromise, openAbortRace.promise])
        : providerOpenPromise);
    } catch (error) {
      if (controller.signal.aborted && providerOpenPromise) {
        // 中文：打开竞速被取消后，迟到的 Provider 会话仍必须真正关闭。
        void providerOpenPromise
          .then(lateSession => lateSession.cancel())
          .catch(cancelError => {
            preloadLogger.warn(
              '[ai] metered session late provider open cancel failed',
              {
                error:
                  cancelError instanceof Error
                    ? cancelError.message
                    : String(cancelError),
              }
            );
          });
      }
      throw error;
    } finally {
      openAbortRace?.dispose();
    }
    providerSession = openedSession;
    unsubscribeProviderEvents = openedSession.onEvent(onProviderEvent);
    if (controller.signal.aborted || terminal) {
      await cancelProviderOnce();
      throw createAbortError();
    }
    resolveReady();
    return await completion;
  };

  const onAbort = () => {
    if (terminal) {
      return;
    }
    terminal = true;
    terminalReason = didTimeout ? 'timeout' : 'cancelled';
    rejectReady(createAbortError());
    rejectCompletion(createAbortError());
    void cancelProviderOnce();
  };
  controller.signal.addEventListener('abort', onAbort, { once: true });

  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  if (
    typeof input.timeoutMs === 'number' &&
    Number.isFinite(input.timeoutMs) &&
    input.timeoutMs > 0
  ) {
    timeoutId = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, input.timeoutMs);
  }
  const onExternalAbort = () => controller.abort();
  if (input.signal) {
    if (input.signal.aborted) {
      controller.abort();
    } else {
      input.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let disposed = false;
  const dispose = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    input.signal?.removeEventListener('abort', onExternalAbort);
    controller.signal.removeEventListener('abort', onAbort);
    unsubscribeProviderEvents?.();
    unsubscribeProviderEvents = null;
  };

  const executionPromise = runMeteredOperation({
    descriptor: input.descriptor,
    controlPlane: input.controlPlane,
    signal: controller.signal,
    isTimedOut: () => didTimeout,
    timeoutMs: input.timeoutMs,
    executeProvider: openProviderSession,
    onProviderFailure: input.onProviderFailure,
    mapProviderError: input.mapProviderError,
  });
  // 中文：公共会话通过 handle 的 ready/stop/cancel 观察执行结果；这里消费无人观察的迟到拒绝。
  void executionPromise.catch(() => undefined);
  void executionPromise
    .then(
      result => {
        resolveReady();
        notifyTerminal({
          reason:
            terminalReason === 'failed' ||
            terminalReason === 'cancelled' ||
            terminalReason === 'timeout'
              ? terminalReason
              : 'succeeded',
          result,
        });
      },
      error => {
        // 中文：控制面或 Provider 初始化失败也必须结束 ready，不能让页面永久等待。
        executionFailure = error;
        rejectReady(error);
        notifyTerminal({
          reason:
            terminalReason === 'cancelled' || terminalReason === 'timeout'
              ? terminalReason
              : 'failed',
          error,
        });
      }
    )
    .catch(() => undefined)
    .finally(dispose);

  const waitForExecutionCompletion = async (): Promise<void> => {
    if (!input.descriptor.isServerManaged) {
      return;
    }
    // 中文：Server 只等待 Provider/公共执行终态，不等待后台计费 report/settle。
    await executionPromise.catch(() => undefined);
  };

  return {
    ready,
    send: async (value: TInput) => {
      if (terminal || controller.signal.aborted) {
        throw createAbortError();
      }
      await ready;
      if (terminal || controller.signal.aborted || !providerSession) {
        throw createAbortError();
      }
      await providerSession.send(value);
    },
    stop: () => {
      if (stopPromise) {
        return stopPromise;
      }
      stopPromise = (async () => {
        await ready;
        if (cancelPromise || terminal || !providerSession) {
          throw createAbortError();
        }
        const currentProviderSession = providerSession;
        try {
          const result = await currentProviderSession.stop();
          await notifyProviderResult(result);
          terminal = true;
          terminalReason =
            result.finishReason === 'failed'
              ? 'failed'
              : result.finishReason === 'timeout'
                ? 'timeout'
                : result.finishReason === 'cancelled'
                  ? 'cancelled'
                  : 'succeeded';
          resolveCompletion(result);
          const finalResult = await executionPromise;
          dispose();
          return finalResult;
        } catch (error) {
          terminal = true;
          terminalReason = 'failed';
          await cancelProviderOnce();
          rejectCompletion(error);
          await executionPromise.catch(() => undefined);
          dispose();
          // 中文：Provider stop 失败可能经过公共错误映射，优先交付收口后的错误。
          throw executionFailure ?? error;
        }
      })();
      return stopPromise;
    },
    cancel: () => {
      if (cancelPromise) {
        return cancelPromise;
      }
      cancelPromise = (async () => {
        if (!terminal) {
          controller.abort();
        }
        await cancelProviderOnce();
        await waitForExecutionCompletion();
        dispose();
      })();
      return cancelPromise;
    },
    onEvent: listener => {
      eventListeners.add(listener);
      return () => eventListeners.delete(listener);
    },
  };
};
