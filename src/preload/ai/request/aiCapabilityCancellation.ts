import type { AiRequestTimingPolicy, AiTimeoutPhase } from 'lib/ai/types';

/** 中文：公共 AI 能力请求的取消、超时和 Provider Promise 竞速控制器。 */
export type AiCapabilityCancellation = {
  /** 中文：交给 Provider Adapter 的统一中止信号。 */
  signal?: AbortSignal;
  /** 中文：超时触发后用于区分 timeout 与普通取消。 */
  timedOut: () => boolean;
  /** 中文：返回最近一次公共超时所属阶段，供错误和计费审计使用。 */
  timeoutPhase: () => AiTimeoutPhase | undefined;
  /** 中文：通知一次有效 Provider 活动，流式请求据此切换或重置 idle 计时。 */
  notifyActivity: () => void;
  /** 中文：在 Provider 尚未启动时构造当前公共取消/超时错误。 */
  createAbortError: () => Error;
  /** 中文：让 Provider Promise 与取消/超时信号竞争，避免忽略 signal 时永久等待。 */
  race: <TValue>(promise: Promise<TValue>) => Promise<TValue>;
  /** 中文：清理定时器和外部取消监听。 */
  dispose: () => void;
};

/** 中文：创建取消控制器所需的公共计时和外部取消输入。 */
export type AiCapabilityCancellationInput = {
  /** 中文：调用方主动取消当前能力请求的信号。 */
  signal?: AbortSignal;
  /** 中文：兼容旧调用方的总超时预算，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：请求开始时冻结的等待或流式阶段计时策略。 */
  timingPolicy?: AiRequestTimingPolicy;
};

const createAbortError = (input: {
  /** 中文：是否由公共超时触发。 */
  timedOut: boolean;
  /** 中文：公共超时预算，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：公共超时所属阶段。 */
  timeoutPhase?: AiTimeoutPhase;
  /** 中文：从公共计时开始到超时的实际耗时。 */
  elapsedMs?: number;
}): Error => {
  const error = new DOMException(
    input.timedOut ? 'AI capability timed out' : 'AI capability cancelled',
    'AbortError'
  ) as Error & {
    __aiTimeout?: boolean;
    timeoutMs?: number;
    timeoutPhase?: AiTimeoutPhase;
    elapsedMs?: number;
  };
  if (input.timedOut) {
    error.__aiTimeout = true;
    if (typeof input.timeoutMs === 'number') {
      error.timeoutMs = input.timeoutMs;
    }
    if (input.timeoutPhase) {
      error.timeoutPhase = input.timeoutPhase;
    }
    if (typeof input.elapsedMs === 'number') {
      error.elapsedMs = input.elapsedMs;
    }
  }
  return error;
};

const normalizeTimeout = (value: number | undefined): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : undefined;

