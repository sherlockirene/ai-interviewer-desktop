/** 中文：共享 STT 执行结果观察逻辑，不负责 Provider 调用或计费。 */

/** 中文：接收已归一化 Provider 结果的公共观察器。 */
export type SttProviderResultObserver<TResult> = (
  /** 中文：Provider 已归一化的最终结果和实际用量。 */
  result: TResult
) => void | Promise<void>;

/**
 * 中文：组合 Server 用量观察器和公共 Debug 观察器。
 *
 * 两个观察器都必须获得同一份结果；其中一个失败不能阻断另一个，
 * 外层公共生命周期会记录观察器异常并继续完成结果交付和计费收口。
 */
export const composeProviderResultObservers = <TResult>(
  /** 中文：Server 计费适配器，用于在结算前写入真实用量。 */
  serverObserver?: SttProviderResultObserver<TResult>,
  /** 中文：公共 Debug/telemetry 观察器，不参与 Provider 选择。 */
  publicObserver?: SttProviderResultObserver<TResult>
): SttProviderResultObserver<TResult> | undefined => {
  if (!serverObserver && !publicObserver) {
    return undefined;
  }
  return async result => {
    let hasObserverError = false;
    let firstObserverError: unknown;
    try {
      await serverObserver?.(result);
    } catch (error) {
      hasObserverError = true;
      firstObserverError = error;
    }
    try {
      await publicObserver?.(result);
    } catch (error) {
      if (!hasObserverError) {
        hasObserverError = true;
        firstObserverError = error;
      }
    }
    if (hasObserverError) {
      throw firstObserverError;
    }
  };
};
