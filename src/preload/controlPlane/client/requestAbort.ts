// Shared AbortController for control-plane requests.

export type ControlPlaneRequestAbort = {
  /** 中文：同时受外部取消和本次请求超时控制的信号。 */
  signal: AbortSignal;
  /** 中文：清理超时定时器和外部取消监听。 */
  dispose: () => void;
};

/**
 * 为一次控制面网络请求合并调用方取消信号和本地超时。
 *
 * 该信号只用于停止尚未完成的 HTTP 等待；reserve 成功后的 report、settle
 * 和必要的 cancel 由计费生命周期重新发起，不继承用户取消信号。
 */
export const createControlPlaneRequestAbort = (input: {
  /** 中文：上层请求的取消信号；可以为空。 */
  signal?: AbortSignal;
  /** 中文：控制面单次请求超时时间，单位为毫秒。 */
  timeoutMs: number;
}): ControlPlaneRequestAbort => {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (input.signal) {
    if (input.signal.aborted) {
      controller.abort();
    } else {
      input.signal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }
  const timer = setTimeout(() => controller.abort(), input.timeoutMs);
  return {
    signal: controller.signal,
    dispose: () => {
      clearTimeout(timer);
      input.signal?.removeEventListener('abort', onExternalAbort);
    },
  };
};
