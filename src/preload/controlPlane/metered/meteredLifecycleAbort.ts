/** 中文：公共计费请求取消或超时后交付给调用方的标准错误。 */
export const createMeteredAbortError = (input: {
  /** 中文：是否由公共执行预算耗尽触发。 */
  timedOut: boolean;
  /** 中文：公共执行预算，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：公共生命周期最近触发的超时阶段。 */
  timeoutPhase?: string;
}): Error => {
  const error = new DOMException(
    input.timedOut ? 'AI capability timed out' : 'AI capability cancelled',
    'AbortError'
  ) as Error & {
    __aiTimeout?: boolean;
    timeoutMs?: number;
    timeoutPhase?: string;
  };
  if (input.timedOut) {
    error.__aiTimeout = true;
    if (typeof input.timeoutMs === 'number') {
      error.timeoutMs = input.timeoutMs;
    }
    if (input.timeoutPhase) {
      error.timeoutPhase = input.timeoutPhase;
    }
  }
  return error;
};

/** 中文：与取消信号竞速的 Promise 及其监听器清理函数。 */
export type MeteredAbortRace = {
  /** 中文：取消或超时时拒绝的竞速 Promise。 */
  promise: Promise<never>;
  /** 中文：移除取消监听，避免生命周期结束后保留引用。 */
  dispose: () => void;
};

/** 中文：为可能迟到的控制面或 Provider 操作创建可清理的取消竞速。 */
export const createMeteredAbortRace = (input: {
  /** 中文：本次能力请求的公共取消信号。 */
  signal?: AbortSignal;
  /** 中文：判断当前 Abort 是否由超时预算触发。 */
  isTimedOut?: () => boolean;
  /** 中文：公共执行预算，单位为毫秒。 */
  timeoutMs?: number;
  /** 中文：公共生命周期最近触发的超时阶段。 */
  timeoutPhase?: () => string | undefined;
}): MeteredAbortRace | null => {
  if (!input.signal) {
    return null;
  }
  let rejectOnAbort: ((error: Error) => void) | undefined;
  const promise = new Promise<never>((_, reject) => {
    rejectOnAbort = reject;
  });
  const onAbort = () => {
    rejectOnAbort?.(
      createMeteredAbortError({
        timedOut: input.isTimedOut?.() ?? false,
        timeoutMs: input.timeoutMs,
        timeoutPhase: input.timeoutPhase?.(),
      })
    );
  };
  input.signal.addEventListener('abort', onAbort, { once: true });
  if (input.signal.aborted) {
    onAbort();
  }
  // 中文：后台控制面 Promise 仍需被消费，避免取消竞速后出现未处理拒绝。
  void promise.catch(() => undefined);
  return {
    promise,
    dispose: () => input.signal?.removeEventListener('abort', onAbort),
  };
};
