import { preloadLogger } from '../../logger';
// Runs the fixed reserve/authorize/provider/report/settle lifecycle.
import type {
  MeteredAuthorizeContext,
  MeteredCancelReason,
  MeteredCloseoutResult,
  MeteredControlPlane,
  MeteredFinishReason,
  MeteredOperationDescriptor,
  MeteredProviderResult,
} from './meteredOperationDescriptor';
import {
  createMeteredAbortError,
  createMeteredAbortRace,
} from './meteredLifecycleAbort';

const logMeteredCloseoutFailure = (input: {
  /** 中文：report、settle 或 cancel 的公共收口阶段。 */
  phase: 'report' | 'settle' | 'cancel';
  /** 中文：本次计费意图标识，用于关联日志和后台对账。 */
  usageIntentId: string;
  /** 中文：公共控制面返回的失败结果。 */
  result: MeteredCloseoutResult;
}): void => {
  if (input.result.ok) {
    return;
  }
  preloadLogger.error(`[ai] metered ${input.phase} rejected`, {
    usageIntentId: input.usageIntentId,
    deferred: input.result.deferred ?? false,
    errorCode: input.result.error?.code,
    errorReason: input.result.error?.reason,
    errorMessage: input.result.error?.message,
  });
};

const settleFailedFallback = async (input: {
  controlPlane: MeteredControlPlane;
  descriptor: MeteredOperationDescriptor;
  usageIntentId: string;
  failurePhase?: 'control_plane' | 'provider_call';
}): Promise<void> => {
  let cancel: MeteredCloseoutResult;
  try {
    cancel = await input.controlPlane.cancel({
      descriptor: input.descriptor,
      usageIntentId: input.usageIntentId,
    });
  } catch {
    // 中文：cancel 网络异常不能阻断后续 settle；必须继续尝试完成计费收口。
    cancel = { ok: false };
  }
  logMeteredCloseoutFailure({
    phase: 'cancel',
    usageIntentId: input.usageIntentId,
    result: cancel,
  });
  if (!cancel.ok && !cancel.deferred) {
    const settle = await input.controlPlane.settle({
      descriptor: input.descriptor,
      usageIntentId: input.usageIntentId,
      finishReason: 'failed',
      failurePhase: input.failurePhase,
    });
    logMeteredCloseoutFailure({
      phase: 'settle',
      usageIntentId: input.usageIntentId,
      result: settle,
    });
  }
};

type ReportAndSettleMeteredOutcomeInput = {
  /** 中文：本次能力请求的公共计费控制面。 */
  controlPlane: MeteredControlPlane;
  /** 中文：本次能力请求的计费与 Provider 描述。 */
  descriptor: MeteredOperationDescriptor;
  /** 中文：已预留并授权的用量意图标识。 */
  usageIntentId: string;
  /** 中文：控制面签发的 Provider 授权上下文。 */
  authorize: MeteredAuthorizeContext;
  /** 中文：Provider 原生请求标识；缺失时不伪造。 */
  providerRequestId?: string;
  /** 中文：Provider 的实际完成终态。 */
  finishReason: MeteredFinishReason;
  /** 中文：失败发生在控制面还是 Provider 调用阶段。 */
  failurePhase?: 'control_plane' | 'provider_call';
  /** 中文：取消或超时时传递给控制面审计的业务原因。 */
  cancelReason?: MeteredCancelReason;
  /** 中文：报告之后必须执行的结算或失败回收动作。 */
  settle: () => Promise<MeteredCloseoutResult>;
};