/** 中文：为任意 AI 能力创建唯一的取消、超时和 Provider 竞速控制器。 */
export const createAiCapabilityCancellation = (
  /** 中文：本次能力请求的外部取消信号和冻结计时策略。 */
  input: AiCapabilityCancellationInput
): AiCapabilityCancellation => {
  const policy = input.timingPolicy;
  const legacyTotalTimeoutMs = normalizeTimeout(input.timeoutMs);
  const totalTimeoutMs = normalizeTimeout(
    policy?.totalTimeoutMs ?? legacyTotalTimeoutMs
  );
  const firstActivityTimeoutMs = normalizeTimeout(
    policy?.firstActivityTimeoutMs ?? totalTimeoutMs
  );
  const idleTimeoutMs = normalizeTimeout(
    policy?.idleTimeoutMs ?? totalTimeoutMs
  );
  const hardDeadlineMs = normalizeTimeout(policy?.hardDeadlineMs);
  const hasTimeout =
    policy?.mode === 'wait'
      ? totalTimeoutMs !== undefined
      : policy?.mode === 'stream'
        ? firstActivityTimeoutMs !== undefined ||
          idleTimeoutMs !== undefined ||
          hardDeadlineMs !== undefined
        : legacyTotalTimeoutMs !== undefined;
  if (!input.signal && !hasTimeout) {
    return {
      timedOut: () => false,
      timeoutPhase: () => undefined,
      notifyActivity: () => undefined,
      createAbortError: () =>
        createAbortError({ timedOut: false, timeoutMs: legacyTotalTimeoutMs }),
      race: promise => promise,
      dispose: () => undefined,
    };
  }

  const controller = new AbortController();
  let didTimeout = false;
  let timeoutStage: AiTimeoutPhase | undefined;
  const startedAt = Date.now();
  let totalTimeoutId: ReturnType<typeof setTimeout> | undefined;
  let firstActivityTimeoutId: ReturnType<typeof setTimeout> | undefined;
  let idleTimeoutId: ReturnType<typeof setTimeout> | undefined;
  let hardDeadlineId: ReturnType<typeof setTimeout> | undefined;
  let hasReceivedFirstActivity = false;

  const clearTimers = () => {
    if (totalTimeoutId !== undefined) {
      clearTimeout(totalTimeoutId);
      totalTimeoutId = undefined;
    }
    if (firstActivityTimeoutId !== undefined) {
      clearTimeout(firstActivityTimeoutId);
      firstActivityTimeoutId = undefined;
    }
    if (idleTimeoutId !== undefined) {
      clearTimeout(idleTimeoutId);
      idleTimeoutId = undefined;
    }
    if (hardDeadlineId !== undefined) {
      clearTimeout(hardDeadlineId);
      hardDeadlineId = undefined;
    }
  };

  const triggerTimeout = (phase: AiTimeoutPhase, timeoutMs: number): void => {
    if (controller.signal.aborted) {
      return;
    }
    didTimeout = true;
    timeoutStage = phase;
    currentTimeoutMs = timeoutMs;
    clearTimers();
    // 中文：只中止本次公共控制器，不改变外部请求记录的所有权。
    controller.abort();
  };

  let currentTimeoutMs: number | undefined;
  const resolveTimeoutMs = (): number | undefined => currentTimeoutMs;
  const createCurrentAbortError = () =>
    createAbortError({
      timedOut: didTimeout,
      timeoutMs: resolveTimeoutMs() ?? legacyTotalTimeoutMs,
      timeoutPhase: timeoutStage,
      elapsedMs: didTimeout ? Math.max(0, Date.now() - startedAt) : undefined,
    });

  const onExternalAbort = () => controller.abort();
  if (input.signal) {
    if (input.signal.aborted) {
      controller.abort();
    } else {
      input.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  if (policy?.mode === 'wait' && totalTimeoutMs !== undefined) {
    totalTimeoutId = setTimeout(
      () => triggerTimeout('total', totalTimeoutMs),
      totalTimeoutMs
    );
  } else if (!policy && legacyTotalTimeoutMs !== undefined) {
    totalTimeoutId = setTimeout(
      () => triggerTimeout('total', legacyTotalTimeoutMs),
      legacyTotalTimeoutMs
    );
  } else if (policy?.mode === 'stream') {
    if (firstActivityTimeoutMs !== undefined) {
      firstActivityTimeoutId = setTimeout(
        () => triggerTimeout('first_token', firstActivityTimeoutMs),
        firstActivityTimeoutMs
      );
    }
    if (hardDeadlineMs !== undefined) {
      hardDeadlineId = setTimeout(
        () => triggerTimeout('hard_deadline', hardDeadlineMs),
        hardDeadlineMs
      );
    }
  }

  let rejectAbort: ((error: Error) => void) | null = null;
  const abortPromise = new Promise<never>((_, reject) => {
    rejectAbort = reject;
  });
  // 中文：即使 Provider 提前完成，取消 Promise 的拒绝也必须被消费，避免全局未处理拒绝。
  void abortPromise.catch(() => undefined);
  const onAbort = () => {
    rejectAbort?.(
      createAbortError({
        timedOut: didTimeout,
        timeoutMs: resolveTimeoutMs() ?? legacyTotalTimeoutMs,
        timeoutPhase: timeoutStage,
        elapsedMs: didTimeout ? Math.max(0, Date.now() - startedAt) : undefined,
      })
    );
  };
  controller.signal.addEventListener('abort', onAbort, { once: true });
  if (controller.signal.aborted) {
    onAbort();
  }

  return {
    signal: controller.signal,
    timedOut: () => didTimeout,
    timeoutPhase: () => timeoutStage,
    notifyActivity: () => {
      if (policy?.mode !== 'stream' || controller.signal.aborted) {
        return;
      }
      if (!hasReceivedFirstActivity) {
        hasReceivedFirstActivity = true;
        if (firstActivityTimeoutId !== undefined) {
          clearTimeout(firstActivityTimeoutId);
          firstActivityTimeoutId = undefined;
        }
      }
      if (idleTimeoutMs !== undefined) {
        if (idleTimeoutId !== undefined) {
          clearTimeout(idleTimeoutId);
        }
        idleTimeoutId = setTimeout(
          () => triggerTimeout('idle', idleTimeoutMs),
          idleTimeoutMs
        );
      }
    },
    createAbortError: createCurrentAbortError,
    race: <TValue>(promise: Promise<TValue>): Promise<TValue> =>
      Promise.race([promise, abortPromise]),
    dispose: () => {
      clearTimers();
      input.signal?.removeEventListener('abort', onExternalAbort);
      controller.signal.removeEventListener('abort', onAbort);
    },
  };
};
