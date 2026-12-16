// 中文：等待真实组件的就绪信号，避免侧栏外壳先于会话列表出现的竞争。
export function waitForStageReady<T>(
  read: () => T | undefined,
  signal: AbortSignal,
  timeoutMs = 12000
): Promise<T> {
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + timeoutMs;
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    };
    const abort = () => {
      cleanup();
      reject(new Error('stage_cancelled'));
    };
    const check = () => {
      if (signal.aborted) return abort();
      const value = read();
      if (value !== undefined) {
        cleanup();
        resolve(value);
      } else if (Date.now() >= deadline) {
        cleanup();
        reject(new Error('stage_target_unavailable'));
      } else timer = setTimeout(check, 50);
    };
    signal.addEventListener('abort', abort, { once: true });
    check();
  });
}