const reportAndSettleMeteredOutcome = async (
  /** 中文：已经具备 Provider 终态、需要完成的公共计费收口。 */
  input: ReportAndSettleMeteredOutcomeInput
): Promise<void> => {
  let firstError: unknown;
  try {
    const report = await input.controlPlane.report({
      descriptor: input.descriptor,
      usageIntentId: input.usageIntentId,
      authorize: input.authorize,
      providerRequestId: input.providerRequestId,
      finishReason: input.finishReason,
      failurePhase: input.failurePhase,
      cancelReason: input.cancelReason,
    });
    logMeteredCloseoutFailure({
      phase: 'report',
      usageIntentId: input.usageIntentId,
      result: report,
    });
  } catch (error) {
    firstError = error;
    // 中文：报告异常不能阻断后续 settle；否则已授权用量会停在未收口状态。
    preloadLogger.error('[ai] metered report threw', {
      usageIntentId: input.usageIntentId,
      finishReason: input.finishReason,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const settle = await input.settle();
    logMeteredCloseoutFailure({
      phase: 'settle',
      usageIntentId: input.usageIntentId,
      result: settle,
    });
  } catch (error) {
    firstError ??= error;
    // 中文：即使报告失败，也记录结算失败并让调用方决定用户侧终态。
    preloadLogger.error('[ai] metered settle threw', {
      usageIntentId: input.usageIntentId,
      finishReason: input.finishReason,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  if (firstError !== undefined) {
    throw firstError;
  }
};

const scheduleMeteredCloseout = (
  /** 中文：已经具备 Provider 终态、需要后台完成的公共计费收口。 */
  input: ReportAndSettleMeteredOutcomeInput
): void => {
  void reportAndSettleMeteredOutcome(input).catch(error => {
    // 中文：后台收口失败不覆盖业务结果，由 Outbox/服务端 sweep 继续补偿。
    preloadLogger.error('[ai] metered closeout failed', {
      usageIntentId: input.usageIntentId,
      finishReason: input.finishReason,
      error: error instanceof Error ? error.message : String(error),
    });
  });
};

const isAbortError = (error: unknown): boolean =>
  error instanceof Error && error.name === 'AbortError';

const resolveProviderFinishReason = (
  /** 中文：Provider 返回的完成原因；未知原因仍按成功传输处理。 */
  finishReason: string | undefined
): MeteredFinishReason => {
  if (
    finishReason === 'failed' ||
    finishReason === 'timeout' ||
    finishReason === 'cancelled'
  ) {
    return finishReason;
  }
  return 'succeeded';
};

const resolveCancelReason = (
  /** 中文：公共层已判定的请求终态。 */
  finishReason: MeteredFinishReason
): MeteredCancelReason | undefined => {
  if (finishReason === 'cancelled') {
    return 'user_interrupt';
  }
  if (finishReason === 'timeout') {
    return 'timeout';
  }
  return undefined;
};

/**
 * 执行一次性能力请求的公共计费生命周期。
 *
 * 单次 operation 负责 reserve、authorize、Provider 调用以及 report/settle；
 * 不持有长连接 Session 状态，长会话由 MeteredSession 生命周期管理。
 */
export const runMeteredOperation = async <TValue>(input: {
  /** 中文：Server 请求的计费描述；BYOK/local 可以省略并走直连分支。 */
  descriptor?: MeteredOperationDescriptor;
  /** 中文：Server 计费控制面；Server 请求必须提供。 */
  controlPlane?: MeteredControlPlane;
  /** 中文：取消 reserve/authorize 和 Provider；报告、结算不会继承该信号。 */
  signal?: AbortSignal;
  /** 中文：区分公共超时与用户主动取消。 */
  isTimedOut?: () => boolean;
  /** 中文：公共超时预算，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：读取公共生命周期最近触发的超时阶段。 */
  timeoutPhase?: () => string | undefined;
  /** 中文：执行当前冻结路由对应的 Provider 请求。 */
  executeProvider: (context: {
    /** 中文：Server 预留的用量意图标识。 */
    usageIntentId?: string;
    /** 中文：控制面或 Provider 生成的链路追踪标识。 */
    traceId?: string;
    /** 中文：Server 授权后交给 Provider 的凭证上下文。 */
    authorize?: MeteredAuthorizeContext;
  }) => Promise<MeteredProviderResult<TValue>>;
  /** 中文：Provider 结果在返回或进入 report/settle 前完成的异步观察器。 */
  onProviderResult?: (
    /** 中文：Provider 已归一化的最终结果和实际用量。 */
    result: MeteredProviderResult<TValue>
  ) => void | Promise<void>;
  /** 中文：Provider 失败进入公共计费收口前的只读观察回调。 */
  onProviderFailure?: (context: {
    /** 中文：Provider Adapter 抛出的原始错误。 */
    error: unknown;
    /** 中文：Server 预留返回的请求身份。 */
    reserve: { usageIntentId: string; traceId: string };
    /** 中文：Server 授权返回的 Provider 凭证和绑定。 */
    authorize: MeteredAuthorizeContext;
  }) => void | Promise<void>;
  /** 中文：公共 report/settle 完成后把 Provider 错误转换为能力域错误。 */
  mapProviderError?: (context: {
    /** 中文：Provider Adapter 抛出的原始错误。 */
    error: unknown;
    /** 中文：Server 预留返回的请求身份。 */
    reserve: { usageIntentId: string; traceId: string };
    /** 中文：Server 授权返回的 Provider 凭证和绑定。 */
    authorize: MeteredAuthorizeContext;
  }) => unknown | Promise<unknown>;
}): Promise<MeteredProviderResult<TValue>> => {
  const { descriptor, executeProvider } = input;
  const notifyProviderResult = async (
    /** 中文：等待结果观察器完成，但观察器异常不能改变 Provider 结果。 */
    providerResult: MeteredProviderResult<TValue>
  ): Promise<void> => {
    try {
      await input.onProviderResult?.(providerResult);
    } catch (error) {
      // 中文：用量/Debug 观察器故障不能伪造 Provider 失败或跳过结算。
      preloadLogger.warn('[ai] metered provider result observer failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };
  if (!descriptor || !descriptor.isServerManaged) {
    const providerResult = await executeProvider({});
    await notifyProviderResult(providerResult);
    return providerResult;
  }
  const controlPlane = input.controlPlane;
  if (!controlPlane) {
    throw new Error(
      `Missing control plane for server-managed ${descriptor.domain} operation`
    );
  }

  const createAbortError = () =>
    createMeteredAbortError({
      timedOut: input.isTimedOut?.() ?? false,
      timeoutMs: input.timeoutMs,
      timeoutPhase: input.timeoutPhase?.(),
    });
  const isCancelled = () => input.signal?.aborted === true;
  const throwIfCancelled = () => {
    if (isCancelled()) {
      throw createAbortError();
    }
  };
  throwIfCancelled();

  const abortRace = createMeteredAbortRace({
    signal: input.signal,
    isTimedOut: input.isTimedOut,
    timeoutMs: input.timeoutMs,
    timeoutPhase: input.timeoutPhase,
  });
  const raceControlPlane = <TResult>(promise: Promise<TResult>) =>
    abortRace ? Promise.race([promise, abortRace.promise]) : promise;

  const reservePromise = input.signal
    ? controlPlane.reserve(descriptor, { signal: input.signal })
    : controlPlane.reserve(descriptor);
  let reserve: { usageIntentId: string; traceId: string };
  try {
    reserve = await raceControlPlane(reservePromise);
  } catch (error) {
    abortRace?.dispose();
    if (isCancelled()) {
      // 中文：若 reserve 响应迟到，收到 usage intent 后仍回收，绝不继续调用 Provider。
      void reservePromise
        .then(lateReserve =>
          settleFailedFallback({
            controlPlane,
            descriptor,
            usageIntentId: lateReserve.usageIntentId,
            failurePhase: 'control_plane',
          })
        )
        .catch(() => undefined);
      throw createAbortError();
    }
    throw error;
  }
  if (isCancelled()) {
    abortRace?.dispose();
    await settleFailedFallback({
      controlPlane,
      descriptor,
      usageIntentId: reserve.usageIntentId,
      failurePhase: 'control_plane',
    });
    throw createAbortError();
  }
  let authorize: MeteredAuthorizeContext;

  const authorizePromise = controlPlane.authorize(
    input.signal
      ? {
          descriptor,
          usageIntentId: reserve.usageIntentId,
          signal: input.signal,
        }
      : {
          descriptor,
          usageIntentId: reserve.usageIntentId,
        }
  );
  try {
    authorize = await raceControlPlane(authorizePromise);
  } catch (error) {
    abortRace?.dispose();
    if (isCancelled()) {
      // 中文：授权响应迟到时只回收已预留意图，不启动 Provider 出站请求。
      void authorizePromise
        .then(
          () =>
            settleFailedFallback({
              controlPlane,
              descriptor,
              usageIntentId: reserve.usageIntentId,
              failurePhase: 'control_plane',
            }),
          () =>
            settleFailedFallback({
              controlPlane,
              descriptor,
              usageIntentId: reserve.usageIntentId,
              failurePhase: 'control_plane',
            })
        )
        .catch(() => undefined);
      throw createAbortError();
    }
    await settleFailedFallback({
      controlPlane,
      descriptor,
      usageIntentId: reserve.usageIntentId,
      failurePhase: 'control_plane',
    });
    throw error;
  }
  abortRace?.dispose();
  if (isCancelled()) {
    await settleFailedFallback({
      controlPlane,
      descriptor,
      usageIntentId: reserve.usageIntentId,
      failurePhase: 'control_plane',
    });
    throw createAbortError();
  }

  let providerResult: MeteredProviderResult<TValue>;
  try {
    providerResult = await executeProvider({
      usageIntentId: reserve.usageIntentId,
      traceId: reserve.traceId,
      authorize,
    });
    await notifyProviderResult(providerResult);
  } catch (error) {
    try {
      await input.onProviderFailure?.({ error, reserve, authorize });
    } catch (observerError) {
      // 中文：Provider 失败观察器不能阻断公共计费收口或改变真实错误。
      preloadLogger.warn('[ai] metered provider failure observer failed', {
        error:
          observerError instanceof Error
            ? observerError.message
            : String(observerError),
      });
    }
    const finishReason: MeteredFinishReason =
      input.isTimedOut?.() === true
        ? 'timeout'
        : isAbortError(error)
          ? 'cancelled'
          : 'failed';
    const cancelReason = resolveCancelReason(finishReason);
    scheduleMeteredCloseout({
      controlPlane,
      descriptor,
      usageIntentId: reserve.usageIntentId,
      authorize,
      finishReason,
      ...(cancelReason ? { cancelReason } : {}),
      failurePhase: 'provider_call',
      settle: () =>
        controlPlane.settle({
          descriptor,
          usageIntentId: reserve.usageIntentId,
          finishReason,
          ...(cancelReason ? { cancelReason } : {}),
          /** 中文：Provider 已进入执行边界，失败也不能回收为“未出站”。 */
          failurePhase: 'provider_call',
        }),
    });
    const providerError = error;
    if (!input.mapProviderError) {
      throw providerError;
    }
    let mappedError: unknown;
    try {
      mappedError = await input.mapProviderError({
        error,
        reserve,
        authorize,
      });
    } catch (mappingError) {
      // 中文：错误映射异常不能掩盖 Provider 原始错误，公共计费已经先完成。
      preloadLogger.warn('[ai] metered provider error mapping failed', {
        error:
          mappingError instanceof Error
            ? mappingError.message
            : String(mappingError),
      });
      throw providerError;
    }
    throw mappedError === undefined ? providerError : mappedError;
  }

  const finishReason = resolveProviderFinishReason(providerResult.finishReason);
  const cancelReason = resolveCancelReason(finishReason);
  scheduleMeteredCloseout({
    controlPlane,
    descriptor,
    usageIntentId: reserve.usageIntentId,
    authorize,
    providerRequestId: providerResult.providerRequestId,
    finishReason,
    ...(cancelReason ? { cancelReason } : {}),
    ...(finishReason === 'failed'
      ? { failurePhase: 'provider_call' as const }
      : {}),
    settle: () =>
      controlPlane.settle({
        descriptor,
        usageIntentId: reserve.usageIntentId,
        providerRequestId: providerResult.providerRequestId,
        finishReason,
        ...(cancelReason ? { cancelReason } : {}),
        /** 中文：Provider 已进入执行边界，所有终态都只做正式结算。 */
        ...(finishReason === 'failed'
          ? { failurePhase: 'provider_call' as const }
          : {}),
      }),
  });
  return providerResult;
};
